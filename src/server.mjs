import { createServer } from 'node:http';
import { randomBytes,createHash,timingSafeEqual } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { demoCatalog,demoSelection,openStore } from './frames.mjs';
import { immichClient,encryptSecret,decryptSecret,uuid } from './immich.mjs';

const artwork={dawn:['#f6c69e','#8d577a','#eecf77'],forest:['#b9d5b4','#306a52','#f2d292'],ocean:['#a4d4e4','#2e667f','#f8e4a5'],sunset:['#e9a2a1','#7d4963','#ffc66a']};
const files={'/admin.js':['admin.js','text/javascript; charset=utf-8'],'/display.js':['display.js','text/javascript; charset=utf-8'],'/style.css':['style.css','text/css; charset=utf-8']};
const send=(res,code,body,type='text/plain; charset=utf-8',extra={})=>{
  res.writeHead(code,{'Content-Type':type,'Cache-Control':'no-store','X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer',
    'Content-Security-Policy':"default-src 'self'; style-src 'self' 'unsafe-inline'; script-src 'self'; img-src 'self'; object-src 'none'; base-uri 'none'; form-action 'self'; frame-ancestors 'self'",...extra});res.end(body);
};
const json=(res,code,data,extra)=>send(res,code,JSON.stringify(data),'application/json; charset=utf-8',extra);
const html=(res,body)=>send(res,200,body,'text/html; charset=utf-8');
const render=(title,body,script)=>'<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>'+title+'</title><link rel="stylesheet" href="/style.css"></head><body>'+body+(script?'<script src="'+script+'"></script>':'')+'</body></html>';
const validList=a=>Array.isArray(a)&&a.length<=100&&a.every(x=>typeof x==='string'&&x.length<=80)&&new Set(a).size===a.length;
function frameInput(v){
  if(!v||typeof v.name!=='string'||v.name.trim().length===0||v.name.trim().length>80||!['contain','cover'].includes(v.fit)||!Number.isInteger(v.interval)||v.interval<2||v.interval>300||typeof v.enabled!=='boolean'||!['demo','immich'].includes(v.source)||!validList(v.albums)||!validList(v.people)||typeof v.allPeople!=='boolean')throw Error('Invalid frame settings');
  return {name:v.name.trim(),fit:v.fit,interval:v.interval,enabled:v.enabled,source:v.source,albums:v.albums,people:v.people,allPeople:v.allPeople};
}
async function readJson(req){
  if(!/^application\/json(?:;|$)/i.test(req.headers['content-type']||''))throw Error('JSON required');
  let bytes=0,result='';for await(const chunk of req){bytes+=chunk.length;if(bytes>32768)throw Error('Request too large');result+=chunk.toString('utf8');}
  try{return JSON.parse(result);}catch{throw Error('Invalid JSON');}
}
const safeCompare=(a,b)=>timingSafeEqual(createHash('sha256').update(a).digest(),createHash('sha256').update(b).digest());
const tokenRe=/^[0-9a-f]{48}$/;
const sessionRe=/^[0-9a-f]{64}$/;
const allowedHost=h=>/^(localhost|127\.0\.0\.1|\[::1\])(?::\d+)?$/i.test(h||'');
const privateIPv4=h=>{const v=h.split('.');if(v.length!==4||!v.every(x=>/^\d{1,3}$/.test(x)&&Number(x)<=255))return false;const a=Number(v[0]),b=Number(v[1]);return a===10||(a===192&&b===168)||(a===172&&b>=16&&b<=31);};
function configuredOrigin(value){
  if(!value)return null;
  let u;try{u=new URL(value);}catch{throw Error('Invalid configured frame/admin origin');}
  if(!['http:','https:'].includes(u.protocol)||u.username||u.password||u.pathname!=='/'||u.search||u.hash)throw Error('Configure only an HTTP(S) origin without path or credentials');
  return u;
}
function adminPasswordFromConfig(){
  const file=process.env.FRAME_ADMIN_PASSWORD_FILE;
  if(file)return readFileSync(file,'utf8').trim();
  return process.env.FRAME_ADMIN_PASSWORD||'';
}
const attachLink=f=>({id:f.id,name:f.name,fit:f.fit,interval:f.interval,enabled:f.enabled,source:f.source,albums:f.albums,people:f.people,allPeople:f.allPeople,revision:f.revision,displayPath:'/display/'+f.token});
export function createApp({dataDir=resolve(process.env.DATA_DIR||'data'),adminPassword=adminPasswordFromConfig(),secureCookies=process.env.FRAME_COOKIE_SECURE==='true',adminOrigin=process.env.FRAME_ADMIN_ORIGIN||'',displayOrigin=process.env.FRAME_DISPLAY_ORIGIN||'',allowInsecureLanAdmin=process.env.FRAME_ALLOW_INSECURE_LAN_ADMIN==='true'}={}){
  const adminAddress=configuredOrigin(adminOrigin),displayAddress=configuredOrigin(displayOrigin);
  if(adminAddress?.protocol==='https:')secureCookies=true;
  if(adminAddress?.protocol==='http:'&&!allowedHost(adminAddress.host)&&(!allowInsecureLanAdmin||!privateIPv4(adminAddress.hostname)))throw Error('Non-loopback HTTP administration requires explicit private-LAN opt-in');
  if(adminAddress?.protocol==='http:'&&secureCookies)throw Error('Secure cookies require an HTTPS admin origin');
  if(adminAddress&&!allowedHost(adminAddress.host)&&!adminPassword)throw Error('Remote administration requires a private admin password');
  const managementHost=req=>adminAddress?req.headers.host===adminAddress.host:allowedHost(req.headers.host);
  const managementOrigin=req=>adminAddress?adminAddress.origin:(secureCookies?'https://':'http://')+req.headers.host;
  if(adminPassword&&adminPassword.length<12)throw Error('FRAME_ADMIN_PASSWORD must be at least 12 characters');
  const store=openStore(dataDir), sessions=new Map(), cache=new Map();
  let failed=0,lockedUntil=0;
  function session(req){
    const c=(req.headers.cookie||'').split(';').map(x=>x.trim()).find(x=>x.startsWith('frame_session='));
    const token=c?.slice(14);if(!token||!sessionRe.test(token))return null;
    const expire=sessions.get(token);if(!expire||expire<Date.now()){sessions.delete(token);return null;}return token;
  }
  function admin(req){return managementHost(req)&&(adminPassword?Boolean(session(req)):!store.provider());}
  function providerClient(p){return immichClient(p.origin,decryptSecret(dataDir,p.key_cipher));}
  async function sourceCatalog(source){
    if(source==='demo')return demoCatalog;
    const p=store.provider();if(!adminPassword||!p)throw Error('Connect Immich first using an authenticated admin session');
    return providerClient(p).catalog();
  }
  async function checkSources(f){
    const p=store.provider(), cat=await sourceCatalog(f.source);
    if(f.source==='immich'&&store.provider()?.revision!==p?.revision)throw Error('Connection changed; reload sources');
    if(!f.albums.every(id=>cat.albums.some(a=>a.id===id))||!f.people.every(id=>cat.people.some(a=>a.id===id)))throw Error('A selected source is unavailable; refresh the catalog');
  }
  function assertCurrent(frame,providerRevision){
    const current=store.byToken(frame.token);
    return current&&current.revision===frame.revision&&(!providerRevision||store.provider()?.revision===providerRevision);
  }
  async function getAssets(frame){
    if(frame.source==='demo')return {ids:demoSelection(frame),providerRevision:null};
    const p=store.provider();
    if(!adminPassword||!p||(!frame.albums.length&&!frame.people.length))return {ids:[],providerRevision:null};
    const old=cache.get(frame.id);
    if(old&&old.revision===frame.revision&&old.providerRevision===p.revision&&old.until>Date.now())return old;
    const ids=await providerClient(p).select(frame.albums,frame.people,frame.allPeople);
    if(!assertCurrent(frame,p.revision))throw Error('Frame configuration changed');
    const entry={ids,revision:frame.revision,providerRevision:p.revision,until:Date.now()+60000};
    cache.set(frame.id,entry);return entry;
  }
  const cookie=(value,maxAge)=>'frame_session='+value+'; Path=/; HttpOnly; SameSite=Strict; Max-Age='+maxAge+(secureCookies?'; Secure':'');
  const server=createServer(async(req,res)=>{
    try{
      // Demo management is intentionally loopback-only. Live admin sessions over a non-loopback host require secure cookies and protected HTTPS termination.
      const path=new URL(req.url,'http://localhost').pathname;
      if(!['GET','HEAD','OPTIONS'].includes(req.method)&&req.headers.origin&&req.headers.origin!==managementOrigin(req))
        return json(res,403,{error:'Cross-origin request forbidden'});
      if(req.method==='GET'&&path==='/health')return json(res,200,{status:'ok',mode:adminPassword?'authenticated':'synthetic'});
      if(req.method==='GET'&&files[path]){const [file,type]=files[path];return send(res,200,readFileSync(new URL(file,import.meta.url)),type);}
      if(req.method==='GET'&&path==='/'&&!managementHost(req))return json(res,404,{error:'Management is on a different origin'});
      if(req.method==='GET'&&path==='/')return html(res,render('Family Frames','<main class="dashboard"><header><p class="eyebrow">FRAME STUDIO</p><h1>Family Frames</h1><p>Manage your displays and their photo sources from one place.</p></header><section id="workspace" aria-live="polite">Loading…</section></main>','/admin.js'));
      if(path==='/api/session'&&req.method==='GET'){if(!managementHost(req))return json(res,404,{error:'Management is on a different origin'});return json(res,200,{authenticated:admin(req),requiresLogin:Boolean(adminPassword),locked:!adminPassword&&Boolean(store.provider()),secure:secureCookies,liveConnectionEnabled:Boolean(adminPassword),displayOrigin:displayAddress?.origin??null});}
      if(path==='/api/login'&&req.method==='POST'){
        if(!adminPassword||!managementHost(req))return json(res,403,{error:'Admin login requires localhost or HTTPS configuration'});
        if(Date.now()<lockedUntil)return json(res,429,{error:'Too many attempts; wait a minute'});
        const b=await readJson(req);
        if(typeof b.password!=='string'||!safeCompare(b.password,adminPassword)){
          if(++failed>=5){lockedUntil=Date.now()+60000;failed=0;}return json(res,401,{error:'Invalid password'});
        }
        failed=0;const s=randomBytes(32).toString('hex');sessions.set(s,Date.now()+8*3600000);
        for(const [t,expires] of sessions)if(expires<Date.now())sessions.delete(t);
        if(sessions.size>1000)sessions.delete(sessions.keys().next().value);
        return json(res,200,{ok:true},{'Set-Cookie':cookie(s,28800)});
      }
      if(path==='/api/logout'&&req.method==='POST'){const s=session(req);if(s)sessions.delete(s);return json(res,200,{ok:true},{'Set-Cookie':cookie('',0)});}
      if(path.startsWith('/api/manage/')){
        if(!admin(req))return json(res,401,{error:'Admin authorization required'});
        if(path==='/api/manage/connection'&&req.method==='GET'){const p=store.provider();return json(res,200,{connected:Boolean(p),origin:p?.origin??null,version:p?.version??null,liveEnabled:Boolean(adminPassword)});}
        if(path==='/api/manage/connection'&&req.method==='POST'){
          if(!adminPassword)return json(res,403,{error:'Configure a private FRAME_ADMIN_PASSWORD and restart before adding a live connection'});
          const b=await readJson(req);
          if(typeof b.url!=='string'||typeof b.key!=='string'||b.key.length<8||b.key.length>1024)return json(res,400,{error:'URL and read-only API key required'});
          const client=immichClient(b.url,b.key);
          const version=await client.version(),catalog=await client.catalog();
          store.setProvider(client.origin,encryptSecret(dataDir,b.key),version);cache.clear();
          return json(res,200,{connected:true,origin:client.origin,version,albumCount:catalog.albums.length,peopleCount:catalog.people.length});
        }
        if(path==='/api/manage/catalog'&&req.method==='GET'){
          const source=new URL(req.url,'http://localhost').searchParams.get('source')||'demo';
          if(!['demo','immich'].includes(source))return json(res,400,{error:'Unknown source'});
          return json(res,200,await sourceCatalog(source));
        }
        if(path==='/api/manage/frames'&&req.method==='GET')return json(res,200,store.list().map(attachLink));
        if(path==='/api/manage/frames'&&req.method==='POST'){
          const f=frameInput(await readJson(req));await checkSources(f);return json(res,201,attachLink(store.create(f)));
        }
        const m=path.match(/^\/api\/manage\/frames\/([a-z0-9-]{1,40})(\/rotate)?$/);
        if(m){
          const old=store.byId(m[1]);if(!old)return json(res,404,{error:'Frame not found'});
          if(req.method==='PUT'&&!m[2]){
            const b=await readJson(req);if(b.revision!==old.revision)return json(res,409,{error:'Frame changed; refresh before saving'});
            const f=frameInput(b);await checkSources(f);const saved=store.update(old.id,f,old.revision);
            if(!saved)return json(res,409,{error:'Frame changed; refresh before saving'});
            cache.delete(old.id);return json(res,200,attachLink(saved));
          }
          if(req.method==='POST'&&m[2]){
            const b=await readJson(req);if(b.revision!==old.revision)return json(res,409,{error:'Frame changed; refresh before rotating'});
            const saved=store.rotate(old.id,old.revision);if(!saved)return json(res,409,{error:'Frame changed'});
            cache.delete(old.id);return json(res,200,attachLink(saved));
          }
        }
      }
      const page=path.match(/^\/display\/([0-9a-f]{48})$/);
      if(page&&req.method==='GET'){
        if(!store.byToken(page[1]))return json(res,404,{error:'Frame not found or disabled'});
        return html(res,render('Family Frames display','<div id="display" class="display" data-token="'+page[1]+'"><div id="slide" class="slide"></div><p id="state" class="state">Loading display…</p></div>','/display.js'));
      }
      const display=path.match(/^\/api\/display\/([0-9a-f]{48})$/);
      if(display&&req.method==='GET'){
        const frame=store.byToken(display[1]);if(!frame)return json(res,404,{error:'Frame not found or disabled'});
        try{
          const data=await getAssets(frame);if(!assertCurrent(frame,data.providerRevision))return json(res,409,{error:'Frame changed'});
          return json(res,200,{fit:frame.fit,interval:frame.interval,images:data.ids.map(id=>'/media/'+frame.token+'/'+id)});
        }catch{return json(res,503,{error:'Selected photo source is unavailable'});}
      }
      const media=path.match(/^\/media\/([0-9a-f]{48})\/([a-z0-9-]{1,40})$/i);
      if(media&&req.method==='GET'&&tokenRe.test(media[1])){
        const frame=store.byToken(media[1]);if(!frame)return json(res,404,{error:'Frame not found or disabled'});
        const data=await getAssets(frame);
        if(!assertCurrent(frame,data.providerRevision)||!data.ids.includes(media[2]))return json(res,404,{error:'Image not assigned to this frame'});
        if(frame.source==='demo'){
          const [a,b,c]=artwork[media[2]];
          return send(res,200,'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1200 800"><rect width="1200" height="800" fill="'+a+'"/><circle cx="880" cy="230" r="115" fill="'+c+'"/><path d="M0 680 L300 270 L550 580 L780 370 L1200 700 V800 H0Z" fill="'+b+'"/></svg>','image/svg+xml');
        }
        if(!uuid.test(media[2]))return json(res,404,{error:'Invalid image'});
        const p=store.provider();if(!p||p.revision!==data.providerRevision)return json(res,409,{error:'Connection changed'});
        const image=await providerClient(p).thumbnail(media[2]);if(!assertCurrent(frame,p.revision))return json(res,404,{error:'Frame changed'});
        return send(res,200,image.bytes,image.type);
      }
      return json(res,404,{error:'Not found'});
    }catch(e){
      if(!res.headersSent){const message=typeof e?.message==='string'&&/^(Invalid frame|JSON required|Invalid JSON|Request too |A selected|Connect Immich|Connection changed|Enter a valid|Use the final|Immich |Supported Immich|Unexpected |People catalog|Unsupported image|Image exceeds|Frame configuration)/.test(e.message)?e.message:'Request could not be completed';json(res,400,{error:message});}else res.end();
    }
  });
  server.on('close',()=>store.close());return server;
}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
  createApp().listen(Number(process.env.PORT||8765),process.env.HOST||'127.0.0.1',()=>console.log('Family Frames ready.'));
}

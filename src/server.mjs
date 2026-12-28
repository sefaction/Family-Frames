import {playable,resolveClip,search} from './clips.mjs';
import {themes,during,collection,reminder,weatherClient} from './events.mjs';
import {monitor} from './fleet.mjs';
import {style,framing} from './style.mjs';
import {localDay,allowed,plan,celebrate} from './stories.mjs';
import {mix,preferences} from './selection.mjs';
import { makeVerifier, matchesVerifier } from './password.mjs';
import { createServer } from 'node:http';
import { randomBytes,createHash,timingSafeEqual } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { demoCatalog,demoSelection,demoDetails,displaySettings,openStore } from './frames.mjs';
import { immichClient,encryptSecret,decryptSecret,uuid } from './immich.mjs';

import { ageAtCapture } from './age.mjs';
import { demoLandscape } from './demo-art.mjs';
const files={'/photo-style.js':['photo-style.js','text/javascript; charset=utf-8'],'/admin.css':['admin.css','text/css; charset=utf-8'],'/admin.js':['admin.js','text/javascript; charset=utf-8'],'/display.js':['display.js','text/javascript; charset=utf-8'],'/style.css':['style.css','text/css; charset=utf-8']};
const send=(res,code,body,type='text/plain; charset=utf-8',extra={})=>{
  res.writeHead(code,{'Content-Type':type,'Cache-Control':'no-store','X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer',
    'Content-Security-Policy':"default-src 'self'; style-src 'self' 'unsafe-inline'; script-src 'self'; img-src 'self'; object-src 'none'; base-uri 'none'; form-action 'self'; frame-ancestors 'self'",...extra});res.end(body);
};
const json=(res,code,data,extra)=>send(res,code,JSON.stringify(data),'application/json; charset=utf-8',extra);
const html=(res,body)=>send(res,200,body,'text/html; charset=utf-8');
const render=(title,body,script)=>'<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>'+title+'</title><link rel="stylesheet" href="'+(script==='/admin.js'?'/admin.css':'/style.css')+'"></head><body>'+body+(script?'<script src="/photo-style.js"></script><script src="'+script+'"></script>':'')+'</body></html>';
const validList=a=>Array.isArray(a)&&a.length<=100&&a.every(x=>typeof x==='string'&&x.length<=80)&&new Set(a).size===a.length;
function frameInput(v,previous,prior){
  if(!v||typeof v.name!=='string'||v.name.trim().length===0||v.name.trim().length>80||!['contain','cover'].includes(v.fit)||!Number.isInteger(v.interval)||v.interval<2||v.interval>300||typeof v.enabled!=='boolean'||!['demo','immich'].includes(v.source)||!validList(v.albums)||!validList(v.people)||typeof v.allPeople!=='boolean')throw Error('Invalid frame settings');
  return {preferences:preferences(v.preferences,prior),name:v.name.trim(),fit:v.fit,interval:v.interval,enabled:v.enabled,source:v.source,albums:v.albums,people:v.people,allPeople:v.allPeople,display:displaySettings(v.display,previous)};
}
async function readJson(req){
  if(!/^application\/json(?:;|$)/i.test(req.headers['content-type']||''))throw Error('JSON required');
  let bytes=0;const chunks=[];for await(const chunk of req){bytes+=chunk.length;if(bytes>32768)throw Error('Request too large');chunks.push(chunk);}
  try{return JSON.parse(Buffer.concat(chunks).toString('utf8'));}catch{throw Error('Invalid JSON');}
}
const safeCompare=(a,b)=>timingSafeEqual(createHash('sha256').update(a).digest(),createHash('sha256').update(b).digest());
const cleanText=(value,max=160)=>typeof value==='string'?value.trim().slice(0,max):'';
export function photoInfo(asset,options){
  const details=asset?.exifInfo??{},out={};
  if(options.date){const date=cleanText(asset?.localDateTime||details.dateTimeOriginal||asset?.fileCreatedAt,40).slice(0,10);if(/^\d{4}-\d{2}-\d{2}$/.test(date))out.date=date;}
  if((options.people||options.age)&&Array.isArray(asset?.people)){
    const labels=new Map();
    for(const person of asset.people){
      const name=cleanText(person?.name,80);
      if(!name||person.isHidden)continue;
      // Ambiguous duplicate names must not get another person's age.
      const age=options.age&&!labels.has(name)
        ?ageAtCapture(person.birthDate,asset.localDateTime||details.dateTimeOriginal):null;
      labels.set(name,age);
    }
    const people=[...labels].slice(0,12);
    if(options.people)out.people=people.map(([name])=>name);
    if(options.age){
      const ages=people.map(([,age])=>age);
      if(ages.some(Boolean))out.ages=options.people?ages:ages.filter(Boolean);
    }
  }
  if(options.location)out.location=[...new Set([details.city,details.state,details.country].map(v=>cleanText(v,100)).filter(Boolean))].join(', ');
  if(options.caption)out.caption=cleanText(details.description,240);
  return out;
}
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
const attachLink=f=>({preferences:f.preferences,id:f.id,name:f.name,fit:f.fit,interval:f.interval,enabled:f.enabled,source:f.source,albums:f.albums,people:f.people,allPeople:f.allPeople,display:f.display,revision:f.revision,displayPath:'/display/'+f.token});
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
  let failed=0,lockedUntil=0,authBusy=false;
  const locked=()=>!adminPassword&&(Boolean(store.provider())||store.adminVerifier()!==null);
  function session(req){
    const c=(req.headers.cookie||'').split(';').map(x=>x.trim()).find(x=>x.startsWith('frame_session='));
    const token=c?.slice(14);if(!token||!sessionRe.test(token))return null;
    const expire=sessions.get(token);if(!expire||expire<Date.now()){sessions.delete(token);return null;}return token;
  }
  function admin(req){return managementHost(req)&&(adminPassword?Boolean(session(req)):!locked());}
  function providerClient(p){return immichClient(p.origin,decryptSecret(dataDir,p.key_cipher));}
  async function sourceCatalog(source){
    if(source==='demo')return demoCatalog;
    const p=store.provider();if(!adminPassword||!p)throw Error('Connect Immich first using an authenticated admin session');
    return providerClient(p).catalog();
  }
  async function checkSources(f){
    const p=store.provider(), cat=await sourceCatalog(f.source);
    if(f.source==='immich'&&store.provider()?.revision!==p?.revision)throw Error('Connection changed; reload sources');
    if(!f.preferences.reminders.every(id=>cat.people.some(p=>p.id===id)))throw Error('Invalid frame reminder selection');
    if(f.preferences.birthday&&!cat.people.some(p=>p.id===f.preferences.birthday))throw Error('Invalid frame birthday selection');
    if(!f.albums.every(id=>cat.albums.some(a=>a.id===id))||!f.people.every(id=>cat.people.some(a=>a.id===id)))throw Error('A selected source is unavailable; refresh the catalog');
  }
  function assertCurrent(frame,providerRevision){
    const current=store.byToken(frame.token);
    return current&&current.revision===frame.revision&&(!providerRevision||store.provider()?.revision===providerRevision);
  }
  const weather=weatherClient(),notes=new Map();
  function noteFor(frame){
    const note=notes.get(frame.id);
    if(!note||note.revision!==frame.revision||note.expires<=Date.now()){notes.delete(frame.id);return null;}
    return note;
  }
  const stories=store.selection.stories,temporary=store.selection.temporary,fleet=monitor();
  const sample=id=>({...demoDetails(id),localDateTime:({forest:'2025-05-18',ocean:'2023-03-12',sunset:'2026-06-10'})[id]||'2024-05-18',
    people:demoDetails(id).people.map(p=>({...p,birthDate:p.id==='demo-person-a'?'2021-01-18':'2022-02-15'}))});
  async function getAssets(frame,forStory=false){
    const hidden=new Set(store.selection.hidden(frame.id).map(r=>r.asset));
    if(frame.source==='demo'){
      const ids=demoSelection(frame).filter(id=>!hidden.has(id)&&allowed(sample(id),frame.preferences));
      return {ids,details:new Map(ids.map(id=>[id,sample(id)])),providerRevision:null};
    }
    const p=store.provider();
    if(!adminPassword||!p||(!frame.albums.length&&!frame.people.length))return {ids:[],providerRevision:null};
    const old=cache.get(frame.id);
    if(old&&old.revision===frame.revision&&old.providerRevision===p.revision&&old.until>Date.now()){
      if(!forStory||old.rich)return old;
      if(forStory==='draft'){
        // A preview must not replace the batch already served to a player.
        const details=new Map(old.details),client=providerClient(p);
        await Promise.all(old.ids.slice(0,2).map(async id=>{
          const extra=new Map();
          try{
            const exact=await search(client,frame,id,extra,true);
            if(exact.includes(id))details.set(id,extra.get(id));
          }catch{/* Preserve full fit when extra metadata is unavailable. */}
        }));
        return {...old,details};
      }
    }
    const details=new Map(),client=providerClient(p);
    const o=frame.preferences;
    const rich=Boolean(o.reminders.length||o.collection||o.smartFit||o.portraits||forStory||o.balance||o.spaceBursts||o.minPeople||o.memories||o.birthday||stories.get(frame).length);
    const ids=(await search(client,frame,null,details,rich))
      .filter(id=>!hidden.has(id)&&allowed(details.get(id),o));
    // Continue a short sequence across random sample rotation, but only on
    // positive, freshly filtered exact matches. Never trust a saved ID alone.
    const wanted=temporary.get(frame.id,'pin')?.value||stories.get(frame)[0];
    if(wanted&&!hidden.has(wanted)&&!ids.includes(wanted)){
      const exact=await search(client,frame,wanted,details,true);
      if(exact.includes(wanted)&&allowed(details.get(wanted),o))ids.push(wanted);
    }
    if(!assertCurrent(frame,p.revision))throw Error('Frame configuration changed');
    const fresh=frame.preferences.newEvery?store.selection.observe(frame.id,ids):new Set();
    const entry={ids,details,fresh,rich,revision:frame.revision,providerRevision:p.revision,until:Date.now()+60000};
    cache.set(frame.id,entry);return entry;
  }
  async function history(req,res,id,seq,hidden){
    const frame=store.byId(id);
    const missing=()=>json(res,404,{error:'History unavailable'});
    if(!frame?.enabled)return missing();
    const rows=hidden?store.selection.hidden(id):store.playback.recent(id);
    if(!seq)return json(res,200,rows.map(row=>({shownAt:row.shown_at,seq:row.seq})));
    const row=rows.find(item=>item.seq===Number(seq));
    if(!row)return missing();
    if(frame.source==='demo'){
      if(!demoSelection(frame).includes(row.asset)||!allowed(sample(row.asset),frame.preferences))return missing();
      return send(res,200,demoLandscape(row.asset),'image/svg+xml');
    }
    // A previous appearance never authorizes a photo. Recheck the exact
    // selection even after the random playback batch rotates out of cache.
    const p=store.provider();
    if(!p||!adminPassword)return missing();
    const current=()=>admin(req)&&assertCurrent(frame,p.revision)&&
      (hidden?store.selection.hidden(id):store.playback.recent(id)).some(item=>item.seq===row.seq);
    try{
      const provider=providerClient(p);
      const details=new Map();
      const ids=await search(provider,frame,row.asset,details,Boolean(frame.preferences.minPeople));
      if(!ids.includes(row.asset)||!allowed(details.get(row.asset),frame.preferences)||!current())return missing();
      const image=await provider.thumbnail(row.asset);
      if(!current())return missing();
      return send(res,200,image.bytes,image.type);
    }catch{return missing();}
  }
  const cookie=(value,maxAge)=>'frame_session='+value+'; Path=/; HttpOnly; SameSite=Strict; Max-Age='+maxAge+(secureCookies?'; Secure':'');
  const server=createServer(async(req,res)=>{
    try{
      // Demo management is intentionally loopback-only. Live admin sessions over a non-loopback host require secure cookies and protected HTTPS termination.
      const path=new URL(req.url,'http://localhost').pathname;
      const heartbeat=path.match(/^\/api\/heartbeat\/([0-9a-f]{48})$/);
      if(heartbeat&&req.method==='POST'){
        const origin=displayAddress?.origin||managementOrigin(req);
        if(req.headers.origin!==origin||req.headers.host!==new URL(origin).host||
          (!displayAddress&&!managementHost(req)))return json(res,403,{error:'Invalid player origin'});
        const b=await readJson(req),frame=store.byToken(heartbeat[1]);
        if(!frame||frame.revision!==b?.revision)return json(res,404,{error:'Link changed'});
        if(temporary.sleeping(frame)||temporary.get(frame.id,'pin'))fleet.cancel(frame);
        const answer=fleet.beat(frame,b);
        if(!answer)return json(res,429,{error:'Please wait'});
        return json(res,200,answer);
      }
      const shown=path.match(/^\/api\/shown\/([0-9a-f]{48})$/);
      if(shown&&req.method==='POST'){
        // Only the display's own origin may report. This never grants management access.
        const origin=displayAddress?.origin||managementOrigin(req);
        if(req.headers.origin!==origin||req.headers.host!==new URL(origin).host||
           (!displayAddress&&!managementHost(req)))return json(res,403,{error:'Invalid player origin'});
        const body=await readJson(req);
        const frame=store.byToken(shown[1]);
        if(!frame||frame.revision!==body?.revision)return json(res,404,{error:'Frame unavailable'});
        // Only accept a member of a batch already served to this frame. Never
        // make a provider request in response to a playback report.
        const cached=cache.get(frame.id);
        const batch=frame.source==='demo'?demoSelection(frame).filter(id=>allowed(sample(id),frame.preferences)):
          cached?.revision===frame.revision&&cached.until>Date.now()&&
          cached.providerRevision===store.provider()?.revision?cached.ids:[];
        if(!batch.includes(body.asset)||store.selection.hidden(frame.id).some(r=>r.asset===body.asset))return json(res,404,{error:'Photo unavailable'});
        if(body.pair&&(!frame.preferences.portraits||!batch.includes(body.pair)||store.selection.hidden(frame.id).some(r=>r.asset===body.pair)))
          return json(res,404,{error:'Photo unavailable'});
        store.playback.shown(frame.id,body.asset,body.pair);
        if(body.story===true){
          stories.advance(frame,body.asset);
          const [next]=stories.get(frame);
          if(next&&!batch.includes(next))cache.delete(frame.id);
        }
        if(cached?.fresh?.delete(body.asset))store.selection.consumed(frame.id,body.asset);
        return json(res,200,{ok:true});
      }
      if(!['GET','HEAD','OPTIONS'].includes(req.method)&&req.headers.origin&&req.headers.origin!==managementOrigin(req))
        return json(res,403,{error:'Cross-origin request forbidden'});
      if(req.method==='GET'&&path==='/health')return json(res,200,{status:'ok',mode:adminPassword?'authenticated':'synthetic'});
      if(req.method==='GET'&&files[path]){const [file,type]=files[path];return send(res,200,readFileSync(new URL(file,import.meta.url)),type);}
      if(req.method==='GET'&&path==='/'&&!managementHost(req))return json(res,404,{error:'Management is on a different origin'});
      if(req.method==='GET'&&path==='/')return html(res,render('Family Frames','<main class="dashboard"><section id="workspace">Loading frames…</section></main>','/admin.js'));
      if(path==='/api/session'&&req.method==='GET'){if(!managementHost(req))return json(res,404,{error:'Management is on a different origin'});return json(res,200,{authenticated:admin(req),requiresLogin:Boolean(adminPassword),locked:locked(),secure:secureCookies,liveConnectionEnabled:Boolean(adminPassword),displayOrigin:displayAddress?.origin??null});}
      const changing=path==='/api/manage/password';
      if((path==='/api/login'||changing)&&req.method==='POST'){
        if(!adminPassword||!managementHost(req))return json(res,403,{error:'Password authentication is unavailable'});
        if(changing&&req.headers.origin!==managementOrigin(req))return json(res,403,{error:'Admin origin required'});
        if(changing&&!session(req))return json(res,401,{error:'Reload this page and sign in again to change your password'});
        const body=await readJson(req);
        if(changing&&!session(req))return json(res,401,{error:'Reload this page and sign in again to change your password'});
        // Serialize verification with session issuance and replacement. Limit memory per process.
        if(authBusy)return json(res,429,{error:'Another sign-in is in progress. Try again.'});
        if(Date.now()<lockedUntil)return json(res,429,{error:'Too many attempts. Wait a minute.'});
        authBusy=true;
        try{
          const current=changing?body?.currentPassword:body?.password;
          const verifier=store.adminVerifier();
          const valid=typeof current==='string'&&(verifier===null
            ?safeCompare(current,adminPassword):await matchesVerifier(current,verifier));
          if(!valid){
            if(++failed>=5){lockedUntil=Date.now()+60000;failed=0;}
            return json(res,401,{error:changing?'Current password is incorrect':'Invalid password'});
          }
          failed=0;
          if(changing){
            const next=body.newPassword;
            if(typeof next!=='string'||!next.isWellFormed()||/[\r\n]/.test(next)||[...next.trim()].length<12||next.length>256)
              return json(res,400,{error:'Use 12 to 256 characters, excluding outer spaces from the minimum.'});
            if(next!==body.confirmPassword)return json(res,400,{error:'New passwords do not match'});
            if(safeCompare(current,next))return json(res,400,{error:'Choose a different password'});
            const replacement=await makeVerifier(next);
            if(!session(req))return json(res,401,{error:'Reload this page and sign in again to change your password'});
            store.setAdminVerifier(replacement);
            sessions.clear();
            return json(res,200,{ok:true},{'Set-Cookie':cookie('',0)});
          }
          const s=randomBytes(32).toString('hex');sessions.set(s,Date.now()+8*3600000);
          for(const [t,expires] of sessions)if(expires<Date.now())sessions.delete(t);
          if(sessions.size>1000)sessions.delete(sessions.keys().next().value);
          return json(res,200,{ok:true},{'Set-Cookie':cookie(s,28800)});
        }finally{authBusy=false;}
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
          if(!admin(req))return json(res,401,{error:'Admin authorization required'});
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
          const f=frameInput(await readJson(req));await checkSources(f);
          if(!admin(req))return json(res,401,{error:'Admin authorization required'});
          return json(res,201,attachLink(store.create(f)));
        }
        const control=path.match(/^\/api\/manage\/frames\/([a-z0-9-]{1,40})\/control$/);
        if(control&&['GET','POST'].includes(req.method)){
          const b=req.method==='POST'?await readJson(req):null;
          const frame=store.byId(control[1]);
          if(!admin(req))return json(res,401,{error:'Admin authorization required'});
          if(!frame?.enabled)return json(res,404,{error:'Unavailable frame'});
          const id=frame.id;
          if(req.method==='POST'){
            if(req.headers.origin!==managementOrigin(req))return json(res,403,{error:'Admin origin required'});
            if(b?.revision!==frame.revision)return json(res,409,{error:'Refresh the frame first.'});
            if(b.action==='message'){
              if(typeof b.text!=='string'||b.text.length>120||!b.text.trim()||b.confirm!==true)
                return json(res,400,{error:'Confirm a message of 1–120 characters.'});
              if(![1,5,15,30].includes(b.minutes))return json(res,400,{error:'Invalid duration'});
              const note={value:b.text.trim(),expires:Date.now()+b.minutes*60000,revision:frame.revision};
              notes.set(id,note);
              setTimeout(()=>{if(notes.get(id)===note)notes.delete(id);},b.minutes*60000).unref();
            }else if(b.action==='dismiss')notes.delete(id);
            else if(b.action==='wake')temporary.set(id,'wake','awake',b.minutes);
            else if(b.action==='schedule')temporary.clear(id,'wake');
            else if(b.action==='release')temporary.clear(id,'pin');
            else if(b.action==='pin'){
              const row=store.playback.recent(id).find(r=>r.seq===b.seq);
              if(!row)return json(res,409,{error:'Photo unavailable'});
              temporary.set(id,'pin',row.asset,b.minutes);
              fleet.cancel(frame);stories.clear(id);cache.delete(id);
            }else if(temporary.sleeping(frame)||temporary.get(id,'pin')||!fleet.send(frame,b.action))
              return json(res,409,{error:'One active player and no pending action required.'});
          }
          const state=fleet.status(frame);
          const row=store.playback.recent(id).find(r=>r.asset===state.asset);
          delete state.asset;
          return json(res,200,{...state,current:row?{seq:row.seq,shownAt:row.shown_at}:null,
            message:noteFor(frame)?.expires,sleeping:temporary.sleeping(frame),wake:temporary.get(id,'wake')?.expires,pin:temporary.get(id,'pin')?.expires});
        }
        const focus=path.match(/^\/api\/manage\/frames\/([a-z0-9-]{1,40})\/focus$/);
        if(focus&&req.method==='POST'){
          const b=await readJson(req),frame=store.byId(focus[1]);
          if(!admin(req)||req.headers.origin!==managementOrigin(req))return json(res,403,{error:'Admin origin required'});
          if(!frame?.enabled||frame.revision!==b?.revision||!Number.isSafeInteger(b.seq)||!store.selection.focus(frame,b.seq,b.point))
            return json(res,409,{error:'Refresh before adjusting focus.'});
          cache.delete(frame.id);
          return json(res,200,{revision:frame.revision+1});
        }
        const story=path.match(/^\/api\/manage\/frames\/([a-z0-9-]{1,40})\/story$/);
        if(story&&req.method==='POST'){
          const b=await readJson(req),frame=store.byId(story[1]);
          if(!admin(req)||req.headers.origin!==managementOrigin(req))return json(res,403,{error:'Admin origin required'});
          if(!frame?.enabled||frame.revision!==b?.revision)return json(res,409,{error:'Refresh the frame first.'});
          const today=localDay(frame.preferences.zone);
          if(b.action==='cancel'){stories.clear(frame.id);return json(res,200,{ok:true});}
          if(b.action==='dismiss'){
            frame.preferences.dismissed=today;
            const saved=store.update(frame.id,frame,frame.revision);
            cache.delete(frame.id);return json(res,200,attachLink(saved));
          }
          const data=await getAssets(frame,true);
          if(!admin(req)||!assertCurrent(frame,data.providerRevision))return json(res,409,{error:'Refresh the frame first.'});
          const ids=b.mode==='collection'?collection(data.ids,data.details,b):
            plan(data.ids,data.details,b,today,store.playback.trail(frame.id));
          if(b.action==='start'){
            if(!['then','growing','same'].includes(b.mode)||!ids.length||JSON.stringify(ids)!==JSON.stringify(b.ids))
              return json(res,409,{error:'Selection changed. Preview again before starting.'});
            temporary.clear(frame.id,'pin');stories.start(frame,ids);
          }
          return json(res,200,{ids,active:stories.get(frame).length});
        }
        const change=path.match(/^\/api\/manage\/frames\/([a-z0-9-]{1,40})\/(hide|restore)$/);
        if(change&&req.method==='POST'){
          const body=await readJson(req);
          if(!admin(req)||req.headers.origin!==managementOrigin(req))return json(res,403,{error:'Admin origin required'});
          if(!Number.isSafeInteger(body?.revision)||!Number.isSafeInteger(body.seq))return json(res,400,{error:'Invalid reference'});
          const result=store.selection.change(change[1],body.revision,body.seq,change[2]==='hide');
          if(!result)return json(res,409,{error:'Frame changed. Refresh to try again.'});
          cache.delete(change[1]);
          return json(res,200,{...result,revision:body.revision+1});
        }
        const recent=path.match(/^\/api\/manage\/frames\/([a-z0-9-]{1,40})\/(history|hidden)(?:\/(\d+))?$/);
        if(recent&&req.method==='GET')return await history(req,res,recent[1],recent[3],recent[2]==='hidden');
        const m=path.match(/^\/api\/manage\/frames\/([a-z0-9-]{1,40})(\/rotate)?$/);
        if(m){
          const old=store.byId(m[1]);if(!old)return json(res,404,{error:'Frame not found'});
          if(req.method==='DELETE'&&!m[2]){
            const body=await readJson(req);
            if(!admin(req)||req.headers.origin!==managementOrigin(req))return json(res,403,{error:'Admin origin required'});
            if(body?.name!==old.name||body.revision!==old.revision||!store.remove(old.id,old.revision))
              return json(res,409,{error:'Frame changed. Reload before deleting.'});
            cache.delete(old.id);notes.delete(old.id);fleet.forget(old.id);return json(res,200,{ok:true});
          }
          if(req.method==='PUT'&&!m[2]){
            const b=await readJson(req);if(b.revision!==old.revision)return json(res,409,{error:'Frame changed; refresh before saving'});
            const f=frameInput(b,old.display,old.preferences);await checkSources(f);
            if(!admin(req))return json(res,401,{error:'Admin authorization required'});
            const saved=store.update(old.id,f,old.revision);
            if(!saved)return json(res,409,{error:'Frame changed; refresh before saving'});
            cache.delete(old.id);return json(res,200,attachLink(saved));
          }
          if(req.method==='POST'&&m[2]){
            const b=await readJson(req);if(b.revision!==old.revision)return json(res,409,{error:'Frame changed; refresh before rotating'});
            if(!admin(req))return json(res,401,{error:'Admin authorization required'});
            const saved=store.rotate(old.id,old.revision);if(!saved)return json(res,409,{error:'Frame changed'});
            cache.delete(old.id);return json(res,200,attachLink(saved));
          }
        }
      }
      const page=path.match(/^\/display\/([0-9a-f]{48})$/);
      if(page&&req.method==='GET'){
        if(!store.byToken(page[1]))return json(res,404,{error:'Frame not found or disabled'});
        return html(res,render('Family Frames display','<div id="display" class="display" data-token="'+page[1]+'"><div id="slide" class="slide"></div><div id="clock" class="display-clock"><span id="clockDate"></span><strong id="clockTime"></strong></div><div id="photoInfo" class="photo-info" aria-live="off"></div><p id="state" class="state">Loading display.</p><div id="displayControls" class="display-controls"><button id="previous" type="button" aria-label="Previous photo">&#8249;</button><button id="pause" type="button" aria-label="Pause slideshow">&#8545;</button><button id="next" type="button" aria-label="Next photo">&#8250;</button></div></div>','/display.js'));
      }
      const display=path.match(/^\/api\/display\/([0-9a-f]{48})$/);
      if(display&&req.method==='GET'){
        const frame=store.byToken(display[1]);if(!frame)return json(res,404,{error:'Frame not found or disabled'});
        try{
          const params=new URL(req.url,'http://localhost').searchParams;
          const player=params.get('player')==='1';
          if(player&&temporary.sleeping(frame))return json(res,200,{sleeping:true,revision:frame.revision,images:[]});
          const draft=admin(req)&&new URL(req.url,'http://localhost').searchParams.get('layout')==='1';
          const data=await getAssets(frame,draft?'draft':false);if(!assertCurrent(frame,data.providerRevision))return json(res,409,{error:'Frame changed'});
          const smart=new URL(req.url,'http://localhost').searchParams.get('smart')==='1';
          let ids=smart?mix(store.playback.order(frame.id,data.ids),data.details,store.playback.trail(frame.id),
            frame.preferences,data.fresh,store.selection.turn(frame.id)):data.ids;
          const opts=frame.preferences;
          const temperature=smart?await weather(opts):'';
          if(!assertCurrent(frame,data.providerRevision))return json(res,409,{error:'Frame changed'});
          if(player&&temporary.sleeping(frame))return json(res,200,{sleeping:true,revision:frame.revision,images:[]});
          const today=localDay(opts.zone),event=smart&&during(opts,today);
          const seasonal=event?themes[opts.theme]:null;
          const note=smart?noteFor(frame):null;
          const widgets=smart?[temperature,reminder(data.ids,data.details,opts,today)].filter(Boolean):[];
          if(smart)ids=celebrate(ids,data.details,opts,store.selection.turn(frame.id),today);
          let story=false,pinned=false;
          const pin=temporary.get(frame.id,'pin');
          if(smart&&pin){
            if(ids.includes(pin.value)){ids=[pin.value];pinned=true;}
            else temporary.clear(frame.id,'pin');
          }
          if(smart&&!pinned){
            const [first]=stories.get(frame);
            if(first&&ids.includes(first)){ids=[first];story=true;}
            else if(first)stories.clear(frame.id);
          }
          let chronological=false;
          if(event&&opts.collection&&!story&&!pinned){
            const sorted=collection(ids,data.details,opts);
            if(sorted.length){
              const i=sorted.indexOf(store.playback.trail(frame.id)[0])+1;
              ids=sorted.slice(i).concat(sorted.slice(0,i));chronological=true;
            }
          }
          const clips=opts.clips?ids.filter(id=>playable(data.details.get(id))):[];
          return json(res,200,{...(clips.length?{clips}:{}),...(widgets.length?{widgets}:{}),...(note?{message:note.value,ttl:note.expires-Date.now()}:{}),
            ...(seasonal?{season:opts.theme}:{}),...(chronological?{chronological:true}:{}),
            ...(pinned?{pinned:true}:{}),...(smart?{style:{...style(opts),...seasonal},...framing(store.selection,draft&&admin(req)?{...frame,preferences:{...opts,smartFit:true,portraits:true}}:frame,data,ids)}:{}),...(story?{story:true}:{}),...(opts.memories||opts.birthday||frame.preferences.balance||frame.preferences.spaceBursts||frame.preferences.newEvery?{ranked:true}:{}),fit:frame.fit,interval:frame.interval,revision:frame.revision,display:frame.display,images:ids.map(id=>'/media/'+frame.token+'/'+id)});
        }catch{return json(res,503,{error:'Selected photo source is unavailable'});}
      }
      const meta=path.match(/^\/api\/photo-info\/([0-9a-f]{48})\/([a-z0-9-]{1,40})$/i);
      if(meta&&req.method==='GET'&&tokenRe.test(meta[1])){
        const frame=store.byToken(meta[1]);if(!frame)return json(res,404,{error:'Frame not found or disabled'});
        const data=await getAssets(frame);
        if(!assertCurrent(frame,data.providerRevision)||!data.ids.includes(meta[2]))return json(res,404,{error:'Image not assigned to this frame'});
        const options=frame.display;
        if(!options.age&&!options.date&&!options.people&&!options.location&&!options.caption)return json(res,200,{});
        if(frame.source==='demo')return json(res,200,photoInfo(sample(meta[2]),options));
        const p=store.provider();if(!p||p.revision!==data.providerRevision)return json(res,409,{error:'Connection changed'});
        try{
          const asset=await providerClient(p).details(meta[2]);
          if(!assertCurrent(frame,p.revision)||asset?.id!==meta[2]||(asset?.type!=='IMAGE'&&!(frame.preferences.clips&&asset?.type==='VIDEO'))||['locked','hidden','archive'].includes(asset.visibility)||asset.isTrashed)return json(res,404,{error:'Image not assigned to this frame'});
          return json(res,200,photoInfo(asset,options));
        }catch{return json(res,200,{});}
      }
      const motion=path.match(/^\/motion\/([0-9a-f]{48})\/([0-9a-f-]{36})$/);
      if(motion&&req.method==='GET'){
        const frame=store.byToken(motion[1]),id=motion[2];
        const deny=()=>json(res,404,{error:'Motion unavailable'});
        if(!frame?.preferences.clips||frame.source!=='immich'||!uuid.test(id)||temporary.sleeping(frame))return deny();
        try{
          const data=await getAssets(frame),p=store.provider();
          if(!p||!assertCurrent(frame,data.providerRevision)||!data.ids.includes(id))return deny();
          const client=providerClient(p);
          const key=await resolveClip(client,frame,id,allowed);
          if(!key||!assertCurrent(frame,p.revision))return deny();
          const media=await client.video(key);
          if(!assertCurrent(frame,p.revision)||temporary.sleeping(frame))return deny();
          return send(res,200,media.bytes,media.type,{'Content-Length':String(media.bytes.length)});
        }catch{return deny();}
      }
      const media=path.match(/^\/media\/([0-9a-f]{48})\/([a-z0-9-]{1,40})$/i);
      if(media&&req.method==='GET'&&tokenRe.test(media[1])){
        const frame=store.byToken(media[1]);if(!frame)return json(res,404,{error:'Frame not found or disabled'});
        const data=await getAssets(frame);
        if(!assertCurrent(frame,data.providerRevision)||!data.ids.includes(media[2]))return json(res,404,{error:'Image not assigned to this frame'});
        if(frame.source==='demo'){
          return send(res,200,demoLandscape(media[2]),'image/svg+xml');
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

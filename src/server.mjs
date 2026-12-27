import { createServer } from 'node:http';
import { DatabaseSync } from 'node:sqlite';
import { mkdirSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const fixtureSets = {
  alpha: ['dawn', 'forest'],
  beta: ['ocean', 'sunset'],
  empty: []
};
const artwork = {
  dawn: ['#f6c69e','#8d577a','#eecf77'],
  forest: ['#b9d5b4','#306a52','#f2d292'],
  ocean: ['#a4d4e4','#2e667f','#f8e4a5'],
  sunset: ['#e9a2a1','#7d4963','#ffc66a']
};
const files = {
  '/admin.js': ['admin.js','text/javascript; charset=utf-8'],
  '/display.js': ['display.js','text/javascript; charset=utf-8'],
  '/style.css': ['style.css','text/css; charset=utf-8']
};
const send = (res, code, body, type = 'text/plain; charset=utf-8') => {
  res.writeHead(code, {'Content-Type':type,'Cache-Control':'no-store',
    'X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer',
    'Content-Security-Policy':"default-src 'self'; style-src 'self' 'unsafe-inline'; script-src 'self'; img-src 'self'; frame-src 'self'; object-src 'none'; base-uri 'none'; form-action 'self'; frame-ancestors 'self'"});
  res.end(body);
};
const json = (res,code,data) => send(res,code,JSON.stringify(data),'application/json; charset=utf-8');
const html = (res,body) => send(res,200,body,'text/html; charset=utf-8');
const render = (title,body,script) => '<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>'+title+'</title><link rel="stylesheet" href="/style.css"></head><body>'+body+ (script?'<script src="'+script+'"></script>':'') + '</body></html>';

function openProfiles(dataDir) {
  mkdirSync(dataDir,{recursive:true});
  const db = new DatabaseSync(resolve(dataDir,'profiles.sqlite'));
  db.exec('CREATE TABLE IF NOT EXISTS profiles (id TEXT PRIMARY KEY, fit TEXT NOT NULL CHECK(fit IN (\'cover\',\'contain\')), interval INTEGER NOT NULL CHECK(interval BETWEEN 2 AND 300))');
  const seed = db.prepare('INSERT OR IGNORE INTO profiles VALUES (?, ?, ?)');
  seed.run('alpha','contain',8); seed.run('beta','cover',12); seed.run('empty','contain',8);
  return db;
}
function publicProfile(row) {
  return {id:row.id,fit:row.fit,interval:row.interval,images:fixtureSets[row.id].map(id=>'/demo-art/'+id+'.svg')};
}
function validSettings(input) {
  return input && typeof input === 'object' && Object.keys(input).length===2 &&
    ['cover','contain'].includes(input.fit) && Number.isInteger(input.interval) &&
    input.interval>=2 && input.interval<=300;
}
async function readJson(req) {
  let bytes=0, result='';
  for await(const chunk of req){ bytes+=chunk.length; if(bytes>4096) throw new Error('Too large'); result+=chunk.toString('utf8'); }
  return JSON.parse(result);
}
export function createApp({dataDir=resolve(process.env.DATA_DIR||'data')}={}) {
  const db=openProfiles(dataDir);
  const find=db.prepare('SELECT id, fit, interval FROM profiles WHERE id=?');
  const list=db.prepare('SELECT id, fit, interval FROM profiles ORDER BY id');
  const update=db.prepare('UPDATE profiles SET fit=?, interval=? WHERE id=?');
  const server=createServer(async(req,res)=>{
    try {
      const url=new URL(req.url,'http://localhost');
      const path=url.pathname;
      if(req.method==='GET' && path==='/health') return json(res,200,{status:'ok',mode:'synthetic'});
      if(req.method==='GET' && path==='/') return html(res,render('Family Frames','<main class="dashboard"><header><p class="eyebrow">DEVELOPMENT BASELINE</p><h1>Family Frames</h1><p>Manage your displays. Synthetic art only; no Immich connection yet.</p></header><section id="profiles" class="profiles" aria-live="polite">Loading profiles…</section></main>','/admin.js'));
      if(req.method==='GET' && files[path]){
        const [file,type]=files[path]; return send(res,200,readFileSync(new URL(file,import.meta.url)),type);
      }
      const frame=path.match(/^\/frame\/(alpha|beta|empty)$/);
      if(req.method==='GET' && frame && find.get(frame[1])) return html(res,render('Family Frames display','<div id="display" class="display" data-profile="'+frame[1]+'"><div id="slide" class="slide"></div><p id="state" class="state">Loading display…</p></div>','/display.js'));
      if(req.method==='GET' && path==='/api/profiles') return json(res,200,list.all().map(publicProfile));
      const match=path.match(/^\/api\/frame\/(alpha|beta|empty)$/);
      if(match){
        const row=find.get(match[1]);
        if(!row) return json(res,404,{error:'Frame not found'});
        if(req.method==='GET') return json(res,200,publicProfile(row));
        if(req.method==='PUT'){
          // JSON requires a same-origin browser request; never grant cross-origin access.
          if(req.headers.origin && req.headers.origin !== 'http://'+req.headers.host && req.headers.origin !== 'https://'+req.headers.host) return json(res,403,{error:'Cross-origin setting change forbidden'});
          if(!/^application\/json(?:;|$)/i.test(req.headers['content-type']||'')) return json(res,415,{error:'JSON required'});
          let input; try{input=await readJson(req);}catch{return json(res,400,{error:'Invalid JSON'});}
          if(!validSettings(input)) return json(res,400,{error:'Fit must be contain or cover; interval must be an integer from 2 to 300 seconds'});
          update.run(input.fit,input.interval,row.id);
          return json(res,200,publicProfile(find.get(row.id)));
        }
      }
      const art=path.match(/^\/demo-art\/(dawn|forest|ocean|sunset)\.svg$/);
      if(req.method==='GET' && art){
        const [a,b,c]=artwork[art[1]];
        return send(res,200,'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1200 800"><rect width="1200" height="800" fill="'+a+'"/><circle cx="880" cy="230" r="115" fill="'+c+'"/><path d="M0 680 L300 270 L550 580 L780 370 L1200 700 V800 H0Z" fill="'+b+'"/></svg>','image/svg+xml');
      }
      return json(res,404,{error:'Not found'});
    } catch { if(!res.headersSent) json(res,500,{error:'Unexpected server error'}); else res.end(); }
  });
  server.on('close',()=>db.close());
  return server;
}
if(process.argv[1] && resolve(process.argv[1])===fileURLToPath(import.meta.url)){
  createApp().listen(Number(process.env.PORT||8765),process.env.HOST||'127.0.0.1',()=>console.log('Family Frames demo ready; synthetic art only.'));
}

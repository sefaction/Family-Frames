import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,rm,readFile,writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {once} from 'node:events';
import {createServer,request as httpRequest} from 'node:http';
import {DatabaseSync} from 'node:sqlite';
import {createApp} from '../src/server.mjs';

const settings=(name,source='demo',albums=[],people=[])=>({name,source,albums,people,allPeople:false,fit:'contain',interval:8,enabled:true});
async function listening(app){
  app.listen(0,'127.0.0.1');await once(app,'listening');
  return {url:'http://127.0.0.1:'+app.address().port,close:()=>new Promise((resolve,reject)=>app.close(e=>e?reject(e):resolve()))};
}
function start(dataDir,adminPassword=''){return listening(createApp({dataDir,adminPassword}));}
function client(server,cookie=''){
  return async(path,method='GET',body,headers={})=>fetch(server.url+path,{method,headers:{...cookie?{Cookie:cookie}:{},...body?{'Content-Type':'application/json'}:{},...headers},body:body?JSON.stringify(body):undefined});
}
const displayApi=f=>'/api'+f.displayPath;
const aID='11111111-1111-4111-8111-111111111111',bID='22222222-2222-4222-8222-222222222222',pID='33333333-3333-4333-8333-333333333333',xID='44444444-4444-4444-8444-444444444444',yID='55555555-5555-4555-8555-555555555555';
const sampleKey='synthetic-test-key-only', password='synthetic-admin-passphrase';
test('legacy migration, independently managed persistent frame URLs, media isolation, revocation and empty selection',async()=>{
  const dir=await mkdtemp(join(tmpdir(),'family-frames-test-'));let server;
  try{
    const old=new DatabaseSync(join(dir,'profiles.sqlite'));old.exec("CREATE TABLE profiles(id TEXT PRIMARY KEY,fit TEXT,interval INTEGER);INSERT INTO profiles VALUES('alpha','cover',19)");old.close();
    server=await start(dir);let req=client(server);
    assert.equal((await req('/health')).status,200);
    const dashboard=await(await req('/')).text();
    assert.match(dashboard,/Family Frames/);
    assert.match(dashboard,/href="\/admin\.css"/);
    assert.match(dashboard,/src="\/admin\.js"/);
    assert.doesNotMatch(dashboard,/\/display\//);
    assert.match((await req('/admin.css')).headers.get('content-type'),/^text\/css/);
    const list=await(await req('/api/manage/frames')).json();
    assert.equal(list.find(x=>x.id==='alpha').interval,19);
    const a=await(await req('/api/manage/frames','POST',settings('New A','demo',['demo-landscapes']))).json();
    const b=await(await req('/api/manage/frames','POST',settings('New B','demo',['demo-coast']))).json();
    assert.notEqual(a.displayPath,b.displayPath);assert.match(a.displayPath,/^\/display\/[0-9a-f]{48}$/);
    const display=await(await req(a.displayPath)).text();
    assert.match(display,/display.js/);
    assert.match(display,/href="\/style\.css"/);
    assert.doesNotMatch(display,/admin\.css/);
    let d=await(await req(displayApi(a))).json();assert.equal(d.images.length,2);
    assert.deepEqual(Object.keys(d).sort(),['display','fit','images','interval','revision']);
    const bImages=(await(await req(displayApi(b))).json()).images;
    assert.equal((await req(d.images[0])).status,200);
    assert.deepEqual(await(await req('/api/photo-info/'+d.images[0].slice(7))).json(),{});
    assert.equal((await req('/api/photo-info/'+d.images[0].slice(7).replace(a.displayPath.slice(9),b.displayPath.slice(9)))).status,404);
    assert.equal((await req(d.images[0].replace(a.displayPath.slice(9),b.displayPath.slice(9)))).status,404);
    const next={...settings('Renamed A','demo',['demo-landscapes']),revision:a.revision,fit:'cover',interval:17,display:{clock:false,date:true,age:true,people:true,location:true,caption:true,transition:'slide',duration:500,backdrop:'solid',clockFormat:'24h',overlaySize:'large'}};
    const saved=await(await req('/api/manage/frames/'+a.id,'PUT',next)).json();
    assert.equal(saved.displayPath,a.displayPath);
    assert.equal(saved.display.transition,'slide');assert.equal(saved.display.clock,false);
    assert.equal((await req('/api/manage/frames/'+a.id,'PUT',{...next,revision:saved.revision,display:{duration:99999}})).status,400);
    assert.equal((await req('/api/manage/frames/'+a.id,'PUT',{...next,revision:saved.revision,display:{unexpected:true}})).status,400);
    const details=await(await req('/api/photo-info/'+d.images[0].slice(7))).json();
    assert.equal(details.ages[0],'3 years, 4 months');
    assert.equal(b.display.age,false);
    assert.equal(details.location,'Example City, Example Region, Example Country');assert.ok(details.people.length);assert.equal(details.caption,'A sample photograph');
    assert.equal((await req('/api/manage/frames/'+a.id,'PUT',next)).status,409);
    assert.equal((await req('/api/manage/frames/'+a.id,'PUT',{...next,revision:saved.revision,interval:0})).status,400);
    assert.equal((await req('/api/manage/frames/'+a.id,'PUT',{...next,revision:saved.revision,albums:['missing']})).status,400);
    assert.equal((await req('/api/manage/frames/'+a.id,'PUT',{...next,revision:saved.revision},{Origin:'https://unrelated.invalid'})).status,403);
    assert.deepEqual((await(await req(displayApi(b))).json()).images,bImages);
    const empty=await(await req('/api/manage/frames','POST',settings('Empty A'))).json();
    assert.deepEqual((await(await req(displayApi(empty))).json()).images,[]);
    assert.equal((await req('/api/manage/connection','POST',{url:'http://localhost:1',key:sampleKey})).status,403);
    const rotated=await(await req('/api/manage/frames/'+a.id+'/rotate','POST',{revision:saved.revision})).json();
    assert.notEqual(rotated.displayPath,a.displayPath);assert.equal((await req(a.displayPath)).status,404);
    assert.equal((await req(d.images[0])).status,404);
    await server.close();server=await start(dir);req=client(server);
    const after=(await(await req('/api/manage/frames')).json()).find(x=>x.id===a.id);
    assert.equal(after.name,'Renamed A');assert.equal(after.interval,17);assert.equal(after.displayPath,rotated.displayPath);assert.deepEqual(after.display,saved.display);
    assert.equal((await req('/api/photo-info/'+d.images[0].slice(7))).status,404);
    const oldDb=new DatabaseSync(join(dir,'profiles.sqlite'));
    assert.ok(!JSON.parse(oldDb.prepare('SELECT settings FROM frame_display_options WHERE frame_id=?').get(a.id).settings).age);
    oldDb.exec('VACUUM INTO '+JSON.stringify(join(dir,'backup.sqlite')).replaceAll('"',"'"));oldDb.close();
    const backupDir=await mkdtemp(join(tmpdir(),'family-frames-backup-'));
    try{const {copyFile}=await import('node:fs/promises');await copyFile(join(dir,'backup.sqlite'),join(backupDir,'profiles.sqlite'));const restored=await start(backupDir);try{const r=(await(await client(restored)('/api/manage/frames')).json()).find(x=>x.id===a.id);assert.equal(r.displayPath,rotated.displayPath);assert.deepEqual(r.display,saved.display);}finally{await restored.close();}}finally{await rm(backupDir,{force:true,recursive:true});}
    const disabled=await(await req('/api/manage/frames/'+b.id,'PUT',{...settings('New B','demo',['demo-coast']),enabled:false,revision:b.revision})).json();
    assert.equal(disabled.enabled,false);assert.equal((await req(b.displayPath)).status,404);assert.equal((await req(bImages[0])).status,404);
  }finally{if(server)await server.close();await rm(dir,{recursive:true,force:true});}
});
test('authenticated read-only Immich connection, catalog, strict filtered source and thumbnail authorization',async()=>{
  const requests=[];let redirects=0,stillAllowed=true;
  const target=await listening(createServer((req,res)=>{redirects++;res.end('unexpected');}));
  const provider=await listening(createServer(async(req,res)=>{
    const u=new URL(req.url,'http://localhost');requests.push({path:u.pathname,method:req.method,key:req.headers['x-api-key']});
    const json=v=>{res.setHeader('Content-Type','application/json');res.end(JSON.stringify(v));};
    if(req.headers['x-api-key']!==sampleKey){res.statusCode=401;return res.end();}
    if(u.pathname==='/api/server/version')return json({major:4,minor:0,patch:0});
    if(u.pathname==='/api/albums')return json(u.searchParams.has('isOwned')?[{id:aID,albumName:'Synthetic Album A'}]:[{id:bID,albumName:'Synthetic Album B'}]);
    if(u.pathname==='/api/people')return json({people:[{id:pID,name:'Synthetic Person',isHidden:false}]});
    if(u.pathname==='/api/search/random'){
      const chunks=[];for await(const c of req)chunks.push(c);
      const body=JSON.parse(Buffer.concat(chunks).toString());assert.equal(body.filter.type.eq,'IMAGE');assert.equal(body.filter.visibility.eq,'timeline');
      assert.ok(body.filter.or.length>0);const branches=body.filter.or;
      if(body.filter.id){
        assert.deepEqual(body.filter.id,{eq:xID});assert.equal(body.size,1);
        assert.deepEqual(branches,[{albumIds:{any:[aID]}},{personIds:{any:[pID]}}]);
        if(!stillAllowed)return json([]);
      }
      return json(branches[0].albumIds?.any.includes(aID)?[{id:xID,type:'IMAGE',visibility:'timeline'}]:[{id:yID,type:'IMAGE',visibility:'timeline'}]);
    }
    if(u.pathname==='/api/assets/'+xID)return json({id:xID,type:'IMAGE',visibility:'timeline',localDateTime:'2021-08-09T14:00:00.000Z',ownerId:'private-owner',originalPath:'/private/not-a-photo-path',exifInfo:{city:'Sample City',state:'Sample State',country:'Sample Country',latitude:12.34,longitude:56.78,description:'Synthetic caption'},people:[{id:pID,name:'Sample Person',birthDate:'2018-04-09'},{id:'hidden',name:'Hidden Person',isHidden:true}]});
    if(u.pathname==='/api/assets/'+xID+'/thumbnail'){res.setHeader('Content-Type','image/png');return res.end(Buffer.from('synthetic-image'));}
    if(u.pathname==='/api/assets/'+yID+'/thumbnail'){res.writeHead(302,{Location:target.url+'/image'});return res.end();}
    res.statusCode=404;res.end();
  }));
  const dir=await mkdtemp(join(tmpdir(),'family-frames-auth-'));let server;
  try{
    server=await start(dir,password);const anonymous=client(server);
    assert.equal((await anonymous('/api/manage/frames')).status,401);
    assert.equal((await anonymous('/api/manage/connection','POST',{url:provider.url,key:sampleKey})).status,401);
    const login=await anonymous('/api/login','POST',{password});assert.equal(login.status,200);
    const cookie=login.headers.get('set-cookie').split(';')[0],req=client(server,cookie);
    const result=await req('/api/manage/connection','POST',{url:provider.url,key:sampleKey});assert.equal(result.status,200);
    const info=await result.json();assert.equal(info.version,'4.0.0');assert.equal(info.albumCount,2);assert.ok(!JSON.stringify(info).includes(sampleKey));
    assert.ok(!(await readFile(join(dir,'profiles.sqlite'))).includes(Buffer.from(sampleKey)));
    const catalog=await(await req('/api/manage/catalog?source=immich')).json();assert.equal(catalog.albums.length,2);assert.equal(catalog.people.length,1);
    const a=await(await req('/api/manage/frames','POST',{...settings('Live A','immich',[aID],[pID]),display:{date:true,age:true,people:true,location:true,caption:true}})).json();
    const b=await(await req('/api/manage/frames','POST',settings('Live B','immich',[bID]))).json();
    const empty=await(await req('/api/manage/frames','POST',settings('Live Empty','immich'))).json();
    const before=requests.length;
    assert.deepEqual((await(await anonymous(displayApi(empty))).json()).images,[]);assert.equal(requests.length,before);
    const d=await(await anonymous(displayApi(a))).json();assert.equal(d.images.length,1);assert.ok(!JSON.stringify(d).includes(sampleKey));assert.ok(!JSON.stringify(d).includes(provider.url));
    assert.equal((await anonymous(d.images[0])).status,200);
    const metaPath='/api/photo-info/'+d.images[0].slice(7);
    const metadata=await(await anonymous(metaPath)).json();
    assert.deepEqual(metadata,{ages:['3 years, 4 months'],date:'2021-08-09',people:['Sample Person'],location:'Sample City, Sample State, Sample Country',caption:'Synthetic caption'});
    assert.ok(!JSON.stringify(metadata).includes('private-owner'));assert.ok(!JSON.stringify(metadata).includes('12.34'));
    const beforeMeta=requests.length;
    assert.equal((await anonymous(metaPath.replace(a.displayPath.slice(9),b.displayPath.slice(9)))).status,404);
    assert.equal(requests.filter(x=>x.path==='/api/assets/'+xID).length,1);
    assert.ok(requests.length>=beforeMeta);
    assert.equal((await anonymous(d.images[0].replace(a.displayPath.slice(9),b.displayPath.slice(9)))).status,404);
    const bDisplay=await(await anonymous(displayApi(b))).json();
    assert.notEqual((await anonymous(bDisplay.images[0])).status,200);assert.equal(redirects,0);
    const noMetaCount=requests.filter(x=>x.path==='/api/assets/'+yID).length;
    assert.deepEqual(await(await anonymous('/api/photo-info/'+bDisplay.images[0].slice(7))).json(),{});
    assert.equal(requests.filter(x=>x.path==='/api/assets/'+yID).length,noMetaCount);
    const next=password+'-changed';
    const change=await req('/api/manage/password','POST',{currentPassword:password,newPassword:next,confirmPassword:next},{Origin:server.url});
    assert.equal(change.status,200);
    assert.equal((await req('/api/manage/frames')).status,401);
    assert.equal((await anonymous(d.images[0])).status,200);
    const fresh=await anonymous('/api/login','POST',{password:next});
    const updated=client(server,fresh.headers.get('set-cookie').split(';')[0]);
    assert.equal((await updated('/api/manage/catalog?source=immich')).status,200);
    const rotated=await(await updated('/api/manage/frames/'+a.id+'/rotate','POST',{revision:a.revision})).json();
    assert.equal((await anonymous(d.images[0])).status,404);
    assert.equal((await anonymous(rotated.displayPath)).status,200);
    assert.equal((await anonymous(metaPath)).status,404);
    await updated('/api/logout','POST',{});assert.equal((await updated('/api/manage/frames')).status,401);
    await server.close();server=await start(dir);const locked=client(server);
    assert.equal((await(await locked('/api/session')).json()).locked,true);
    assert.equal((await locked('/api/manage/frames')).status,401);
    assert.deepEqual((await(await locked(displayApi(rotated))).json()).images,[]);
  }finally{if(server)await server.close();await provider.close();await target.close();await rm(dir,{recursive:true,force:true});}
});

test('non-loopback HTTP admin requires explicit private LAN opt-in; separate display origin cannot manage',async()=>{
  const dir=await mkdtemp(join(tmpdir(),'family-frames-deploy-'));let server;
  try{
    assert.throws(()=>createApp({dataDir:dir,adminPassword:password,adminOrigin:'http://192.168.1.20:8765'}),/explicit private-LAN opt-in/);
    assert.throws(()=>createApp({dataDir:dir,adminPassword:password,adminOrigin:'http://192.168.example.invalid:8765',allowInsecureLanAdmin:true}),/explicit private-LAN opt-in/);
    server=await listening(createApp({dataDir:dir,adminPassword:password,adminOrigin:'http://192.168.1.20:8765',displayOrigin:'http://192.168.1.20:8766',allowInsecureLanAdmin:true}));
    const hostReq=(path,method='GET',body,headers={})=>new Promise((resolve,reject)=>{const r=httpRequest(server.url+path,{method,headers:{...(body?{'Content-Type':'application/json'}:{}),...headers}},res=>{let s='';res.on('data',c=>s+=c);res.on('end',()=>resolve({status:res.statusCode,headers:{get:n=>res.headers[n]?.[0]??null},json:async()=>JSON.parse(s)}));});r.on('error',reject);r.end(body?JSON.stringify(body):undefined);});
    const req=hostReq;
    assert.equal((await req('/api/session','GET',undefined,{Host:'192.168.1.20:8766'})).status,404);
    assert.equal((await req('/api/login','POST',{password},{Host:'192.168.1.20:8766'})).status,403);
    const login=await req('/api/login','POST',{password},{Host:'192.168.1.20:8765',Origin:'http://192.168.1.20:8765'});
    assert.equal(login.status,200);
    const cookie=login.headers.get('set-cookie').split(';')[0];const auth=(p,m,b,h)=>hostReq(p,m,b,{...h,Cookie:cookie});
    assert.equal((await auth('/api/manage/frames','GET',undefined,{Host:'192.168.1.20:8766'})).status,401);
    const [frame]=await(await auth('/api/manage/frames','GET',undefined,{Host:'192.168.1.20:8765'})).json();
    const report='/api/shown/'+frame.displayPath.split('/').pop();
    const body={asset:'dawn',revision:frame.revision};
    const player={Host:'192.168.1.20:8766',Origin:'http://192.168.1.20:8766'};
    assert.equal((await hostReq(report,'POST',body,player)).status,200);
    assert.equal((await hostReq(report,'POST',body,{...player,Origin:'http://192.168.1.20:8765'})).status,403);
    const s=await(await auth('/api/session','GET',undefined,{Host:'192.168.1.20:8765'})).json();assert.equal(s.displayOrigin,'http://192.168.1.20:8766');
  }finally{if(server)await server.close();await rm(dir,{recursive:true,force:true});}
});

test('admin password change requires reauthentication, persists and revokes every session',async()=>{
  const dir=await mkdtemp(join(tmpdir(),'frames-auth-'));
  let server;
  const path='/api/manage/password',dbFile=join(dir,'profiles.sqlite');
  const next='synthetic-only-change-☀';
  const payload={currentPassword:password,newPassword:next,confirmPassword:next};
  const login=p=>client(server)('/api/login','POST',{password:p});
  async function signedIn(p){
    const response=await login(p);
    assert.equal(response.status,200);
    return client(server,response.headers.get('set-cookie').split(';')[0]);
  }
  try{
    server=await start(dir);
    assert.equal((await client(server)(path,'POST',payload,{Origin:server.url})).status,403);
    await server.close();
    server=await start(dir,password);
    const a=await signedIn(password),b=await signedIn(password);
    const frames=await(await a('/api/manage/frames')).json();
    const origin={Origin:server.url};
    const change=fields=>a(path,'POST',{...payload,...fields},origin);
    assert.equal((await client(server)(path,'POST',payload,origin)).status,401);
    assert.equal((await a(path,'POST',payload)).status,403);
    assert.equal((await a(path,'POST',payload,{Origin:'https://example.invalid'})).status,403);
    assert.equal((await change({currentPassword:'incorrect'})).status,401);
    assert.equal((await change({confirmPassword:'mismatch'})).status,400);
    for(const value of ['short',password,' '.repeat(20),'a'.repeat(257),null]){
      assert.equal((await change({newPassword:value,confirmPassword:value})).status,400);
    }
    const response=await change({});
    assert.equal(response.status,200);
    assert.match(response.headers.get('set-cookie'),/Max-Age=0/);
    assert.deepEqual(await response.json(),{ok:true});
    for(const req of [a,b])assert.equal((await req('/api/manage/frames')).status,401);
    assert.equal((await login(password)).status,401);
    await signedIn(next);
    await server.close();
    const backup=await readFile(dbFile);
    assert.ok(!backup.includes(Buffer.from(next)));
    server=await start(dir);
    assert.equal((await client(server)('/api/manage/frames')).status,401);
    await server.close();
    server=await start(dir,password);
    assert.equal((await login(password)).status,401);
    const restored=await signedIn(next);
    assert.deepEqual(await(await restored('/api/manage/frames')).json(),frames);
    const replacement=next+'-second';
    assert.equal((await restored(path,'POST',{currentPassword:next,newPassword:replacement,confirmPassword:replacement},{Origin:server.url})).status,200);
    assert.equal((await login(next)).status,401);
    await signedIn(replacement);
    await server.close();
    // Exercise offline owner recovery and a restore of the pre-recovery database.
    const db=new DatabaseSync(dbFile);
    db.prepare("DELETE FROM frame_schema WHERE key='admin_verifier'").run();db.close();
    server=await start(dir,password);
    await signedIn(password);
    await server.close();
    await writeFile(dbFile,backup);
    server=await start(dir,password);
    await signedIn(next);
    assert.equal((await login(password)).status,401);
  }finally{if(server)await server.close();await rm(dir,{recursive:true,force:true});}
});

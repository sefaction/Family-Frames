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
import {short} from '../src/clips.mjs';

test('clips require positive bounded milliseconds',()=>{
  for(const duration of [0,null,13000,'00:00:01',-1,0.2])assert.equal(short({type:'VIDEO',duration}),false);
  assert.ok(short({type:'VIDEO',duration:12000}));
});

test('short videos and Live Photos require fresh association, selection and per-frame opt-in',async()=>{
  let visibility='timeline',companion='hidden',owner='synthetic',motionRequests=0,linked=true,allowed=true,duration=3500,format='video/mp4';
  const provider=await listening(createServer(async(req,res)=>{
    const u=new URL(req.url,'http://localhost');
    const json=data=>{res.setHeader('Content-Type','application/json');res.end(JSON.stringify(data));};
    if(req.headers['x-api-key']!==sampleKey){res.statusCode=401;return res.end();}
    if(u.pathname==='/api/server/version')return json({major:4,minor:0,patch:1});
    if(u.pathname==='/api/albums')return json([{id:aID,albumName:'Sample'}]);
    if(u.pathname==='/api/people')return json({people:[]});
    const video={id:yID,type:'VIDEO',duration,visibility:'timeline',ownerId:'synthetic'};
    const image={id:xID,type:'IMAGE',livePhotoVideoId:pID,visibility:'timeline',ownerId:'synthetic'};
    if(u.pathname==='/api/search/random'){
      const chunks=[];for await(const chunk of req)chunks.push(chunk);
      const {filter}=JSON.parse(Buffer.concat(chunks).toString());
      assert.deepEqual(filter.or,[{albumIds:{any:[aID]}}]);
      const asset=filter.type.eq==='VIDEO'?video:image;
      return json(allowed&&(!filter.id||asset.id===filter.id.eq)?[asset]:[]);
    }
    if(u.pathname==='/api/assets/'+xID)return json({...image,livePhotoVideoId:linked?pID:null});
    if(u.pathname==='/api/assets/'+pID)return json({...video,id:pID,visibility:companion,ownerId:owner});
    if(u.pathname==='/api/assets/'+yID)return json({...video,visibility});
    if(u.pathname.endsWith('/video/playback')){
      motionRequests++;res.setHeader('Content-Type',format);return res.end('synthetic-video');
    }
    res.statusCode=404;res.end();
  }));
  const dir=await mkdtemp(join(tmpdir(),'clips-'));
  let server;
  try{
    server=await start(dir,password);
    const login=await client(server)('/api/login','POST',{password});
    const req=client(server,login.headers.get('set-cookie').split(';')[0]);
    assert.equal((await req('/api/manage/connection','POST',{url:provider.url,key:sampleKey})).status,200);
    const first=await (await req('/api/manage/frames','POST',settings('Sample','immich',[aID]))).json();
    const feed=()=>req(displayApi(first)+'?smart=1').then(r=>r.json());
    const motion=id=>req(first.displayPath.replace('/display/','/motion/')+'/'+id);
    assert.equal((await feed()).clips,undefined);
    assert.equal((await motion(xID)).status,404);
    const root='/api/manage/frames/'+first.id;
    const frame=await (await req(root,'PUT',{...first,preferences:{clips:true}})).json();
    assert.deepEqual((await feed()).clips,[xID,yID]);
    assert.equal((await motion(pID)).status,404);
    assert.equal((await motion(yID)).status,200);
    assert.equal(await (await motion(xID)).text(),'synthetic-video');
    visibility='hidden';assert.equal((await motion(yID)).status,404);
    visibility='timeline';companion='locked';assert.equal((await motion(xID)).status,404);
    companion='hidden';owner='another';assert.equal((await motion(xID)).status,404);
    owner='synthetic';linked=false;
    assert.equal((await motion(xID)).status,404);
    duration=12001;assert.equal((await motion(yID)).status,404);
    duration=1000;allowed=false;assert.equal((await motion(yID)).status,404);
    assert.equal(motionRequests,2);
    allowed=true;format='text/html';assert.equal((await motion(yID)).status,404);
    await req(root+'/rotate','POST',{revision:frame.revision});
    assert.equal((await motion(xID)).status,404);
  }finally{if(server)await server.close();await provider.close();await rm(dir,{recursive:true,force:true});}
});

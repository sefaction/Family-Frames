import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {once} from 'node:events';
import {createApp} from '../src/server.mjs';
import {openStore} from '../src/frames.mjs';
import {mix,sameBurst,preferences} from '../src/selection.mjs';

test('fair, unique, bounded rotation with sparse years, people and bursts',()=>{
  const photo=(id,year,second,...people)=>[id,{localDateTime:year+'-03-09T10:00:0'+second+'Z',people:people.map(id=>({id}))}];
  const details=new Map([photo('a',2020,1,'x'),photo('b',2020,3,'x'),photo('c',2020,4,'x','y'),photo('d',2024,2,'z'),['e',{}]]);
  const ids=[...details.keys()],opts=preferences({balance:true,spaceBursts:true,newEvery:3});
  const result=mix(ids,details,[],opts);
  assert.deepEqual(result.slice(0,2),['a','d']);
  assert.deepEqual(result.sort(),ids);
  assert.deepEqual(mix(['b','c'],details,['a'],opts).sort(),['b','c']);
  assert.equal(mix(ids,details,[],opts,new Set(['d']),0)[0],'d');
  assert.equal(mix(ids,details,[],opts,new Set(['d']),1)[0],'a');
  assert.equal(sameBurst({},{}),false);
  assert.equal(sameBurst({stackId:'one'},{stackId:'two'}),false);
  assert.equal(sameBurst(details.get('a'),details.get('b')),true);
  assert.throws(()=>preferences({newEvery:1}));
});

test('newly matched photos, including old captures, survive restart and expire',async()=>{
  const dir=await mkdtemp(join(tmpdir(),'discover-'));
  let store=openStore(dir);
  try{
    const now=Date.now();
    assert.equal(store.selection.observe('alpha',['a'],now).size,0);
    assert.deepEqual([...store.selection.observe('alpha',['b','a'],now)],['b']);
    store.selection.consumed('alpha','b');
    store.selection.observe('alpha',['c'],now);
    store.close();store=openStore(dir);
    assert.deepEqual([...store.selection.observe('alpha',['b','a','c'],now+20)],['c']);
    assert.equal(store.selection.observe('alpha',['b','a','c'],now+86400001).size,0);
    store.playback.shown('alpha','a');
    assert.equal(store.selection.turn('alpha'),1);
    assert.equal(store.selection.turn('beta'),0);
  }finally{store.close();await rm(dir,{recursive:true,force:true});}
});

test('authenticated frame-only hide, undo, stale delete rejection, permanent revocation and restart',async()=>{
  const dir=await mkdtemp(join(tmpdir(),'select-'));
  const password='synthetic-fixture-only';
  let server,url,cookie;
  const req=(path,method='GET',body,auth=true)=>fetch(url+path,{method,headers:{Origin:url,'Content-Type':'application/json',...(auth?{Cookie:cookie}:{})},body:body?JSON.stringify(body):undefined});
  async function start(){
    server=createApp({dataDir:dir,adminPassword:password});
    server.listen(0,'127.0.0.1');await once(server,'listening');
    url='http://127.0.0.1:'+server.address().port;
    cookie=(await req('/api/login','POST',{password},false)).headers.get('set-cookie').split(';')[0];
  }
  const stop=()=>new Promise(resolve=>server.close(resolve));
  try{
    await start();
    const api='/api/manage/frames',root=api+'/alpha';
    const [frame,other]=await (await req(api)).json();
    const peer=api+'/'+other.id;
    const second=await (await req(peer,'PUT',{...other,albums:frame.albums})).json();
    const saved=await (await req(root,'PUT',{...frame,preferences:{balance:true},albums:['demo-landscapes'],people:['demo-person-a'],allPeople:true})).json();
    const feed=()=>req('/api'+frame.displayPath).then(r=>r.json());
    const [img]=(await feed()).images;
    const report='/api/shown/'+frame.displayPath.split('/').pop();
    const asset=img.split('/').pop();
    assert.equal((await req(report,'POST',{asset,revision:saved.revision})).status,200);
    const [row]=await (await req(root+'/history')).json();
    const body={revision:saved.revision,seq:row.seq};
    const beat=report.replace('/shown/','/heartbeat/');
    const player={revision:saved.revision,client:'syntheticplayer',asset};
    assert.equal((await req(beat,'POST',player,false)).status,200);
    assert.equal((await req(root+'/control','GET',null,false)).status,401);
    assert.equal((await req(root+'/control','POST',{...body,action:'next'},false)).status,401);
    assert.equal((await req(root+'/control','POST',{...body,action:'next'})).status,200);
    assert.equal((await (await req(root+'/control')).json()).current.seq,row.seq);
    assert.equal((await (await req(peer+'/control')).json()).current,null);
    assert.equal((await req(root+'/hide','POST',body,false)).status,401);
    const hidden=await (await req(root+'/hide','POST',body)).json();
    assert.equal((await req(beat,'POST',player,false)).status,404);
    assert.equal((await req(img)).status,404);
    const same=(await (await req('/api'+other.displayPath)).json()).images[0];
    assert.equal(same.split('/').pop(),asset);
    assert.equal((await req(same)).status,200);
    assert.equal((await req(peer+'/restore','POST',{...hidden,revision:second.revision})).status,409);
    assert.equal((await req(root+'/history/'+row.seq)).status,404);
    assert.equal((await req(report,'POST',{asset,revision:hidden.revision})).status,404);
    assert.equal((await req(root+'/hidden/'+hidden.seq,'GET',null,false)).status,401);
    assert.equal((await req(root+'/hidden/'+hidden.seq)).status,200);
    await stop();await start();
    assert.ok(!(await feed()).images.includes(img));
    assert.ok((await (await req(api)).json())[0].preferences.balance);
    const restored=await (await req(root+'/restore','POST',hidden)).json();
    assert.ok((await feed()).images.includes(img));
    assert.equal((await req(root,'DELETE',saved)).status,409);
    const del={name:frame.name,revision:restored.revision};
    assert.equal((await req(root,'DELETE',{...del,name:'Other'})).status,409);
    assert.equal((await req(root,'DELETE',del,false)).status,401);
    assert.equal((await req(root,'DELETE',del)).status,200);
    for(const path of [img,frame.displayPath,'/api'+frame.displayPath,root+'/history'])assert.equal((await req(path)).status,404);
    await stop();await start();
    assert.equal((await req(frame.displayPath)).status,404);
    assert.equal((await req(other.displayPath)).status,200);
  }finally{if(server?.listening)await stop();await rm(dir,{recursive:true,force:true});}
});

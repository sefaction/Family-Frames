import {test} from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {mkdtemp,rm,copyFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {once} from 'node:events';
import {createApp} from '../src/server.mjs';
import {playbackStore} from '../src/playback.mjs';

test('history is bounded per frame and favors unseen then oldest, preserving ties',()=>{
  const db=new DatabaseSync(':memory:');
  try{
    db.exec("CREATE TABLE frames(id TEXT PRIMARY KEY,source,albums,people,all_people,enabled,token); INSERT INTO frames(id) VALUES('a'),('b')");
    const p=playbackStore(db);
    const insert=db.prepare('INSERT INTO playback(frame_id,asset,shown_at) VALUES(?,?,?)');
    for(let i=0;i<200;i++)insert.run('a','img'+i,i);
    assert.equal(db.prepare('SELECT count(*) AS n FROM playback').get().n,180);
    assert.equal(p.recent('a').length,20);
    const ids=['img199','img198','img0','new','img20'];
    assert.deepEqual(p.order('a',ids),['img0','new','img20','img198','img199']);
    assert.deepEqual(p.order('b',ids),ids);
    assert.deepEqual(p.order('a',[]),[]);
    assert.deepEqual(p.order('a',['img198']),['img198']);
    p.shown('a','img20');p.shown('a','img20');
    assert.equal(p.recent('a')[0].asset,'img20');
    assert.equal(db.prepare('SELECT count(*) AS n FROM playback').get().n,180);
  }finally{db.close();}
});

test('only the paired player can report, only admins can read, and restarts preserve history',async()=>{
  const dir=await mkdtemp(join(tmpdir(),'frames-playback-'));
  const password='synthetic-fixture-only';
  let server,url,cookie;
  async function request(path,method='GET',body,origin=url,admin=true){
    return fetch(url+path,{method,headers:{Origin:origin,'Content-Type':'application/json',...(admin?{Cookie:cookie}:{})},
      body:body?JSON.stringify(body):undefined});
  }
  async function start(){
    server=createApp({dataDir:dir,adminPassword:password});
    server.listen(0,'127.0.0.1');await once(server,'listening');
    url='http://127.0.0.1:'+server.address().port;
    const login=await request('/api/login','POST',{password},url,false);
    cookie=login.headers.get('set-cookie').split(';')[0];
  }
  const stop=()=>new Promise(resolve=>server.close(resolve));
  try{
    await start();
    const frames=await(await request('/api/manage/frames')).json();
    const frame=frames.find(f=>f.id==='alpha'),other=frames.find(f=>f.id==='beta');
    const api='/api/manage/frames/alpha',history=api+'/history';
    const feed=async()=> (await(await request('/api'+frame.displayPath+'?smart=1')).json()).images;
    const list=async()=> (await request(history)).json();
    const shown='/api/shown/'+frame.displayPath.split('/').pop();
    const pictures=await feed();
    await request(pictures[0]);
    assert.deepEqual(await list(),[]);
    const body={asset:pictures[0].split('/').pop(),revision:frame.revision};
    assert.equal((await request(shown,'POST',body,'https://example.invalid',false)).status,403);
    assert.equal((await request(shown,'POST',{...body,asset:'ocean'})).status,404);
    assert.equal((await request(shown,'POST',{...body,revision:0})).status,404);
    assert.equal((await request(shown,'POST',body,url,false)).status,200);
    assert.equal((await request(shown,'POST',body,url,false)).status,200);
    assert.deepEqual(await feed(),pictures.slice().reverse());
    assert.deepEqual((await(await request('/api'+frame.displayPath)).json()).images,pictures);
    const rows=await list();
    assert.equal(rows.length,1);assert.deepEqual(Object.keys(rows[0]).sort(),['seq','shownAt']);
    const item=history+'/'+rows[0].seq;
    for(const route of [history,item])assert.equal((await request(route,'GET',null,url,false)).status,401);
    assert.equal((await request(item)).status,200);
    assert.equal((await request(item.replace('alpha',other.id))).status,404);
    await stop();
    const file=join(dir,'profiles.sqlite'),backup=join(dir,'backup.sqlite');
    await copyFile(file,backup);
    await start();
    assert.deepEqual(await list(),rows);
    const renamed=await(await request(api,'PUT',{...frame,name:'Example'})).json();
    assert.deepEqual(await list(),rows);
    const changed=await(await request(api,'PUT',{...renamed,albums:['demo-coast']})).json();
    assert.deepEqual(await list(),[]);assert.equal((await request(item)).status,404);
    assert.equal((await request(shown,'POST',{asset:'ocean',revision:changed.revision})).status,200);
    await request(api+'/rotate','POST',{revision:changed.revision});
    assert.deepEqual(await list(),[]);
    assert.equal((await request(shown,'POST',body)).status,404);
    await stop();await copyFile(backup,file);await start();
    assert.deepEqual(await list(),rows);
    assert.equal((await request(item)).status,200);
    await request(api,'PUT',{...frame,enabled:false});
    assert.equal((await request(item)).status,404);
  }finally{
    if(server?.listening)await stop();
    await rm(dir,{recursive:true,force:true});
  }
});

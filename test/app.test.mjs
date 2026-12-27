import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {once} from 'node:events';
import {createApp} from '../src/server.mjs';

async function start(dataDir){
  const app=createApp({dataDir}); app.listen(0,'127.0.0.1'); await once(app,'listening');
  const url='http://127.0.0.1:'+app.address().port;
  return {url,close:()=>new Promise((resolve,reject)=>app.close(e=>e?reject(e):resolve()))};
}
test('entry points, profile isolation, validation, empty fallback and restart persistence',async()=>{
  const dir=await mkdtemp(join(tmpdir(),'family-frames-test-'));
  let server=await start(dir);
  const get=(path)=>fetch(server.url+path);
  const put=(id,body,headers={})=>fetch(server.url+'/api/frame/'+id,{method:'PUT',headers:{'Content-Type':'application/json',...headers},body:JSON.stringify(body)});
  try{
    assert.equal((await get('/health')).status,200);
    assert.match(await (await get('/')).text(),/Family Frames/);
    assert.match(await (await get('/frame/alpha')).text(),/display.js/);
    const beta=await (await get('/api/frame/beta')).json();
    const alpha=await (await get('/api/frame/alpha')).json();
    assert.equal(alpha.images.length,2);assert.notDeepEqual(alpha.images,beta.images);
    assert.equal((await get(alpha.images[0])).headers.get('content-type'),'image/svg+xml');
    assert.deepEqual((await (await get('/api/frame/empty')).json()).images,[]);
    assert.equal((await get('/frame/not-found')).status,404);
    assert.equal((await put('alpha',{fit:'cover',interval:17})).status,200);
    assert.equal((await put('alpha',{fit:'bad',interval:17})).status,400);
    assert.equal((await put('alpha',{fit:'contain',interval:0})).status,400);
    assert.equal((await put('alpha',{fit:'contain',interval:5},{Origin:'https://unrelated.invalid'})).status,403);
    assert.deepEqual(await (await get('/api/frame/beta')).json(),beta);
    await server.close();server=await start(dir);
    const saved=await (await get('/api/frame/alpha')).json();
    assert.equal(saved.fit,'cover');assert.equal(saved.interval,17);
    assert.deepEqual(await (await get('/api/frame/beta')).json(),beta);
  }finally{await server.close(); await rm(dir,{recursive:true,force:true});}
});

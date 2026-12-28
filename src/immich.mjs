import {randomBytes,createCipheriv,createDecipheriv} from 'node:crypto';
import {readFileSync,writeFileSync} from 'node:fs';
import {resolve} from 'node:path';

export const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
export function validateBase(value){
  let u;try{u=new URL(value);}catch{throw Error('Enter a valid Immich server URL');}
  if(!['http:','https:'].includes(u.protocol)||u.username||u.password||u.search||u.hash||!['/','/api','/api/'].includes(u.pathname))
    throw Error('Use the final server origin, without credentials, path, query or fragment');
  return u.origin;
}
function keyFile(dir){
  const path=resolve(dir,'provider.key');
  try{return readFileSync(path);}catch(e){
    if(e.code!=='ENOENT')throw e;
    const key=randomBytes(32);
    try{writeFileSync(path,key,{flag:'wx',mode:0o600});return key;}catch(err){if(err.code==='EEXIST')return readFileSync(path);throw err;}
  }
}
export function encryptSecret(dir,secret){
  const iv=randomBytes(12),cipher=createCipheriv('aes-256-gcm',keyFile(dir),iv);
  const data=Buffer.concat([cipher.update(secret,'utf8'),cipher.final()]);
  return Buffer.concat([iv,cipher.getAuthTag(),data]).toString('base64');
}
export function decryptSecret(dir,encoded){
  const b=Buffer.from(encoded,'base64'),d=createDecipheriv('aes-256-gcm',keyFile(dir),b.subarray(0,12));
  d.setAuthTag(b.subarray(12,28));return Buffer.concat([d.update(b.subarray(28)),d.final()]).toString('utf8');
}
export function immichClient(base,key){
  const origin=validateBase(base);
  async function request(path,body,media=false,timeout=10000){
    let res;try{
      res=await fetch(origin+'/api'+path,{method:body?'POST':'GET',headers:{'x-api-key':key,Accept:media==='video'?'video/mp4,video/webm':media?'image/*':'application/json',...(body?{'Content-Type':'application/json'}:{})},body:body?JSON.stringify(body):undefined,redirect:'error',signal:AbortSignal.timeout(timeout)});
    }catch{throw Error('Immich could not be reached at the final URL (redirects are not followed)');}
    if(!res.ok)throw Error('Immich returned HTTP '+res.status+'; check the URL, version and read-only key permissions');
    if(media){
      const type=(res.headers.get('content-type')||'').split(';')[0].toLowerCase();
      const types=media==='video'?['video/mp4','video/webm']:['image/jpeg','image/png','image/webp','image/gif'];
      if(!types.includes(type))throw Error('Unsupported image response');
      const max=12*1024*1024;
      if(Number(res.headers.get('content-length'))>max)throw Error('Image exceeds the preview size limit');
      const chunks=[];let size=0;
      for await(const chunk of res.body){size+=chunk.length;if(size>max)throw Error('Image exceeds the preview size limit');chunks.push(chunk);}
      return {type,bytes:Buffer.concat(chunks)};
    }
    try{return await res.json();}catch{throw Error('Immich returned an unexpected response');}
  }
  async function version(){
    const v=await request('/server/version');
    if(!Number.isInteger(v?.major)||!Number.isInteger(v?.minor)||!Number.isInteger(v?.patch)||
       !((v.major===3&&v.minor>=2)||v.major===4))throw Error('Supported Immich API versions: 3.2+ and 4.x; no upgrade is performed');
    return [v.major,v.minor,v.patch].join('.');
  }
  async function catalog(){
    const [owned,shared]=await Promise.all([request('/albums?isOwned=true'),request('/albums?isShared=true')]);
    if(!Array.isArray(owned)||!Array.isArray(shared))throw Error('Unexpected album catalog');
    const albums=[...new Map([...owned,...shared].filter(a=>uuid.test(a.id)&&typeof a.albumName==='string').map(a=>[a.id,{id:a.id,name:a.albumName}])).values()];
    const people=[];
    for(let page=1;page<=100;page++){
      const p=await request('/people?withHidden=false&size=500&page='+page);
      if(!Array.isArray(p?.people))throw Error('Unexpected people catalog');
      people.push(...p.people.filter(x=>uuid.test(x.id)&&typeof x.name==='string'&&x.name&&!x.isHidden).map(x=>({id:x.id,name:x.name})));
      if(p.people.length<500)return {albums,people:[...new Map(people.map(x=>[x.id,x])).values()]};
    }
    throw Error('People catalog exceeds safe pagination limit');
  }
  async function select(albums,people,allPeople,exactId,details,rich=false,type='IMAGE'){
    const or=[];
    if(albums.length)or.push({albumIds:{any:albums}});
    if(people.length)or.push({personIds:{[allPeople?'all':'any']:people}});
    if(!or.length)return [];
    const filter={type:{eq:type},visibility:{eq:'timeline'},or};
    if(exactId){
      if(!uuid.test(exactId))return [];
      filter.id={eq:exactId};
    }
    const result=await request('/search/random',{size:exactId?1:type==='VIDEO'?10:60,filter,...(rich?{withPeople:true,withExif:true}:{})},false,type==='VIDEO'?1600:10000);
    if(!Array.isArray(result))throw Error('Unexpected search result');
    const assets=result.filter(a=>uuid.test(a?.id)&&(!exactId||a.id===exactId)&&!a.isTrashed&&a.type===type&&a.visibility==='timeline');
    if(details)for(const asset of assets)details.set(asset.id,asset);
    return [...new Set(assets.map(a=>a.id))];
  }
  return {origin,version,catalog,select,video:id=>{if(!uuid.test(id))throw Error('Invalid asset ID');return request('/assets/'+id+'/video/playback',null,'video');},details:id=>{if(!uuid.test(id))throw Error('Invalid asset ID');return request('/assets/'+id);},thumbnail:id=>{if(!uuid.test(id))throw Error('Invalid asset ID');return request('/assets/'+id+'/thumbnail?size=preview',null,true);}};
}

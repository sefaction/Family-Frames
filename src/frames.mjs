import {DatabaseSync} from 'node:sqlite';
import {randomBytes,randomUUID} from 'node:crypto';
import {mkdirSync} from 'node:fs';
import {resolve} from 'node:path';

export const demoCatalog={albums:[{id:'demo-landscapes',name:'Landscapes'},{id:'demo-coast',name:'Coast'}],people:[{id:'demo-person-a',name:'Sample person A'},{id:'demo-person-b',name:'Sample person B'}]};
const demoAssets=[
  {id:'dawn',albums:['demo-landscapes'],people:['demo-person-a']},
  {id:'forest',albums:['demo-landscapes'],people:['demo-person-a','demo-person-b']},
  {id:'ocean',albums:['demo-coast'],people:['demo-person-b']},
  {id:'sunset',albums:['demo-coast'],people:['demo-person-b']}];
export const newToken=()=>randomBytes(24).toString('hex');
export function demoSelection(frame){
  return demoAssets.filter(a=>frame.albums.some(id=>a.albums.includes(id))||(frame.people.length&&(frame.allPeople?frame.people.every(id=>a.people.includes(id)):frame.people.some(id=>a.people.includes(id))))).map(a=>a.id);
}
export function openStore(dataDir){
  mkdirSync(dataDir,{recursive:true});
  const db=new DatabaseSync(resolve(dataDir,'profiles.sqlite'));
  db.exec(`PRAGMA busy_timeout=5000;
  CREATE TABLE IF NOT EXISTS frames(id TEXT PRIMARY KEY,token TEXT NOT NULL UNIQUE,name TEXT NOT NULL,fit TEXT NOT NULL CHECK(fit IN ('cover','contain')),interval INTEGER NOT NULL CHECK(interval BETWEEN 2 AND 300),enabled INTEGER NOT NULL CHECK(enabled IN(0,1)),source TEXT NOT NULL CHECK(source IN('demo','immich')),albums TEXT NOT NULL,people TEXT NOT NULL,all_people INTEGER NOT NULL CHECK(all_people IN(0,1)),revision INTEGER NOT NULL);
  CREATE TABLE IF NOT EXISTS provider(id INTEGER PRIMARY KEY CHECK(id=1),origin TEXT NOT NULL,key_cipher TEXT NOT NULL,version TEXT NOT NULL,revision TEXT NOT NULL);
  CREATE TABLE IF NOT EXISTS frame_schema(key TEXT PRIMARY KEY,value TEXT NOT NULL);`);
  if(!db.prepare("SELECT value FROM frame_schema WHERE key='initialized'").get()){
    db.exec('BEGIN IMMEDIATE');
    try{
      const legacy=db.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name='profiles'").get();
      const old=legacy?db.prepare('SELECT id,fit,interval FROM profiles').all():[];
      const insert=db.prepare('INSERT OR IGNORE INTO frames VALUES(?,?,?,?,?,1,?,?,?,0,1)');
      for(const [id,name,fit,interval,album] of [['alpha','Demo alpha','contain',8,'demo-landscapes'],['beta','Demo beta','cover',12,'demo-coast'],['empty','Empty demo','contain',8,null]]){
        const p=old.find(x=>x.id===id); insert.run(id,newToken(),name,p?.fit??fit,p?.interval??interval,'demo',JSON.stringify(album?[album]:[]),'[]');
      }
      db.prepare("INSERT INTO frame_schema VALUES('initialized','1')").run();db.exec('COMMIT');
    }catch(e){db.exec('ROLLBACK');throw e;}
  }
  const decode=r=>r?{id:r.id,token:r.token,name:r.name,fit:r.fit,interval:r.interval,enabled:Boolean(r.enabled),source:r.source,albums:JSON.parse(r.albums),people:JSON.parse(r.people),allPeople:Boolean(r.all_people),revision:r.revision}:null;
  const list=()=>db.prepare('SELECT * FROM frames ORDER BY name,id').all().map(decode);
  const byId=id=>decode(db.prepare('SELECT * FROM frames WHERE id=?').get(id));
  const byToken=token=>decode(db.prepare('SELECT * FROM frames WHERE token=? AND enabled=1').get(token));
  const params=f=>[f.name,f.fit,f.interval,Number(f.enabled),f.source,JSON.stringify(f.albums),JSON.stringify(f.people),Number(f.allPeople)];
  return {list,byId,byToken,close:()=>db.close(),
    create(f){const id=randomUUID();db.prepare('INSERT INTO frames VALUES(?,?,?,?,?,?,?,?,?,?,1)').run(id,newToken(),...params(f));return byId(id);},
    update(id,f,revision){const r=db.prepare('UPDATE frames SET name=?,fit=?,interval=?,enabled=?,source=?,albums=?,people=?,all_people=?,revision=revision+1 WHERE id=? AND revision=?').run(...params(f),id,revision);return r.changes?byId(id):null;},
    rotate(id,revision){const r=db.prepare('UPDATE frames SET token=?,revision=revision+1 WHERE id=? AND revision=?').run(newToken(),id,revision);return r.changes?byId(id):null;},
    provider:()=>db.prepare('SELECT * FROM provider WHERE id=1').get()??null,
    setProvider(origin,key,version){db.exec('BEGIN IMMEDIATE');try{
      db.prepare('INSERT INTO provider VALUES(1,?,?,?,?) ON CONFLICT(id) DO UPDATE SET origin=excluded.origin,key_cipher=excluded.key_cipher,version=excluded.version,revision=excluded.revision').run(origin,key,version,randomUUID());
      db.prepare("UPDATE frames SET albums='[]',people='[]',revision=revision+1 WHERE source='immich'").run();
      db.exec('COMMIT');
    }catch(e){db.exec('ROLLBACK');throw e;}}
  };
}

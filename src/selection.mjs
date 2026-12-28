import {eventDefaults,validEvents} from './events.mjs';
import {scheduleDefaults,validSchedule,temporaryStore} from './fleet.mjs';
import {styleDefaults,validStyle,focusStore} from './style.mjs';
import {storyDefaults,validCalendar,storyStore} from './stories.mjs';
// Only rank previously authorized candidates. Never add to the provider result.
export const mixDefaults={clips:false,...eventDefaults,...scheduleDefaults,...styleDefaults,...storyDefaults,balance:false,spaceBursts:false,newEvery:0};
export function preferences(input={},previous={}){
  if(!input||Array.isArray(input)||typeof input!=='object')throw Error('Invalid frame preferences');
  const opts={...mixDefaults,...previous,...input};
  if(typeof opts.clips!=='boolean'||!validEvents(opts)||!validSchedule(opts)||!validStyle(opts)||!validCalendar(opts)||Object.keys(input).some(k=>!Object.hasOwn(mixDefaults,k))||
     typeof opts.balance!=='boolean'||typeof opts.spaceBursts!=='boolean'||
     ![0,3,5,10].includes(opts.newEvery))throw Error('Invalid frame rotation');
  return opts;
}

export function visiblePeople(asset){
  if(!Array.isArray(asset?.people))return [];
  return [...new Set(asset.people.filter(p=>p&&!p.isHidden&&p.id).map(p=>p.id))];
}
function scene(asset){
  const date=asset?.localDateTime||asset?.exifInfo?.dateTimeOriginal;
  return {time:typeof date==='string'&&date.includes('T')?Date.parse(date):NaN,
    camera:asset?.exifInfo?.model,stack:asset?.stack?.id||asset?.stackId};
}
export function sameBurst(a,b){
  const x=scene(a),y=scene(b);
  if(x.stack&&y.stack)return x.stack===y.stack;
  if(x.camera&&y.camera&&x.camera!==y.camera)return false;
  return Math.abs(x.time-y.time)<=8000;
}
export function mix(ids,details,recent,opts,fresh=new Set(),turn=0){
  if(ids.length<2||(!opts.balance&&!opts.spaceBursts&&!opts.newEvery))return ids;
  const prior=recent.filter(id=>details.has(id));
  const counts=new Map(),keys=new Map();
  for(const id of ids){
    const asset=details.get(id);
    const year=typeof asset?.localDateTime==='string'?asset.localDateTime.match(/^(\d{4})-/)?.[1]:null;
    const people=visiblePeople(asset);
    keys.set(id,[year?'y'+year:'unknown',...people.map(p=>'p'+p)]);
  }
  function record(id){
    for(const k of keys.get(id)||[])counts.set(k,(counts.get(k)||0)+1);
  }
  prior.slice(0,12).forEach(record);
  const pool=ids.slice(),out=[];
  const unseen=new Set(ids.filter(id=>!recent.includes(id)));
  let last=prior[0];
  while(pool.length){
    const preferNew=opts.newEvery&&((turn+out.length)%opts.newEvery===0);
    function score(id){
      const [year,...people]=keys.get(id);
      const balance=(counts.get(year)||0)+(people.length?Math.min(...people.map(k=>counts.get(k)||0)):0);
      // An oldest-first turn guarantees progress even with very skewed groups.
      const fair=(turn+out.length)%4===3;
      return (id===last?10000:0)+(unseen.has(id)?0:1000)+
        (preferNew&&unseen.has(id)&&fresh.has(id)?-400:0)+
        (!fair&&opts.spaceBursts&&last&&sameBurst(details.get(last),details.get(id))?200:0)+
        (!fair&&opts.balance?balance:0);
    }
    const best=pool.reduce((a,b)=>score(b)<score(a)?b:a);
    pool.splice(pool.indexOf(best),1);
    out.push(best);record(best);last=best;
  }
  return out;
}

export function selectionStore(db){
  db.exec(`
    CREATE TABLE IF NOT EXISTS frame_preferences(
      frame_id TEXT PRIMARY KEY REFERENCES frames(id) ON DELETE CASCADE, settings TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS suppressed(
      seq INTEGER PRIMARY KEY AUTOINCREMENT, frame_id TEXT REFERENCES frames(id) ON DELETE CASCADE,
      asset TEXT NOT NULL, UNIQUE(frame_id,asset));
    CREATE TABLE IF NOT EXISTS turns(frame_id TEXT PRIMARY KEY REFERENCES frames(id) ON DELETE CASCADE, n INTEGER);
    CREATE TRIGGER IF NOT EXISTS track_turn AFTER INSERT ON playback BEGIN
      INSERT INTO turns VALUES(NEW.frame_id,1) ON CONFLICT(frame_id) DO UPDATE SET n=n+1;
    END;
    CREATE TABLE IF NOT EXISTS discovery(
      frame_id TEXT PRIMARY KEY REFERENCES frames(id) ON DELETE CASCADE, snapshot TEXT NOT NULL);
    CREATE TRIGGER IF NOT EXISTS selection_delete AFTER DELETE ON frames BEGIN
      DELETE FROM frame_display_options WHERE frame_id=OLD.id;
    END;
    CREATE TRIGGER IF NOT EXISTS selection_reset AFTER UPDATE ON frames
    WHEN OLD.source!=NEW.source OR OLD.albums!=NEW.albums OR OLD.people!=NEW.people OR OLD.all_people!=NEW.all_people
    BEGIN DELETE FROM discovery WHERE frame_id=OLD.id; END;
    CREATE TRIGGER IF NOT EXISTS selection_provider AFTER UPDATE ON provider BEGIN
      DELETE FROM suppressed WHERE frame_id IN (SELECT id FROM frames WHERE source='immich');
      DELETE FROM discovery WHERE frame_id IN (SELECT id FROM frames WHERE source='immich');
    END;
    CREATE TRIGGER IF NOT EXISTS selection_source AFTER UPDATE OF source ON frames WHEN OLD.source!=NEW.source
    BEGIN DELETE FROM suppressed WHERE frame_id=OLD.id; END;
  `);
  const hidden=id=>db.prepare('SELECT seq,asset FROM suppressed WHERE frame_id=? ORDER BY seq DESC').all(id);
  return {
    hidden,temporary:temporaryStore(db),...focusStore(db),stories:storyStore(db),
    turn:id=>db.prepare('SELECT n FROM turns WHERE frame_id=?').get(id)?.n||0,
    load(id){return preferences(JSON.parse(db.prepare('SELECT settings FROM frame_preferences WHERE frame_id=?').get(id)?.settings||'{}'));},
    save(id,opts){db.prepare('INSERT OR REPLACE INTO frame_preferences VALUES(?,?)').run(id,JSON.stringify(opts));},
    change(id,revision,seq,hide){
      db.exec('BEGIN IMMEDIATE');
      try{
        const table=hide?'playback':'suppressed';
        const row=db.prepare('SELECT asset FROM '+table+' WHERE frame_id=? AND seq=?').get(id,seq);
        if(!row||!db.prepare('UPDATE frames SET revision=revision+1 WHERE id=? AND revision=?').run(id,revision).changes){
          db.exec('ROLLBACK');return null;
        }
        const result=hide?db.prepare('INSERT INTO suppressed(frame_id,asset) VALUES(?,?)').run(id,row.asset):null;
        db.prepare('DELETE FROM '+table+' WHERE frame_id=? AND seq=?').run(id,seq);
        db.exec('COMMIT');return {seq:result?.lastInsertRowid};
      }catch(err){db.exec('ROLLBACK');throw err;}
    },
    consumed(id,asset){
      const last=db.prepare('SELECT snapshot FROM discovery WHERE frame_id=?').get(id);
      if(!last)return;
      const seen=new Map(JSON.parse(last.snapshot));
      if(!seen.get(asset))return;
      seen.set(asset,0);
      db.prepare('UPDATE discovery SET snapshot=? WHERE frame_id=?').run(JSON.stringify([...seen]),id);
    },
    observe(id,ids,now=Date.now()){
      const last=db.prepare('SELECT snapshot FROM discovery WHERE frame_id=?').get(id);
      const seen=new Map(last?JSON.parse(last.snapshot):[]);
      const fresh=new Set();
      for(const asset of ids){
        // Baseline is ordinary. Later arrivals include newly tagged old photos.
        const since=seen.get(asset)??(last?now:0);
        seen.delete(asset);seen.set(asset,since);
        if(since&&since>now-86400000)fresh.add(asset);
      }
      const snapshot=JSON.stringify([...seen].slice(-4096));
      if(snapshot!==last?.snapshot)db.prepare('INSERT OR REPLACE INTO discovery VALUES(?,?)').run(id,snapshot);
      return fresh;
    }
  };
}

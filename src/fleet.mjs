import {randomUUID} from 'node:crypto';

export const scheduleDefaults={quiet:false,weeknight:'21:00',weekday:'07:00',weekendNight:'22:00',weekendDay:'08:00'};
export function validSchedule(p){
  return typeof p.quiet==='boolean'&&['weeknight','weekday','weekendNight','weekendDay'].every(k=>
    typeof p[k]==='string'&&/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(p[k]));
}
// The day on which a period begins owns its end, including overnight windows.
export function asleep(p,now=new Date()){
  if(!p.quiet)return false;
  const parts=new Intl.DateTimeFormat('en-US',{timeZone:p.zone,weekday:'short',hourCycle:'h23',hour:'2-digit',minute:'2-digit'}).formatToParts(now);
  const get=t=>parts.find(x=>x.type===t).value;
  const index=['Sun','Mon','Tue','Wed','Thu','Fri','Sat'].indexOf(get('weekday'));
  const clock=get('hour')+':'+get('minute');
  function period(i){return i===6||i===0?[p.weekendNight,p.weekendDay]:[p.weeknight,p.weekday];}
  const [begin,end]=period(index),[last,wake]=period((index+6)%7);
  return (begin<end?clock>=begin&&clock<end:begin>end&&clock>=begin)||(last>wake&&clock<wake);
}

export function temporaryStore(db){
  db.exec(`CREATE TABLE IF NOT EXISTS temporary(
    frame_id TEXT REFERENCES frames(id) ON DELETE CASCADE, kind TEXT, value TEXT, until_ms INTEGER,
    PRIMARY KEY(frame_id,kind));
    CREATE TRIGGER IF NOT EXISTS temporary_clear AFTER UPDATE ON frames
      BEGIN DELETE FROM temporary WHERE frame_id=OLD.id;END;`);
  const clear=(id,kind)=>db.prepare('DELETE FROM temporary WHERE frame_id=? AND kind=?').run(id,kind);
  function get(id,kind){
    const row=db.prepare('SELECT value,until_ms AS expires FROM temporary WHERE frame_id=? AND kind=?').get(id,kind);
    if(row&&row.expires<=Date.now()){clear(id,kind);return null;}
    return row||null;
  }
  return {get,clear,
    set(id,kind,value,minutes){
      if(![1,5,15,30,60,120].includes(minutes))throw Error('Invalid frame duration');
      db.prepare('INSERT OR REPLACE INTO temporary VALUES(?,?,?,?)').run(id,kind,value,Date.now()+minutes*60000);
    },
    sleeping(frame){return asleep(frame.preferences)&&!get(frame.id,'wake');}
  };
}

// Random page IDs expire with a page. Device identity is never persisted.
export function monitor(){
  const entries=new Map();
  const active=15000;
  function state(frame,now){
    let item=entries.get(frame.id);
    if(!item||item.revision!==frame.revision){
      item={revision:frame.revision,clients:new Map(),last:0,command:null};entries.set(frame.id,item);
    }
    for(const [key,player] of item.clients)if(now-player.at>active||now<player.at)item.clients.delete(key);
    if(item.command?.status==='pending'&&(item.command.expires<=now||item.clients.size!==1||
       !item.clients.has(item.command.target)))item.command.status='failed';
    return item;
  }
  return {
    forget:id=>entries.delete(id),
    cancel(frame){
      const item=state(frame,Date.now());
      if(item.command?.status==='pending')item.command.status='failed';
    },
    beat(frame,b,now=Date.now()){
      if(typeof b.client!=='string'||!/^[a-z0-9]{8,40}$/.test(b.client))return null;
      const item=state(frame,now),prior=item.clients.get(b.client);
      if(!prior&&item.clients.size>=4||prior&&now-prior.at<1000)return null;
      const asset=typeof b.asset==='string'&&/^[a-z0-9-]{1,40}$/.test(b.asset)?b.asset:null;
      item.clients.set(b.client,{at:now,asset,paused:b.paused===true,sleeping:b.sleeping===true});
      item.last=now;
      const cmd=item.command;
      if(!cmd||cmd.target!==b.client||cmd.status!=='pending')return {};
      if(item.clients.size!==1||b.sleeping){cmd.status='failed';return {};}
      if(b.ack===cmd.id){cmd.status=b.failed?'failed':'received';return {};}
      return {command:{action:cmd.action,id:cmd.id,ttl:cmd.expires-now}};
    },
    send(frame,action,now=Date.now()){
      const item=state(frame,now);
      if(!['pause','resume','next','previous'].includes(action)||item.clients.size!==1||
         item.command?.status==='pending'||[...item.clients.values()][0].sleeping)return false;
      item.command={action,id:randomUUID(),target:[...item.clients.keys()][0],status:'pending',expires:now+12000};
      return true;
    },
    status(frame,now=Date.now()){
      const item=state(frame,now),n=item.clients.size;
      const current=n===1?[...item.clients.values()][0]:null;
      const status=!n?(item.last?'Offline':'Waiting for player'):n>1?'Multiple players':current.sleeping?'Sleeping':current.paused?'Paused':'Online';
      const cmd=item.command;
      return {status,lastSeen:item.last||null,clients:n,asset:current?.asset,
        command:cmd&&cmd.expires+30000>now?{status:cmd.status,action:cmd.action}:null};
    }
  };
}

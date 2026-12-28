// Calendar decisions use capture-local days and the owner's chosen frame zone.
export function localDay(zone,now=new Date()){
  const parts=new Intl.DateTimeFormat('en-US',{timeZone:zone,year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(now);
  const value=k=>parts.find(x=>x.type===k).value;
  return [value('year'),value('month'),value('day')].join('-');
}
export function day(s){
  if(typeof s!=='string'||!/^\d{4}-\d{2}-\d{2}(?:$|T)/.test(s))return '';
  const date=s.slice(0,10),ms=Date.parse(date);
  return Number.isFinite(ms)&&new Date(ms).toISOString().slice(0,10)===date?date:'';
}
export function anniversary(date,today){
  if(!date||date>=today||date.slice(0,4)===today.slice(0,4))return false;
  return date.slice(5)===today.slice(5)||(date.endsWith('02-29')&&today.endsWith('02-28')&&!day(today.slice(0,4)+'-02-29'));
}
export function months(birth,capture){
  if(!day(birth)||birth.length!==10||!day(capture)||birth>capture)return null;
  const [y,m,d]=capture.split('-').map(Number),[a,b,c]=birth.split('-').map(Number);
  const value=(y-a)*12+m-b-Number(d<Math.min(c,new Date(Date.UTC(y,m,0)).getUTCDate()));
  return value>=0&&value<131*12?value:null;
}
export const storyDefaults={zone:'UTC',memories:false,minPeople:0,birthday:'',dismissed:''};
export function validCalendar(p){
  if(typeof p.zone!=='string'||p.zone.length>80||typeof p.memories!=='boolean'||!Number.isInteger(p.minPeople)||
    p.minPeople<0||p.minPeople>12||typeof p.birthday!=='string'||p.birthday.length>80||
    !(p.dismissed===''||day(p.dismissed)&&p.dismissed.length===10))return false;
  try{localDay(p.zone);return true;}catch{return false;}
}
const capture=a=>day(a?.localDateTime||a?.exifInfo?.dateTimeOriginal);
export function visible(asset){
  if(!Array.isArray(asset?.people))return [];
  return [...new Map(asset.people.filter(p=>p&&!p.isHidden&&typeof p.id==='string'&&p.id).map(p=>[p.id,p])).values()];
}
export const allowed=(a,p)=>!p.minPeople||visible(a).length>=p.minPeople;
export function plan(ids,details,request,today,prior=[]){
  const {mode,person,second,from,to}=request;
  const matches=ids.map(id=>({id,date:capture(details.get(id)),people:visible(details.get(id))}))
    .filter(r=>r.date&&r.date<=today).sort((a,b)=>a.date.localeCompare(b.date));
  const subject=(r,id)=>r.people.find(p=>p.id===id);
  const single=matches.filter(r=>subject(r,person));
  switch(mode){
    case 'day':return matches.filter(r=>anniversary(r.date,today)).map(r=>r.id);
    case 'birthday':return single.filter(r=>anniversary(day(subject(r,person).birthDate),today)).map(r=>r.id);
    case 'growing':{
      const years=new Map();
      for(const r of single)if(!years.has(r.date.slice(0,4)))years.set(r.date.slice(0,4),r.id);
      const rows=[...years.values()];
      if(rows.length<2)return [];
      return rows.length<=12?rows:Array.from({length:12},(_,i)=>rows[Math.round(i*(rows.length-1)/11)]);
    }
    case 'then':{
      const rows=single.slice().sort((a,b)=>Number(prior.includes(a.id))-Number(prior.includes(b.id)));
      for(const a of rows){
        const b=rows.filter(r=>months(a.date,r.date)>=12)
          .sort((a,b)=>Number(prior.includes(a.id))-Number(prior.includes(b.id))||b.date.localeCompare(a.date))[0];
        if(b)return [a.id,b.id];
      }
      return [];
    }
    case 'same':{
      if(!person||!second||person===second||![from,to].every(Number.isInteger)||from<0||to<from||to>1560)return [];
      const candidates=id=>matches.map(r=>({id:r.id,n:months(subject(r,id)?.birthDate,r.date)}))
        .filter(x=>x.n!==null&&x.n>=from&&x.n<=to);
      const pairs=[];
      for(const a of candidates(person))for(const b of candidates(second))
        if(a.id!==b.id)pairs.push({ids:[a.id,b.id],gap:Math.abs(a.n-b.n)});
      return pairs.sort((a,b)=>a.gap-b.gap)[0]?.ids||[];
    }
    default:return [];
  }
}

export function celebrate(ids,details,opts,turn,today){
  if(!ids.length||(!opts.memories&&!opts.birthday))return ids;
  let special=[];
  if(opts.birthday&&opts.dismissed!==today&&turn%2===0)
    special=plan(ids,details,{mode:'birthday',person:opts.birthday},today);
  if(!special.length&&opts.memories&&turn%5===0)
    special=plan(ids,details,{mode:'day'},today);
  const pick=ids.find(id=>special.includes(id));
  return pick?[pick,...ids.filter(id=>id!==pick)]:ids;
}

// Only an administrator can start a finite story. Reports advance it once.
// A failed or disconnected player cannot reserve a playlist indefinitely.
export function storyStore(db){
  db.exec('CREATE TABLE IF NOT EXISTS stories(frame_id TEXT PRIMARY KEY REFERENCES frames(id) ON DELETE CASCADE, revision INTEGER, expires INTEGER, items TEXT)');
  db.exec('CREATE TRIGGER IF NOT EXISTS reset_story AFTER UPDATE ON frames BEGIN DELETE FROM stories WHERE frame_id=OLD.id; END');
  const clear=id=>db.prepare('DELETE FROM stories WHERE frame_id=?').run(id);
  const get=frame=>{
    const row=db.prepare('SELECT * FROM stories WHERE frame_id=? AND revision=?').get(frame.id,frame.revision);
    if(row&&row.expires<=Date.now()){clear(frame.id);return [];}
    return row?JSON.parse(row.items):[];
  };
  return {
    clear,get,
    start(frame,ids){
      const expires=Date.now()+Math.max(120000,(ids.length+2)*frame.interval*2000);
      db.prepare('INSERT OR REPLACE INTO stories VALUES(?,?,?,?)').run(frame.id,frame.revision,expires,JSON.stringify(ids));
    },
    advance(frame,asset){
      const ids=get(frame);
      if(ids[0]!==asset)return;
      if(ids.length===1)clear(frame.id);
      else db.prepare('UPDATE stories SET items=? WHERE frame_id=?').run(JSON.stringify(ids.slice(1)),frame.id);
    }
  };
}

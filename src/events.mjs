import {day,visible,anniversary} from './stories.mjs';

export const eventDefaults={
  weather:false,lat:null,lon:null,unit:'fahrenheit',reminders:[],daysAhead:7,
  theme:'none',start:'',end:'',annual:false,collection:false,first:'',last:''
};
const date=s=>typeof s==='string'&&s.length===10&&day(s)===s;
function coord(n,max){return typeof n==='number'&&Number.isInteger(n*10)&&Math.abs(n)<=max;}
export function validEvents(p){
  if(![p.weather,p.collection,p.annual].every(v=>typeof v==='boolean')||
     !['celsius','fahrenheit'].includes(p.unit)||!['none','winter','autumn','spring'].includes(p.theme)||
     ![1,3,7,14,30].includes(p.daysAhead)||!Array.isArray(p.reminders)||p.reminders.length>20||
     !p.reminders.every(id=>typeof id==='string'&&id.length<=80))return false;
  if(p.weather&&(!coord(p.lat,90)||!coord(p.lon,180)))return false;
  if(!p.weather&&(p.lat!==null||p.lon!==null))return false;
  for(const value of [p.start,p.end,p.first,p.last])if(value!==''&&!date(value))return false;
  if(p.collection&&(!date(p.first)||!date(p.last)||p.first>p.last))return false;
  if(p.collection||p.theme!=='none'){
    if(!date(p.start)||!date(p.end)||p.start>p.end)return false;
    if(p.annual&&Date.parse(p.end)-Date.parse(p.start)>364*86400000)return false;
  }
  return true;
}
export function during(p,today){
  if(!p.start||!p.end)return false;
  if(!p.annual)return p.start<=today&&today<=p.end;
  const y=Number(today.slice(0,4));
  const annual=(d,year)=>day(year+d.slice(4))||year+'-02-28';
  for(const year of [y-1,y]){
    const begin=annual(p.start,year);
    const end=annual(p.end,year+Number(p.end.slice(0,4)!==p.start.slice(0,4)));
    if(begin<=today&&today<=end)return true;
  }
  return false;
}
export const themes={
  winter:{font:'serif',ink:'white',clockCorner:'tl',infoCorner:'br'},
  autumn:{font:'serif',ink:'cream',clockCorner:'bl',infoCorner:'tr'},
  spring:{font:'system',ink:'auto',clockCorner:'tr',infoCorner:'bl'}
};
export function collection(ids,details,p){
  if(!date(p.first)||!date(p.last))return [];
  return ids.map(id=>[id,day(details.get(id)?.localDateTime||details.get(id)?.exifInfo?.dateTimeOriginal)])
    .filter(([,d])=>d&&p.first<=d&&d<=p.last).sort(([a,x],[b,y])=>{
      const stamp=id=>String(details.get(id)?.localDateTime||details.get(id)?.exifInfo?.dateTimeOriginal).slice(0,19);
      return x.localeCompare(y)||stamp(a).localeCompare(stamp(b))||a.localeCompare(b);
    }).map(([id])=>id);
}
export function reminder(ids,details,p,today){
  if(!p.reminders.length)return '';
  const people=new Map();
  for(const id of ids)for(const person of visible(details.get(id))){
    if(p.reminders.includes(person.id)&&day(person.birthDate)&&typeof person.name==='string'&&person.name.trim())
      people.set(person.id,{name:person.name.trim().slice(0,48),birth:day(person.birthDate)});
  }
  for(let n=0;n<=p.daysAhead;n++){
    const target=new Date(Date.parse(today)+n*86400000).toISOString().slice(0,10);
    for(const {name,birth} of people.values())if(anniversary(birth,target))
      return name+' · Birthday '+(n===0?'today':n===1?'tomorrow':'in '+n+' days');
  }
  return '';
}

// No network activity until enabled. Coarse coordinates only, fixed endpoint,
// no redirects, no API credentials and a bounded server-only cache.
export function weatherClient(request=fetch){
  const cache=new Map();
  return async function weather(p,now=Date.now()){
    if(!p.weather||!validEvents(p))return '';
    const key=[p.lat,p.lon,p.unit].join('/');
    const old=cache.get(key);
    if(old&&old.expires>now)return old.value;
    const entry={expires:now+120000,value:''};
    if(cache.size>=100)cache.delete(cache.keys().next().value);
    cache.set(key,entry);
    try{
      const query=new URLSearchParams({latitude:p.lat,longitude:p.lon,current:'temperature_2m,weather_code',temperature_unit:p.unit,timeformat:'unixtime'});
      const res=await request('https://api.open-meteo.com/v1/forecast?'+query,{redirect:'error',signal:AbortSignal.timeout(2200)});
      if(!res.ok)return '';
      const {current}=await res.json();
      if(!Number.isFinite(current?.temperature_2m)||!Number.isFinite(current.time)||Math.abs(current.time*1000-now)>3600000)return '';
      const code=current.weather_code;
      const label=code===0?'Clear':code>=1&&code<=3?'Cloudy':code>=45&&code<=48?'Fog':code>=51&&code<=67?'Rain':
        code>=71&&code<=77?'Snow':code>=80&&code<=82?'Showers':code>=85&&code<=86?'Snow':code>=95?'Storm':'';
      entry.expires=Math.min(now+900000,current.time*1000+3600000);
      entry.value=Math.round(current.temperature_2m)+'°'+(p.unit==='celsius'?'C':'F')+(label?' · '+label:'')+' · Open-Meteo';
    }catch{/* Hide unavailable weather without affecting photos. */}
    return entry.value;
  };
}

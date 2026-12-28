import {test} from 'node:test';
import assert from 'node:assert/strict';
import {collection,during,reminder,weatherClient} from '../src/events.mjs';
import {preferences} from '../src/selection.mjs';

test('seasonal windows cross local years, end on time and stay within the original selection',()=>{
  const p=preferences({theme:'winter',start:'2025-12-24',end:'2026-01-03',annual:true,
    collection:true,first:'2010-05-02',last:'2012-05-02'});
  assert.ok(during(p,'2026-12-28'));
  assert.ok(during(p,'2027-01-03'));
  assert.equal(during(p,'2027-01-04'),false);
  assert.equal(during({...p,annual:false},'2027-01-02'),false);
  const details=new Map([['a',{localDateTime:'2012-05-02'}],['b',{localDateTime:'2011-03-12'}],['secret',{localDateTime:'2010-11-09'}]]);
  assert.deepEqual(collection(['a','b','unknown'],details,p),['b','a']);
  details.set('c',{localDateTime:'2011-03-12T11:00:00'});
  details.set('d',{localDateTime:'2011-03-12T11:00:00'});
  for(const list of [['c','b','d','a'],['d','a','c','b']])assert.deepEqual(collection(list,details,p),['b','c','d','a']);
  assert.throws(()=>preferences({collection:true}));
});

test('reminders require explicit matching people, omit hidden people and raw dates',()=>{
  const info=new Map([['a',{people:[{id:'p',name:'Sample',birthDate:'2010-01-01'}]}]]);
  const p=preferences({reminders:['p']});
  assert.equal(reminder(['a'],info,preferences(),'2026-12-31'),'');
  assert.equal(reminder([],info,p,'2026-12-31'),'');
  assert.equal(reminder(['a'],info,p,'2026-12-31'),'Sample · Birthday tomorrow');
  const person=info.get('a').people[0];person.birthDate='2012-02-29';
  assert.equal(reminder(['a'],info,p,'2027-02-28'),'Sample · Birthday today');
  person.isHidden=true;
  assert.equal(reminder(['a'],info,p,'2027-02-28'),'');
});

test('weather is off by default, coarse only, bounded and fails silently',async()=>{
  const calls=[],now=Date.now();
  const get=weatherClient(async(url,opts)=>{
    calls.push({url,opts});
    if(calls.length===3)throw Error('offline');
    return {ok:true,json:async()=>({current:{temperature_2m:20.3,weather_code:0,time:now/1000}})};
  });
  assert.equal(await get(preferences(),now),'');assert.equal(calls.length,0);
  assert.throws(()=>preferences({weather:true,lat:24.001,lon:0}));
  const p=preferences({weather:true,lat:0,lon:0,unit:'celsius'});
  assert.match(await get(p,now),/20°C/);
  assert.match(await get(p,now+60000),/Clear/);
  assert.equal(calls.length,1);assert.equal(calls[0].opts.redirect,'error');
  assert.equal(await get(p,now+4000000),'');
  assert.equal(await get(p,now+5000000),'');
});

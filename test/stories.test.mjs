import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {openStore} from '../src/frames.mjs';
import {localDay,allowed,anniversary,plan,celebrate,months,day} from '../src/stories.mjs';
import {preferences} from '../src/selection.mjs';

const a={id:'a',birthDate:'2016-02-29'},b={id:'b',birthDate:'2019-02-28'};
const details=new Map([['one',{localDateTime:'2017-02-28T23:45:00-06:00',people:[a]}],
  ['two',{localDateTime:'2020-02-28',people:[b]}],
  ['three',{localDateTime:'2023-11-10',people:[a,b]}],['four',{people:[a]}]]);
const ids=[...details.keys()];
const today='2026-02-28';
test('local calendar handles leap dates, invalid fields and sparse subject histories',()=>{
  assert.equal(localDay('America/Chicago',new Date('2026-01-01T03:00:00Z')),'2025-12-31');
  assert.equal(anniversary(a.birthDate,today),true);
  assert.equal(anniversary(a.birthDate,'2028-02-28'),false);
  assert.equal(day('2025-02-29'),'');
  assert.equal(months(a.birthDate,'2017-02-28'),12);
  assert.equal(months(null,today),null);
  assert.throws(()=>preferences({zone:'Invalid'}));
  const run=(mode,opts)=>plan(ids,details,{mode,person:'a',...opts},today);
  assert.deepEqual(run('growing'),['one','three']);
  assert.deepEqual(run('then'),['one','three']);
  assert.deepEqual(run('growing',{person:'missing'}),[]);
  assert.deepEqual(run('same',{second:'b',from:11,to:13}),['one','two']);
  assert.deepEqual(run('same',{second:'b',from:13,to:15}),[]);
  assert.deepEqual(run('day'),['one','two']);
  assert.deepEqual(run('birthday'),['one','three']);
  const original=['four','one','two'];
  assert.equal(celebrate(original,details,{memories:true},5,today)[0],'one');
  assert.equal(celebrate(original,details,{memories:true},6,today)[0],'four');
  assert.equal(celebrate(original,details,{birthday:'a'},2,today)[0],'one');
  assert.equal(celebrate(original,details,{birthday:'a'},2,'2026-03-01')[0],'four');
  assert.equal(celebrate(original,details,{birthday:'a',dismissed:today},2,today)[0],'four');
  assert.equal(allowed({people:[a,a,{...b,isHidden:true}]},{minPeople:2}),false);
  assert.equal(allowed(details.get('three'),{minPeople:2}),true);
  assert.equal(allowed({},{minPeople:1}),false);
});

test('finite stories advance only in order, survive restart and clear on revocation',async()=>{
  const dir=await mkdtemp(join(tmpdir(),'stories-'));
  let db=openStore(dir);
  try{
    const frame=db.byId('alpha');
    frame.preferences.birthday='demo-person-a';
    const next=db.update('alpha',frame,frame.revision);
    db.selection.stories.start(next,ids.slice(0,2));
    db.selection.stories.advance(next,'two');
    db.close();db=openStore(dir);
    const stories=db.selection.stories;
    assert.equal(db.byId('alpha').preferences.birthday,'demo-person-a');
    assert.deepEqual(stories.get(next),['one','two']);
    assert.deepEqual(stories.get(db.byId('beta')),[]);
    stories.advance(next,'one');stories.advance(next,'one');
    assert.deepEqual(stories.get(next),['two']);
    stories.advance(next,'two');assert.deepEqual(stories.get(next),[]);
    stories.start(next,ids);
    db.rotate('alpha',next.revision);assert.deepEqual(stories.get(next),[]);
    const current=db.byId('alpha');
    current.source='immich';current.preferences.minPeople=3;
    db.update('alpha',current,current.revision);
    db.setProvider('https://example.invalid','synthetic','4.0.1');
    const after=db.byId('alpha').preferences;
    assert.equal(after.minPeople,3);
    assert.equal(after.birthday,'');
  }finally{db.close();await rm(dir,{recursive:true,force:true});}
});

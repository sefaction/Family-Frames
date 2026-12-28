import {test} from 'node:test';
import assert from 'node:assert/strict';
import {monitor,asleep,scheduleDefaults} from '../src/fleet.mjs';
import {preferences} from '../src/selection.mjs';
import {openStore} from '../src/frames.mjs';
import {mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';

test('heartbeat reports expire, handle skew and conflicts, acknowledge only the target once',()=>{
  const f={id:'frame',revision:1},m=monitor(),p={client:'testpage1',asset:'dawn',paused:true};
  assert.equal(m.send(f,'next',1),false);
  assert.deepEqual(m.beat(f,p,1000),{});
  assert.equal(m.beat(f,p,1200),null);
  assert.equal(m.status(f,1300).status,'Paused');
  assert.equal(m.send(f,'invalid',1400),false);
  assert.ok(m.send(f,'next',1500));
  const {command}=m.beat(f,p,3000);
  assert.equal(m.beat(f,p,5000).command.id,command.id);
  assert.equal(m.send(f,'previous',5500),false);
  assert.deepEqual(m.beat(f,{...p,ack:command.id},7000),{});
  assert.equal(m.status(f,7200).command.status,'received');
  assert.ok(m.send(f,'resume',7500));
  m.beat(f,{...p,client:'testpage2'},8000);
  assert.equal(m.status(f,8000).status,'Multiple players');
  assert.equal(m.status(f,8000).command.status,'failed');
  assert.equal(m.status(f,8000).asset,undefined);
  assert.equal(m.status(f,25000).status,'Offline');
  m.beat(f,p,27000);m.send(f,'previous',28000);
  assert.equal(m.status(f,40500).command.status,'failed');
  assert.equal(m.status(f,25000).status,'Offline');
  assert.equal(m.status({...f,revision:2},41000).lastSeen,null);
});

test('quiet periods use the start day and local wall time across daylight changes',()=>{
  const opts={...scheduleDefaults,quiet:true,zone:'America/Chicago'};
  const sleep=date=>asleep(opts,new Date(date));
  assert.equal(sleep('2026-03-08T07:59:00Z'),true);
  assert.equal(sleep('2026-03-08T08:00:00Z'),true);
  assert.equal(sleep('2026-03-08T13:00:00Z'),false);
  assert.equal(sleep('2026-11-01T06:30:00Z'),true);
  assert.equal(sleep('2026-11-01T07:30:00Z'),true);
  assert.equal(sleep('2026-11-07T13:15:00Z'),false);
  assert.equal(sleep('2026-11-09T13:15:00Z'),true);
  assert.throws(()=>preferences({weekday:'25:30'}));
});

test('pins and wake overrides survive restart, expire and clear on a revision change',async t=>{
  const dir=await mkdtemp(join(tmpdir(),'controls-'));
  let db=openStore(dir);
  try{
    const now=Date.now();
    t.mock.method(Date,'now',()=>now);
    db.selection.temporary.set('alpha','pin','dawn',5);
    db.selection.temporary.set('alpha','wake','awake',15);
    db.close();db=openStore(dir);
    const ops=db.selection.temporary;
    assert.equal(ops.get('alpha','pin').value,'dawn');
    assert.equal(ops.get('beta','pin'),null);
    Date.now.mock.mockImplementation(()=>now+301000);
    assert.equal(ops.get('alpha','pin'),null);
    assert.ok(ops.get('alpha','wake'));
    db.rotate('alpha',db.byId('alpha').revision);
    assert.equal(ops.get('alpha','wake'),null);
  }finally{db.close();await rm(dir,{recursive:true,force:true});}
});

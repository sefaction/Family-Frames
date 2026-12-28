import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import {framing,styleDefaults,validStyle} from '../src/style.mjs';

test('layout shares only coarse target and orientation, handles manual overrides',()=>{
  const frame={id:'alpha',preferences:{smartFit:true,portraits:true}};
  const face={imageWidth:800,imageHeight:400,boundingBoxX1:0,boundingBoxX2:80,boundingBoxY1:30,boundingBoxY2:90};
  const asset={exifInfo:{orientation:1},width:800,height:400,people:[{id:'private',name:'Private',faces:[face]}]};
  const details=new Map([['a',asset],['b',{...asset,exifInfo:{orientation:6}}],['c',{}],['d',{people:[{isHidden:true,faces:[face]}]}]]);
  const store={points:()=>new Map([['c',[10,45]]])};
  const data=framing(store,frame,{details},[...details.keys()]);
  assert.deepEqual(data.layout,{a:{portrait:false,focus:[5,15]},b:{portrait:true},c:{focus:[10,45]},d:{}});
  asset.people[0].faces=[null];
  assert.equal(framing(store,frame,{details},['a']).layout.a.focus,undefined);
  assert.equal(validStyle({...styleDefaults,infoCorner:'bl'}),false);
});

test('contrast samples loaded pixels, falls back safely, motion and pairing respect capability',()=>{
  let pixels=new Uint8Array(24);
  const ctx={drawImage(){},getImageData(){return {data:pixels};}};
  const window={navigator:{hardwareConcurrency:4},matchMedia:()=>({matches:false})};
  const document={createElement:()=>({getContext:()=>ctx}),documentElement:{style:{objectFit:''}}};
  runInNewContext(readFileSync(new URL('../src/photo-style.js',import.meta.url),'utf8'),{window,document});
  const ui=window.PhotoStyle,node={style:{}},opts={...styleDefaults,motion:true,portraits:true};
  const color=()=>{ui.overlay(node,'tr',opts,{});return node.style.color;};
  assert.equal(color(),'white');
  pixels.fill(255);assert.equal(color(),'black');
  pixels.fill(0,12);assert.equal(color(),'white');
  ctx.drawImage=()=>{throw Error('sample failed');};assert.equal(color(),'white');
  ui.position(node,opts,'cover',null,20);assert.match(node.style.animation,/slow-pan/);
  const feed={style:opts,images:['a','b'],layout:{a:{portrait:true},b:{portrait:true}}};
  const box={clientWidth:800,clientHeight:480};
  assert.equal(ui.pair(feed,'a',box),'b');
  window.matchMedia=()=>({matches:true});
  assert.equal(ui.pair(feed,'a',box),'');
  ui.position(node,opts,'cover',null,20);assert.equal(node.style.animation,'none');
});

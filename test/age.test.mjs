import {test} from 'node:test';
import assert from 'node:assert/strict';
import {ageAtCapture} from '../src/age.mjs';
import {photoInfo} from '../src/server.mjs';

test('completed calendar months and years use the capture-local day',()=>{
  for(const [dob,photo,expected] of [
    ['2021-01-18','2024-05-18T00:10:00+12:00','3 years, 4 months'],
    ['2021-01-18','2024-05-17T23:58:00-10:00','3 years, 3 months'],
    ['2020-02-29','2021-02-28','1 year'],
    ['2020-02-29','2024-02-28','3 years, 11 months'],
    ['2021-01-31','2021-02-28','1 month'],
    ['2022-01-12','2022-01-12','Under 1 month'],
    ['2022-01-12','2023-02-12','1 year, 1 month'],
    ['2022-01-12','2022-01-11',null],
    ['2022-02-29','2024-02-29',null],
    ['2020-01-01','2024-04-31',null],
    ['2020-01-01','2024-04-01T25:00',null],
    ['2020-01-01','2024-04-01T10:00+99:99',null],
    [null,'2024-03-20',null],['2024-03-20',undefined,null]
  ])assert.equal(ageAtCapture(dob,photo),expected);
});

test('names and ages are independently allowed, matched and omitted',()=>{
  const people=[{name:'A',birthDate:'2020-01-01'},{name:'B'},{name:'C',birthDate:'2022-07-01'},
    {name:'D',birthDate:'2022-01-01',isHidden:true},{name:' ',birthDate:'2010-03-04'}];
  const asset={localDateTime:'2023-01-01',people};
  assert.deepEqual(photoInfo(asset,{}),{});
  assert.deepEqual(photoInfo(asset,{age:true}),{ages:['3 years','6 months']});
  assert.deepEqual(photoInfo(asset,{people:true}),{people:['A','B','C']});
  assert.deepEqual(photoInfo(asset,{people:true,age:true}),{people:['A','B','C'],ages:['3 years',null,'6 months']});
  assert.deepEqual(photoInfo({fileCreatedAt:'2024-04-01',people},{age:true}),{});
  assert.deepEqual(photoInfo({...asset,people:[people[0],people[0]]},{age:true}),{});
});

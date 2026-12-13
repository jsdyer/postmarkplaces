import {readFileSync} from 'node:fs';
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {datedName,events} from '../web/name-compare.mjs';

const {offices}=JSON.parse(readFileSync('web/data/edition.json'));
const {places}=JSON.parse(readFileSync('web/data/bc-places.json'));
const pair=['station-innes','station-prairie'].map(id=>offices.find(o=>o.id===id));
test('geographic references are tied to office histories',()=>{
  for(const [key,place] of Object.entries(places)){
    assert(offices.some(o=>o.id===key));
    assert(Number.isSafeInteger(place.record));
  }
  assert.deepEqual(pair.map(o=>datedName(o,'1911-05-15')),['Langley Prairie','Before first record']);
  assert.deepEqual(pair.map(o=>datedName(o,'1911-05-16')),['Murrayville','Langley Prairie']);
});
test('rescission of the map name did not change the stamp on that date',()=>{
  const o=offices.find(o=>o.id==='osprey-lake');
  assert(events([o],places).includes('1950-03-02'));
  assert.equal(datedName(o,'1950-03-02'),'Mazama');
  assert.equal(datedName(o,'1950-04-03'),'Osprey Lake');
});

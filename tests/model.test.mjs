import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {historyLines,matches} from '../web/model.mjs';
const {offices}=JSON.parse(readFileSync(new URL('../web/data/edition.json',import.meta.url)));
const lookup=(name,date)=>matches(offices,name,date,'All areas');
test('Langley Prairie transfers from one office to another on the rename day',()=>{
  const old=lookup('Langley Prairie','1911-05-15')[0].office;
  const next=lookup('Langley Prairie','1911-05-16');
  assert.equal(old.names.at(-1).name,'Murrayville'); assert.equal(next.length,1);
  assert.notEqual(next[0].office.id,old.id);
});
test('Closures and uncertain openings keep their boundaries',()=>{
  assert.equal(lookup('Otter','1917-10-31').length,0);
  assert.equal(lookup('Langley','1871-05-01')[0].state.uncertain,true);
  assert.equal(lookup('Dartmouth','1870-06-01')[0].state.uncertain,true);
  assert.equal(lookup('Dartmouth','1869-12-31').length,0);
  assert.equal(historyLines(lookup('Dartmouth','1894-06-01')[0].office).length,4);
});
test('Pelly and Cow Bay rename days and partial Atlantic dates',()=>{
  assert.equal(lookup('Pelly','1937-09-20').length,1);
  assert.equal(lookup('Pelly','1937-09-21').length,0);
  assert.equal(lookup('Fort Selkirk','1937-09-21')[0].state.uncertain,false);
  assert.equal(lookup('Fort Selkirk','1952-12-31').length,0);
  assert.equal(lookup('Cow Bay','1874-06-30')[0].state.uncertain,true);
  assert.equal(lookup('Cow Bay','1874-07-01')[0].state.uncertain,false);
  assert.equal(lookup('Port Morien','1894-07-01')[0].state.name,'Port Morien');
  assert.equal(lookup("O'Neill's",'1887-01-15')[0].state.uncertain,true);
  assert.equal(lookup('oneills','1932-11-01')[0].state.uncertain,true);
  assert.equal(lookup('oneills','1933-01-01').length,0);
});

test('Manitoba year boundaries keep both names searchable without inventing a day',()=>{
  const find=(name,date)=>matches(offices,name,date,'Manitoba').find(r=>r.office.id==='mb-bede');
  assert.equal(find('Shilson','1907-12-31').state.name,'Shilson');
  assert.equal(find('Ruth','1925-01-01').state.name,'Ruth or Bede');
  assert.equal(find('Bede','1925-12-31').state.uncertain,true);
  assert.equal(find('Ruth','1926-01-01'),undefined);
  assert.equal(find('Bede','1954-12-31').state.uncertain,true);
  assert.equal(find('Bede','1955-01-01'),undefined);
  assert.equal(lookup('benard','1920-06-01')[0].state.name,'Bénard');
});
test('Osprey Lake uses the postal move rather than the earlier map decision',()=>{
  assert.equal(lookup('Mazama','1950-04-02').length,1);
  assert.equal(lookup('Mazama','1950-04-03').length,0);
  assert.equal(lookup('Osprey Lake','1950-04-03')[0].state.uncertain,false);
  assert.equal(lookup('Donald Station','1981-04-15').length,0);
});

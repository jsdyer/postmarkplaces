import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {historyLines,matches,dateSpan,formatSpan,narrowingDay,transferAt,officeHandover} from '../web/model.mjs';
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

test('a partial stamp crosses the Langley Prairie hand-off',()=>{
  const rows = lookup('Langley Prairie','May 1911');
  assert.deepEqual(rows.map(r => r.office.id),['station-innes','station-prairie']);
  assert.deepEqual(rows.map(r => formatSpan(r.state.periods[0])),['May 1–15, 1911','May 16–31, 1911']);
  const day = narrowingDay(rows,dateSpan('1911-05'));
  assert.equal(day,'1911-05-16');
  assert.equal(transferAt(rows,day),'Langley Prairie');
  assert.equal(lookup('Langley Prairie','1911').length,2);
  assert.equal(lookup('Langley Prairie','May 17, 1911')[0].office.id,'station-prairie');
  assert.equal(lookup('Langley Prairie','1911-05-17').length,1);
  assert.equal(narrowingDay(lookup('Langley Prairie','1911-06'),dateSpan('1911-06')),undefined);
});

test('explain an exact transfer and offer the next day only inside both ranges',()=>{
  const rows = lookup('Langley Prairie','May 1911');
  const day = narrowingDay(rows,dateSpan('1911-05'));
  assert.deepEqual(officeHandover(rows,day), {
    day:'1911-05-16', name:'Langley Prairie', renamed:'Murrayville',
    earlier:'station-innes', later:'station-prairie', example:'1911-05-17'
  });
  assert.equal(officeHandover(rows.slice(0,1),day),undefined);
  assert.equal(officeHandover([...rows,rows[0]],day),undefined);
  const uncertain = structuredClone(rows);
  uncertain[0].state.uncertain = true;
  assert.equal(officeHandover(uncertain,day),undefined);
  const elsewhere = structuredClone(rows);
  elsewhere[1].office.region = 'Other area';
  assert.equal(officeHandover(elsewhere,day),undefined);
  const lastDay = structuredClone(rows);
  lastDay[1].state.periods[0].last = day;
  assert.equal(officeHandover(lastDay,day).example,null);
});

test('a year-only change cannot be resolved with a day check',()=>{
  const rows = lookup('Bede','1925').filter(r=>r.office.id==='mb-bede');
  assert.equal(rows[0].state.uncertain,true);
  assert.equal(narrowingDay(rows,dateSpan('1925')),undefined);
  assert.equal(lookup('Cow Bay','1874')[0].state.uncertain,true);
  assert.equal(lookup('Otter','1917-10')[0].state.periods[0].last,'1917-10-30');
  assert.equal(lookup('oneills','1932-12')[0].state.uncertain,true);
});

test('valid calendar dates, leap days and closed boundaries',()=>{
  assert.deepEqual(dateSpan('FEB 1904'),{first:'1904-02-01',last:'1904-02-29'});
  assert.deepEqual(dateSpan('1900-02'),{first:'1900-02-01',last:'1900-02-28'});
  for (const invalid of ['1900-02-29','1911-13','1911-00','1911-09-31','Fake 1911','191']) {
    assert.equal(dateSpan(invalid),null);
    assert.equal(lookup('',invalid).length,0);
  }
  assert.equal(lookup('Osprey Lake','1950-03').length,0);
  assert.equal(lookup('Mazama','1950-05').length,0);
});

import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { attachReviews, dateMatches, displayedPeriods, makeIndex, mapData, fold, evidence, search, preparePeople, political, year } from '../web/archive/model.mjs';
import { mapSeries } from '../web/archive/map.mjs';

const read = file=>JSON.parse(readFileSync(new URL('../web/archive/data/'+file+'.json',import.meta.url)));
const meta=read('manifest'), parts=(key,n)=>Array.from({length:n},(_,i)=>read(key+'-'+i));
const index=makeIndex(parts('offices',meta.officeFiles).flat());
test('IDs disambiguate titles, related alias matches do not replace current names',()=>{
  const state={mode:'offices',province:'BC',q:'Langley Prairie'};
  const ids=rows=>rows.map(r=>r.office.id);
  assert.deepEqual(ids(search(index,{...state,category:'title'})),[4224,20374]);
  assert.deepEqual(ids(search(index,state)),[4224,20374,28023,6734]);
  assert.equal(search(index,{...state,q:'20374'})[0].office.id,20374);
  assert.equal(fold('Île d’Orléans'),fold("Ile d'Orleans"));
  assert.equal(search(index,{mode:'offices',category:'closed'}).length,16467);
  assert.equal(search(index,{mode:'offices',category:'multiple'}).length,2868);
});
test('gaps between terms, partial dates, possible matches and reversed periods',()=>{
  const office={periods:[['1801','1840-04'],['1852-07','']]};
  for(const [y,expected] of [[1800,''],[1840,'dated'],[1841,''],[1852,'dated'],[1900,'possible']])
    assert.equal(evidence(office,y),expected);
  assert.equal(evidence({periods:[['Prior to 1841','1856']]},1825),'');
  assert.equal(evidence({periods:[['1840','[check source]']]},1911),'');
  assert.equal(year('Acting'),0);
  assert.equal(search(index,{mode:'time',year:1755})[0].office.id,28012);
  assert.equal(search(index,{mode:'time',year:1911}).length,8715);
  assert.equal(search(index,{mode:'time',year:1911,uncertain:true}).length,15081);
});
test('all map combinations agree with source openings and regional totals',()=>{
  const all=mapData(index,'','');
  assert.equal(all.rows.length,meta.counts.openingYears);
  assert.equal(all.decades['1910'],4619);
  assert.equal(all.decades['1900'],4573);
  for(const province of ['',...Object.keys(meta.provinces)]) {
    const area=mapData(index,province,'');
    for(const decade of ['',...Object.keys(all.decades)]) {
      const m=mapData(index,province,decade);
      const s=mapSeries({...m,province,decade});
      assert.equal(s.total,m.rows.length);
      assert.equal(s.bars.reduce((n,b)=>n+b.count,0),area.rows.length);
      assert.equal(s.areas.reduce((n,a)=>n+a.count,0),decade?all.decades[decade]:all.rows.length);
    }
  }
});
test('personnel queries count entries and restrict the cause to the exact text',()=>{
  const data=preparePeople(parts('people',meta.peopleFiles));
  const find=s=>search(index,{mode:'people',...s},data);
  assert.equal(find({q:'Mulligan'}).length,28);
  assert.equal(find({q:'Mulligan',province:'BC'}).length,8);
  assert.equal(find({cause:political}).length,1146);
  assert.equal(find({cause:political,year:1911,when:'vacancy'}).length,74);
  assert.equal(find({cause:'political'}).length,0);
  assert.equal(find({year:9172,when:'vacancy'}).length,0);
});
test('route search keeps the note with its own office',()=>{
  const notes=read('notes-0');
  const result = search(index,{mode:'routes',note:'route',q:'Halifax and Railway Station'},[],notes);
  assert.ok(result.some(r=>r.office.id===26709 && notes[r.line-1][2]===r.text));
});

test('review dates stay out of periods, time machine and openings map', () => {
  const current=makeIndex(parts('offices',meta.officeFiles).flat());
  const flags=read('flagged');
  const origin=current.offices.get(20501);
  const saved=JSON.stringify(origin.periods);
  assert.throws(()=>attachReviews(current,flags.slice(1),74));
  assert.throws(()=>attachReviews(current,[[20501,24631,0,'1965-09-13','1965-05-31']],1));
  assert.equal(origin.reviews,undefined);
  attachReviews(current,flags,meta.counts.reversedPeriods);
  const results=search(current,{mode:'offices',category:'flagged'});
  assert.equal(results.length,63);
  assert.equal(results.reduce((n,r)=>n+r.office.reviews.length,0),74);
  assert.equal(search(current,{mode:'offices',category:'flagged',province:'QC',q:'Aylmer East'})[0].office.id,20501);
  assert.equal(search(current,{mode:'offices',category:'closed'}).length,16467);
  assert.equal(mapData(current,'','').rows.length,29668);
  assert.equal(JSON.stringify(origin.periods),saved);
  assert.deepEqual(displayedPeriods(origin),[['1894-03-01','']]);
  for (const {office} of results) {
    for(const {opening,closing} of office.reviews)
      for(const y of [year(opening),year(closing)])
        assert.equal(evidence(office,y),evidence(index.offices.get(office.id),y));
  }
  for(const id of [8743,14372]){
    const office=current.offices.get(id);
    assert.equal(office.reviews,undefined);
    assert.ok(displayedPeriods(office).some(([a,b])=>a==='[check source]'&&a===b));
  }
});

test('same-office, same-day matches preserve ties, screening and partial dates', () => {
  const current=makeIndex(parts('offices',meta.officeFiles).flat());
  attachReviews(current,read('flagged'),74);
  const groups=parts('people',meta.peopleFiles);
  const all=search(current,{mode:'offices',category:'flagged'}).flatMap(({office})=>
    dateMatches(office,groups[office.id%meta.peopleFiles]));
  const full=all.filter(r=>r.vacancies && r.appointments);
  assert.equal(full.length,72);
  assert.equal(full.filter(r=>r.vacancies.length).length,21);
  assert.equal(full.filter(r=>r.appointments.length).length,59);
  assert.equal(full.filter(r=>r.appointments.length && r.vacancies.length).length,16);
  assert.deepEqual(all.filter(r=>r.vacancies===null).map(r=>r.closing).sort(),['1837','1931']);
  const pair=full.find(r=>r.row===24632);
  assert.deepEqual(pair.vacancies.map(p=>p[0]),[136421]);
  assert.deepEqual(pair.appointments.map(p=>p[0]),[136416]);
  assert.deepEqual(full.find(r=>r.row===27343).appointments,[]);
  const mock={id:7,reviews:[{opening:'1955-02-01',closing:'1943'}]};
  const [match]=dateMatches(mock,[[1,7,'','1955-02-01','1943'],[2,8,'','1955-02-01'],[3,7,'','1955-02-01'],[4,7,'','1955-02']]);
  assert.deepEqual(match.appointments.map(p=>p[0]),[1,3]);
  assert.equal(match.vacancies,null);
});

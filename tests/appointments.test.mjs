import {test} from 'node:test';
import assert from 'node:assert/strict';
import {findEntries} from '../web/appointments.mjs';

test('Repeated surnames and missing dates keep their source card',()=>{
  const data={offices:[{office_id:'02'},{office_id:'2'}],appointments:[
    {postmaster:'D. Côté',appointed:'1899',office_id:'2'},
    {postmaster:'D. Côté',appointed:'',office_id:'02'},
    {postmaster:'D. Côté',appointed:'1910-05-19',office_id:'02'}]};
  assert.deepEqual(findEntries(data,'cote','','').map(g=>g.entries.length),[2,1]);
  assert.equal(findEntries(data,'Côté','1910','')[0].card.office_id,'02');
  assert.equal(findEntries(data,'','1899','02').length,0);
});

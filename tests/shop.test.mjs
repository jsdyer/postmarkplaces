import test from 'node:test';
import assert from 'node:assert/strict';
import {restore, turnLink, byProvince, dayLabel, matchesOn} from '../web/shop-model.mjs';

const cards = [
  {id:2440,options:[2440,28640,27836]},
  {id:10744,options:[1042,7561,10744]}
];

test('turn links keep eligible guesses, a bare puzzle or the public peak', () => {
  const link=turnLink(cards[1],1042,true);
  assert.equal(link,'?counter=10744&pick=1042&day=peak#shopfronts');
  assert.deepEqual(restore(cards,new URL(link,'https://coolcode.ca/postmarkplaces/').search),{index:1,pick:1042});
  assert.deepEqual(restore(cards,'?counter=2440&pick=1042'),{index:0,pick:null});
  assert.deepEqual(restore(cards,'?counter=__proto__&pick=2440'),{index:0,pick:null});
  assert.equal(turnLink(cards[0],321),'?counter=2440#shopfronts');
  assert.equal(turnLink(cards[0],2440),'?counter=2440&pick=2440#shopfronts');
});

test('dates are civil calendar days, with no near matches or time zone drift', () => {
  const hits = [[2440,'Québec','QC'],[523,'Victoria','BC'],[10339,'Saskatoon','SK']];
  const days={'1966-02-14':hits};
  assert.equal(dayLabel('1966-02-14'),'February 14, 1966');
  assert.deepEqual(matchesOn(days,'1966-02-14'),hits);
  for (const key of ['1966','1966-02','1966-02-15','toString']) assert.deepEqual(matchesOn(days,key),[]);
});

test('province buttons partition one day and keep individual office IDs', () => {
  const rows=[[3,'B','BC'],[4,'B','PE'],[6,'A','PE']];
  assert.deepEqual(byProvince(rows),[['PE',rows.slice(1)],['BC',rows.slice(0,1)]]);
  assert.deepEqual(byProvince([]),[]);
});

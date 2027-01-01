import test from 'node:test';
import assert from 'node:assert/strict';
import {lookup} from '../web/saskatoon/model.mjs';
test('the Saskatoon name crosses the river on the effective date', () => {
  const before = lookup('1901-12-31', 'Saskatoon'), after = lookup('1902-01-01', 'Saskatoon');
  assert.deepEqual([before.match, before.east.id, before.west.id], ['east', 11370, 20331]);
  assert.deepEqual([after.match, after.east.id, after.west.id], ['west', 20064, 11250]);
  assert.equal(lookup('1902-01-01', 'West Saskatoon').match, null);
  assert.equal(lookup('1902-01-01', 'Nutana').match, 'east');
  assert.equal(lookup('1901-12-31', 'Nutana').match, null);
});
test('office openings, invalid days and the end of the Nutana name', () => {
  assert.equal(lookup('1884-10-01', 'Saskatoon').match, 'east');
  assert.equal(lookup('1900-07-31', 'West Saskatoon').west, null);
  assert.equal(lookup('1900-08-01', 'West Saskatoon').match, 'west');
  assert.equal(lookup('1919-06-30', 'Nutana').match, 'east');
  for (const day of ['1884-09-30', '1900-02-29', '1919-07-01', '1901', '']) {
    assert.equal(lookup(day, 'Saskatoon'), null);
  }
});

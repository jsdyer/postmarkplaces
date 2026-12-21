import test from 'node:test';
import assert from 'node:assert/strict';
import { readMark } from '../web/reopenings.mjs';

test('A postmark can be inside a period, outside both, in the gap or on a boundary', () => {
  const dates = ['1881-03-01', '1964-01-28', '1965-02-15', '1970-07-10'];
  for (const [mark, result] of [
    ['', /Enter/], ['1964', /Enter/], ['1881-02-28', /outside/], [dates[0], /first opening/],
    ['1964-01-20', /first period/], [dates[1], /closing date/], ['1964-01-30', /gap/],
    ['1964-02-29', /gap/], ['1965-02-14', /gap/], [dates[2], /reopening date/],
    ['1965-02-16', /second period/], [dates[3], /closing date/], ['1970-07-11', /outside/],
  ]) assert.match(readMark(mark, dates), result);
});

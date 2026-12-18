import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { mapSeries } from '../web/archive/map.mjs';
import { makeIndex, mapData } from '../web/archive/model.mjs';

test('Map labels agree with the current archive groups, including Newfoundland and the northern index', () => {
  const { provinces } = JSON.parse(readFileSync(new URL('../web/archive/data/manifest.json', import.meta.url)));
  const { areas, total, region } = mapSeries({ counts: { NT: 5, NL: 3, QC: 1 }, decades: {} });
  assert.deepEqual(Object.fromEntries(areas.map(r => [r.code, r.name])), provinces);
  assert.equal(total, 9);
  assert.equal(region, 'All regions');
  assert.equal(areas.find(r => r.code === 'YT').count, 0);
});

test('Map counts use the chosen decade and the province timeline retains adjoining decades', () => {
  const { areas, total, region, peak, bars } = mapSeries({
    counts: { SK: 4, MB: 1 }, decades: { 1890: 17, 1910: 4 }, province: 'SK', decade: '1910'
  });
  assert.equal(total, 4);
  assert.equal(region, 'Saskatchewan');
  assert.equal(areas.find(r => r.code === 'MB').count, 1);
  assert.equal(peak, 17);
  assert.deepEqual(bars, [{ key: '1890', count: 17 }, { key: '1900', count: 0 }, { key: '1910', count: 4 }]);
});

test('No matches in a selected area remains zero even if other provinces have openings', () => {
  const { total, bars, peak } = mapSeries({ counts: { NS: 1 }, province: 'PE', decades: {}, decade: '1750' });
  assert.equal(total, 0);
  assert.equal(peak, 0);
  assert.deepEqual(bars, [{ key: '1750', count: 0 }]);
});

test('Counts use fixed colour intervals regardless of the values in other areas', () => {
  const counts = { BC: 0, AB: 1, SK: 9, MB: 10, ON: 99, QC: 100, NB: 999, NS: 1000, PE: 2999, NL: 3000 };
  const { areas } = mapSeries({ counts, decades: {} });
  const shades = Object.fromEntries(areas.map(r => [r.code, r.shade]));
  assert.deepEqual(Object.keys(counts).map(key => shades[key]), [0, 1, 1, 2, 2, 3, 3, 4, 4, 5]);
});

test('Each opening on the chart has a matching event in the results, including reopenings', () => {
  const index = makeIndex([
    [1, 'Banner', 'AB', [], '', [['1891', '1892'], ['1896', ''], ['1921', '']], [], [], 0],
    [2, 'Banner', 'MB', [], '', [['1896', ''], ['', '1904']], [], [], 0]
  ]);
  for (const province of ['', 'AB', 'MB']) {
    for (const decade of ['', '1890', '1900', '1910', '1920']) {
      const data = mapData(index, province, decade);
      const view = mapSeries({ ...data, province, decade });
      assert.equal(view.total, data.rows.length);
      assert.equal(view.bars[0].count, { AB: 2, MB: 1, '': 3 }[province]);
      assert.equal(view.bars[1].count, 0);
    }
  }
});

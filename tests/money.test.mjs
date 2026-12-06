import {test} from "node:test";
import assert from "node:assert/strict";
import {receipt} from "../web/postal-directory-1874/money.mjs";
const bands = [[100,2],[1000,5],[2000,10],[4000,20],[6000,30],[8000,40],[10000,50]];
test("domestic commissions use inclusive boundaries and charge per order", () => {
  for (const [i,[cap, fee]] of bands.entries()) {
    assert.equal(receipt(String(cap/100), bands).commission, fee);
    assert.equal(receipt(String((cap+1)/100), bands).commission, bands[i+1]?.[1] ?? 52);
  }
  assert.equal(receipt("101", bands).total, 10152);
  assert.deepEqual(receipt("220,01", bands).alternative, [2000,1,8]);
  assert.deepEqual(receipt("250", bands).orders, [[2,10000,50],[1,5000,30]]);
  assert.equal(receipt(".01", bands).commission, 2);
  for (const bad of ["", "0", "-2", "1e2", "1.111", "10000.01"]) assert.equal(receipt(bad,bands),null);
});

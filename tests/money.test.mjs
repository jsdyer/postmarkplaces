import {test} from "node:test";
import assert from "node:assert/strict";
import {cheapest, receipt} from "../web/postal-directory-1874/money.mjs";
const bands = [[400,2],[1000,5],[2000,10],[4000,20],[6000,30],[8000,40],[10000,50]];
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

test("more than two orders can beat the best two-order split", () => {
  assert.equal(cheapest(2000, bands).commission, 10);
  assert.deepEqual(cheapest(2001, bands).orders, [[1,1000,5],[2,400,2],[1,201,2]]);
  assert.equal(receipt("24.01", bands).alternative[2], 5);
  assert.equal(cheapest(2401, bands).commission, 13);
  assert.deepEqual(cheapest(2401, bands).orders, [[1,1000,5],[3,400,2],[1,201,2]]);
  assert.deepEqual(cheapest(1000000, bands).orders, [[100,10000,50]]);
});

test("reconcile the splits against every cent through the first full order and beyond", () => {
  // Independent reference: try every possible last order in exact cents.
  const cost = [0];
  const fees = Array.from({length:10001}, (_, i) => bands.find(([cap]) => i <= cap)[1]);
  for (let i = 1; i <= 10025; i++) {
    let lowest = Infinity;
    for (let j = 1; j <= Math.min(i, 10000); j++) lowest = Math.min(lowest, fees[j] + cost[i-j]);
    cost[i] = lowest;
    const bill = cheapest(i, bands);
    assert.equal(bill.commission, lowest);
    assert.equal(bill.total, i + lowest);
    assert.equal(bill.orders.reduce((sum, [n, amount]) => sum + n * amount, 0), i);
    assert.equal(bill.orders.reduce((sum, [n, amount]) => sum + n * fees[amount], 0), lowest);
  }
});

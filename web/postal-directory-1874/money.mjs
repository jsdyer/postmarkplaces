// Work in integer cents throughout, including the one-cent jumps between bands.
export function receipt(raw, bands) {
  const match = /^(\d*)(?:[.,](\d{0,2}))?$/.exec(raw.trim());
  if (!match) return null;
  const amount = Number(match[1]) * 100 + Number((match[2] || "").padEnd(2, "0"));
  if (amount < 1 || amount > 1000000) return null;
  const fee = value => bands.find(([cap]) => value <= cap)[1];
  const max = bands.at(-1)[0];
  const full = Math.floor(amount / max);
  const rest = amount % max;
  const orders = [];
  if (full) orders.push([full, max, fee(max)]);
  if (rest) orders.push([1, rest, fee(rest)]);
  const commission = orders.reduce((sum, [n, , charge]) => sum + n * charge, 0);
  // Compare just one extra order, leaving any full $100 orders untouched.
  const alternative = bands.filter(([cap]) => cap < rest)
    .map(([cap, charge]) => [cap, rest - cap, fee(rest) - charge - fee(rest - cap)])
    .filter(([, , saving]) => saving > 0).sort((a, b) => b[2] - a[2] || b[0] - a[0])[0];
  return {orders, commission, total: amount + commission, alternative};
}

// Every possible sum of order limits is a multiple of their greatest common
// divisor. Round the capacity up to that unit, never the amount actually sent.
// At each capacity compare every possible first band plus the best remainder.
export function cheapest(amount, bands) {
  const gcd = (a, b) => b ? gcd(b, a % b) : a;
  const unit = bands.map(([limit]) => limit).reduce(gcd);
  const target = Math.ceil(amount / unit);
  const best = [{fee: 0, count: 0}];
  const descending = [...bands].reverse();
  for (let i = 1; i <= target; i++) {
    for (const [cap, charge] of descending) {
      const tail = best[Math.max(0, i - cap / unit)];
      const fee = charge + tail.fee;
      const count = 1 + tail.count;
      if (!best[i] || fee < best[i].fee || (fee === best[i].fee && count < best[i].count)) {
        best[i] = {fee, count, cap, charge};
      }
    }
  }
  const orders = [];
  let rest = amount;
  while (rest > 0) {
    const {cap, charge} = best[Math.ceil(rest / unit)];
    const value = Math.min(rest, cap);
    if (orders.at(-1)?.[1] === value) orders.at(-1)[0]++;
    else orders.push([1, value, charge]);
    rest -= value;
  }
  return {orders, commission: best[target].fee, total: amount + best[target].fee};
}

function setup() {
  const input = document.querySelector("#amount");
  const result = document.querySelector("#receipt");
  const bands = Array.from(document.querySelectorAll("#bands tbody tr"), row =>
    [Number(row.dataset.cap), Number(row.dataset.fee)]);
  const format = new Intl.NumberFormat("en-CA", {style: "currency", currency: "CAD"});
  const dollars = cents => format.format(cents / 100);
  const fee = cents => cents < 100 ? cents + "¢" : dollars(cents);
  const count = bill => bill.orders.reduce((sum, [n]) => sum + n, 0);
  function line(tag, text, parent = result) {
    const node = document.createElement(tag);
    node.textContent = text;
    parent.append(node);
    return node;
  }
  function row(bill, ceiling) {
    const n = count(bill);
    const label = line("div", n + (n === 1 ? " order" : " orders"));
    line("b", fee(bill.commission) + " fee", label);
    const bar = line("div", "");
    bar.className = "fee-bar";
    line("i", "", bar).style.width = (100 * bill.commission / ceiling) + "%";
    const pieces = bill.orders.map(([n, value]) => (n > 1 ? n + " × " : "") + dollars(value));
    line("small", pieces.join(" + ") + " · Pay " + dollars(bill.total));
  }
  function update() {
    const bill = receipt(input.value, bands);
    const amount = bill && bill.total - bill.commission;
    input.setAttribute("aria-invalid", String(!bill));
    for (const button of document.querySelectorAll("[data-step]")) {
      const next = amount + Number(button.dataset.step);
      button.disabled = !bill || next < 1 || next > 1000000;
    }
    for (const button of document.querySelectorAll("[data-send]")) {
      button.setAttribute("aria-pressed", String(Math.round(Number(button.dataset.send) * 100) === amount));
    }
    result.replaceChildren();
    if (!bill) return line("p", "Enter 0.01 to 10000 with up to two decimal places and no thousands separator.");
    const low = cheapest(amount, bands);
    const saving = bill.commission - low.commission;
    line("strong", saving ? "Save " + fee(saving) + " with " + count(low) + " orders" :
      "Lowest fee for " + dollars(amount) + " is " + fee(low.commission));
    row(bill, bill.commission);
    if (saving) row(low, bill.commission);
    else line("p", "Extra orders wouldn’t lower this fee.");
  }
  input.addEventListener("input", update);
  for (const button of document.querySelectorAll("[data-send]")) {
    button.addEventListener("click", () => { input.value = button.dataset.send; update(); });
  }
  for (const button of document.querySelectorAll("[data-step]")) {
    button.addEventListener("click", () => {
      const bill = receipt(input.value, bands);
      if (!bill) return;
      input.value = ((bill.total - bill.commission + Number(button.dataset.step)) / 100).toFixed(2);
      update();
    });
  }
  update();
  document.querySelector(".choose").hidden = false;
}
if (typeof document !== "undefined") setup();

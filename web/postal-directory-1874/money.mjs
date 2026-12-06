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

function setup() {
  const input = document.querySelector("#amount");
  const result = document.querySelector("#receipt");
  const bands = Array.from(document.querySelectorAll("#bands tbody tr"), row =>
    [Number(row.dataset.cap), Number(row.dataset.fee)]);
  const format = new Intl.NumberFormat("en-CA", {style: "currency", currency: "CAD"});
  const dollars = cents => format.format(cents / 100);
  function line(tag, text) {
    const node = document.createElement(tag);
    node.textContent = text;
    result.append(node);
  }
  function update() {
    const bill = receipt(input.value, bands);
    input.setAttribute("aria-invalid", String(!bill));
    result.replaceChildren();
    if (!bill) return line("p", "Enter 0.01 to 10000 with up to two decimal places and no thousands separator.");
    line("strong", dollars(bill.commission) + " commission");
    for (const [n, value, charge] of bill.orders) {
      line("p", n + " × " + dollars(value) + " at " + charge + "¢ per order");
    }
    line("b", "Pay the clerk " + dollars(bill.total));
    if (bill.alternative) {
      const [a, b, saving] = bill.alternative;
      line("p", "Save " + saving + "¢ by splitting the last order into " + dollars(a) +
        " and " + dollars(b) + ". Total commission would be " + dollars(bill.commission - saving) + ".");
    }
  }
  input.addEventListener("input", update);
  for (const button of document.querySelectorAll("[data-send]")) {
    button.addEventListener("click", () => { input.value = button.dataset.send; update(); });
  }
  update();
  document.querySelector(".counter").hidden = false;
}
if (typeof document !== "undefined") setup();

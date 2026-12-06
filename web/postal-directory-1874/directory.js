const config = document.currentScript.dataset;
const input = document.querySelector("#office-query");
const service = document.querySelector("#office-service");
const previous = document.querySelector("#previous");
const next = document.querySelector("#next");
const size = 30;
let entries = [];
let matches = [];
let page = 0;
let source;

function normalize(text) {
  return text.normalize("NFD").replace(/[\u0300-\u036f]/g, "")
    .replace(/[’']/g, "'").toLowerCase();
}

function showPage() {
  const start = page * size;
  const nodes = matches.slice(start, start + size).map(({row}) => {
    const [name, place, district, region, master, printed, money, savings] = row;
    const services = [money && "Money orders", savings && "Savings bank"].filter(Boolean).join(", ");
    const tr = document.createElement("tr");
    for (const value of [name, place, district, region, master, services]) {
      tr.insertCell().textContent = value || "—";
    }
    const anchor = document.createElement("a");
    anchor.href = source + "#Page_" + printed;
    anchor.textContent = printed;
    anchor.setAttribute("aria-label", "Source page " + printed);
    tr.insertCell().append(anchor);
    return tr;
  });
  document.querySelector("#office-rows").replaceChildren(...nodes);
  document.querySelector("#office-count").textContent = matches.length
    ? `Showing ${start + 1}–${start + nodes.length} of ${matches.length.toLocaleString("en-CA")} matching listings.`
    : "No matching listings. Try a historical spelling, a surname or a wider search.";
  previous.disabled = page === 0;
  next.disabled = start + size >= matches.length;
  document.querySelector("#office-pages").hidden = matches.length <= size;
}

function search() {
  const words = normalize(input.value).trim().split(/\s+/);
  matches = entries.filter(({row, key}) => words.every(word => key.includes(word))
    && (!service.value || row[service.value === "money" ? 6 : 7]));
  page = 0;
  showPage();
}

async function start() {
  const response = await fetch(config.file);
  if (!response.ok) throw new Error("Unavailable edition");
  const data = await response.json();
  source = data.pageSource;
  entries = data.offices.filter(row => !config.region || row[3] === config.region)
    .map(row => ({row, key: normalize(row.slice(0, 5).join(" "))}));
  const fragment = new URLSearchParams(location.hash.slice(1));
  input.value = fragment.get("office") ?? new URLSearchParams(location.search).get("office") ?? "";
  const filter = new URLSearchParams(location.search).get("service");
  if (["money", "savings"].includes(filter)) service.value = filter;
  input.addEventListener("input", search);
  service.addEventListener("change", search);
  previous.addEventListener("click", () => { page--; showPage(); });
  next.addEventListener("click", () => { page++; showPage(); });
  document.querySelector("#directory-tools").hidden = false;
  search();
  if (fragment.has("office")) input.focus();
}

start().catch(() => {
  document.querySelector("#office-count").textContent =
    "The full search could not load. The examples below link directly to their source pages.";
});

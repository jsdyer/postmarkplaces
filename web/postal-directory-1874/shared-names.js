const picker = document.querySelector("#case-picker");
const clue = document.querySelector("#province-clue");
const cases = document.querySelector(".sorting-case");
const initial = cases.querySelector("[data-default]");
const status = document.querySelector("#case-status");
let active;

function showProvince() {
  const wanted = clue.value;
  let count = 0;
  for (const lane of active.querySelectorAll(".case-lane")) {
    lane.hidden = Boolean(wanted && lane.dataset.province !== wanted);
    if (!lane.hidden) count += lane.querySelectorAll(".case-slip").length;
  }
  active.toggleAttribute("data-filtered", Boolean(wanted));
  status.textContent = count === 1 ? "1 matching entry" : count + " matching entries";
}

function showName() {
  const selected = document.getElementById(location.hash.slice(1));
  active = selected?.classList.contains("name-case") ? selected : initial;
  picker.value = active.id;
  const provinces = [...active.querySelectorAll(".case-lane")];
  clue.replaceChildren(new Option("All listed provinces", ""), ...provinces.map(lane =>
    new Option(lane.querySelector(".case-province b").textContent, lane.dataset.province)
  ));
  showProvince();
}
picker.addEventListener("change", () => {
  // Keep the controls in place while changing a fragment that also works without JavaScript.
  const scroll = window.scrollY;
  location.hash = picker.value;
  window.scrollTo({top: scroll, behavior: "instant"});
});
window.addEventListener("hashchange", showName);
clue.addEventListener("change", showProvince);
showName();
document.querySelector("#case-controls").hidden = false;

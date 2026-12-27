import {$, node, link} from './ui.mjs';
import {restore, turnLink, dayLabel, matchesOn, byProvince} from './shop-model.mjs';

const root = $('shopfronts');
const {cards, days, peak, provinces, lac} = JSON.parse(root.dataset.counters);
const byId = new Map(cards.map(c => [c.id,c]));
const row = $('shop-row'), answer = $('shop-answer'), field = $('shop-day');
const same = $('shop-same'), list = $('shop-matches'), total = $('shop-total');
const more = $('shop-more');
let state = restore(cards,location.search);
let directory, request = 0;
let atPeak = false;
const regions = $('shop-regions');
const officeLink = id => './archive/#office=' + id;

function recordLinks(id) {
  const box = node('span', undefined, 'shop-record');
  box.append(link('Read office record',officeLink(id)), ' · ', link('LAC #' + id + ' ↗',lac + id));
  return box;
}

function syncLink(save = true) {
  $('shop-link').href = turnLink(cards[state.index], state.pick, atPeak);
  if (save) history.replaceState(null,'',$('shop-link').href);
}

function displayChoice(save) {
  const target = cards[state.index];
  const choice = byId.get(state.pick);
  const correct = target === choice;
  const show = $('shop-show');
  show.textContent = correct ? 'Hide answer' : 'Show me';
  syncLink(save);
  for (const button of row.children) {
    const selected = Number(button.dataset.premises) === state.pick;
    button.setAttribute('aria-pressed', String(selected));
    button.classList.toggle('shop-win', selected && correct);
  }
  answer.replaceChildren();
  if (!choice) return;
  const result = node('strong',correct ? 'A match! ' : 'Try again. That one belongs to ');
  result.append(choice.name + ', ' + choice.province);
  const notes = node('div');
  for (const text of choice.notes) notes.append(node('div','“' + text + '”'));
  answer.append(result,notes,recordLinks(choice.id));
  if (correct) {
    const dateNote = node('p');
    dateNote.append('Opening dates');
    for (const start of choice.periods.map(([s])=>s).sort()) {
      dateNote.append(' · ',node('span',start,'shop-iso'));
    }
    answer.append(dateNote);
    if (choice.date.endsWith('-02-14')) {
      answer.append(node('p','A Valentine’s Day opening and a florist on the same card. We can’t tell whether the post office was in the flower shop that day.'));
    }
  }
  if (save && answer.getBoundingClientRect().bottom > innerHeight)
    answer.scrollIntoView({block:'nearest'});
}

function choose(id) {
  state.pick = id;
  displayChoice(true);
}

function shop(id) {
  const option = byId.get(id);
  const button = node('button');
  button.type = 'button';
  button.dataset.premises = id;
  const ns = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(ns,'svg');
  svg.setAttribute('viewBox','0 0 240 150');
  svg.setAttribute('aria-hidden','true');
  svg.setAttribute('focusable','false');
  const use = document.createElementNS(ns,'use');
  use.setAttribute('href','./shops.svg#' + option.art);
  svg.append(use);
  button.append(svg,node('span',option.label));
  button.onclick = () => choose(id);
  return button;
}

function displayTurn(save) {
  const target = cards[state.index];
  $('shop-number').textContent = 'Card ' + (state.index + 1) + ' of ' + cards.length;
  $('shop-place').textContent = target.name + ', ' + target.province;
  $('shop-date').textContent = 'Opening · ' + dayLabel(target.date);
  $('shop-same-label').textContent = 'Check other openings on ' + dayLabel(target.date);
  // Keep the same storefronts in place between turns in a set.
  const positions = [1,0,2];
  row.replaceChildren(...positions.map(i => shop(target.options[i])));
  field.value = target.date;
  atPeak = false;
  request++;
  same.open = false;
  more.hidden = true;
  list.replaceChildren();
  total.textContent = '';
  displayChoice(save);
}

function showMatches(matches, start = 0) {
  const end = Math.min(matches.length, start + 10);
  for (const [id,name,province] of matches.slice(start,end)) {
    const li = node('li');
    li.append(link(name + ', ' + province,officeLink(id)), ' · ',link('LAC #' + id + ' ↗',lac + id));
    list.append(li);
  }
  more.hidden = end === matches.length;
  more.onclick = () => {
    showMatches(matches,end);
    list.children[end].querySelector('a').focus();
  };
}

function renderRegions(matches) {
  const groups = byProvince(matches);
  function select(selected, rows) {
    for (const button of regions.children) button.setAttribute('aria-pressed',String(button === selected));
    list.replaceChildren();
    showMatches(rows);
  }
  if (groups.length > 1) {
    for (const [abbr,rows] of [['',matches],...groups]) {
      const button = node('button',(provinces[abbr] || 'All') + ' · ' + rows.length);
      button.type = 'button';
      button.onclick = () => select(button,rows);
      regions.append(button);
    }
  }
  select(regions.firstChild,matches);
}

function clearResults() {
  request++;
  total.textContent = '';
  list.replaceChildren();
  regions.replaceChildren();
  more.hidden = $('shop-admin').hidden = true;
}

async function lookup() {
  clearResults();
  const token = request;
  const iso = field.value;
  if (!field.checkValidity()) {
    total.textContent = 'Enter a day from ' + field.min + ' to ' + field.max + '.';
    return;
  }
  total.textContent = 'Checking exact dates…';
  try {
    directory ??= fetch('./data/' + days).then(response => {
      if (!response.ok) throw Error();
      return response.json();
    });
    const result = await directory;
    if (request !== token) return;
    const matches = matchesOn(result,iso);
    total.textContent = dayLabel(iso) + ' · ' + (matches.length ?
      matches.length + (matches.length === 1 ? ' office record' : ' office records') :
      'No exact opening recorded here');
    $('shop-admin').hidden = iso !== peak;
    renderRegions(matches);
  } catch {
    if (request !== token) return;
    directory = null;
    total.textContent = 'The date index could not load. Try Look up again.';
  }
}

$('shop-form').onsubmit = event => {event.preventDefault(); lookup();};
field.oninput = () => {
  clearResults();
  if (atPeak) {atPeak = false; syncLink();}
};
function preset(usePeak) {
  atPeak = usePeak;
  field.value = usePeak ? peak : cards[state.index].date;
  syncLink();
  lookup();
}
$('shop-reset').onclick = () => preset(false);
$('shop-peak').onclick = () => preset(true);
same.ontoggle = () => {
  if (same.open) lookup();
  else if (atPeak) {atPeak = false; syncLink();}
};
$('shop-show').onclick = () => {
  const id = cards[state.index].id;
  choose(state.pick === id ? null : id);
};
$('shop-next').onclick = () => {
  state = {index:(state.index + 1) % cards.length, pick:null};
  displayTurn(true);
  $('shop-title').focus({preventScroll:true});
  root.scrollIntoView({block:'start'});
};
displayTurn(false);
if (new URLSearchParams(location.search).get('day') === 'peak') {
  atPeak = true;
  same.open = true;
  field.value = peak;
  syncLink(false);
}
$('shop-play').hidden = false;
$('shop-static').hidden = true;
if (location.hash === '#shopfronts') root.scrollIntoView({block:'start'});

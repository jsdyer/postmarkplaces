import {lookup} from './model.mjs';
const el = id => document.getElementById(id);
const day = el('day'), mark = el('mark');
const presets = document.querySelectorAll('[data-day]');
const format = new Intl.DateTimeFormat('en-CA', {dateStyle: 'long', timeZone: 'UTC'});
function display() {
  const result = lookup(day.value, mark.value);
  for (const button of presets) button.setAttribute('aria-pressed', String(day.value === button.dataset.day));
  document.querySelector('.banks').hidden = !result;
  if (!result) {
    el('verdict').textContent = 'Enter a date from October 1, 1884 through June 30, 1919.';
    return;
  }
  const date = format.format(new Date(day.value + 'T00:00:00Z'));
  el('verdict').textContent = result.match
    ? 'On ' + date + ', ' + mark.value + ' points to the ' + result.match + ' bank.'
    : 'Neither office used the name ' + mark.value + ' on ' + date + '.';
  for (const bank of ['west', 'east']) {
    const card = el(bank), office = result[bank], link = card.querySelector('a');
    card.classList.toggle('match', bank === result.match);
    card.querySelector('strong').textContent = office ? office.name : 'Not yet open';
    card.querySelector('span').textContent = (office ? 'Opened ' : 'Opens ') +
      (bank === 'west' ? 'August 1, 1900' : 'October 1, 1884');
    link.hidden = !office;
    if (office) {
      link.href = '../archive/#office=' + office.id;
      link.textContent = 'Record #' + office.id + ' →';
    }
  }
}
for (const button of presets) button.addEventListener('click', () => {
  day.value = button.dataset.day;
  display();
});
el('lookup').addEventListener('submit', event => { event.preventDefault(); display(); });
el('lookup').addEventListener('input', display);
display();
el('comparison').hidden = false;

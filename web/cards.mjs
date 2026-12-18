import {$, node, link, nationalLink} from './ui.mjs';
import {findEntries} from './appointments.mjs';

export async function showCards() {
  const response = await fetch('./data/langley-cards.json');
  if (!response.ok) throw new Error('Card data unavailable.');
  const data = await response.json();
  const person = $('card-person'), year = $('card-year'), office = $('card-office');
  for (const card of data.offices) {
    office.add(new Option(card.office + ' · ' + card.office_id, card.office_id));
  }
  const params = new URLSearchParams(location.search);
  const chosen = params.get('appointment');
  person.value = chosen === null ? 'Mulligan' : chosen.slice(0,100);
  if (data.offices.some(c => c.office_id === params.get('card'))) office.value = params.get('card');
  if (/^\d{4}$/.test(params.get('appointed'))) year.value = params.get('appointed');
  $('card-credit').textContent = 'Library and Archives Canada · RG3-D-3 · New Westminster, BC · ' +
    data.offices.length+' cards · '+data.appointments.length+' entries · checked '+data.checked;
  function render() {
    $('national-person').href = nationalLink('people', person.value);
    $('national-person').textContent = person.value.trim() ? 'Try this name across Canada' : 'Search postmasters across Canada';
    const groups = findEntries(data, person.value, year.value.trim(), office.value);
    const count = groups.reduce((n,g) => n + g.entries.length, 0);
    $('card-count').textContent = year.value && !/^\d{4}$/.test(year.value.trim())
      ? 'Enter a four-digit appointment year or clear this field.'
      : count ? count+' appointment '+(count===1?'entry':'entries')+' across '+groups.length+' '+(groups.length===1?'card':'cards')
        : 'No entries match these six cards. Try another spelling, clear the year or search the national index.';
    const target = new URL('./', location.href);
    target.searchParams.set('appointment',person.value.trim());
    if (office.value) target.searchParams.set('card', office.value);
    if (year.value) target.searchParams.set('appointed', year.value.trim());
    target.hash = 'appointments';
    $('share-cards').href = target.href;
    $('card-results').replaceChildren(...groups.map(({card, entries}) => {
      const panel = node('article',undefined,'card');
      const url = 'https://recherche-collection-search.bac-lac.gc.ca/eng/Home/Record?app=posoffposmas&IdNumber='+encodeURIComponent(card.office_id);
      panel.append(node('h3',card.office), link('Open LAC card '+card.office_id+' ↗',url),
        node('br'), link('View this card in the national index', './archive/#office='+encodeURIComponent(card.office_id)),
        node('p','Established · '+card.established,'minor'));
      for (const entry of entries) {
        const line = node('div',undefined,'term');
        line.append(node('strong',entry.postmaster),node('div','Appointed · '+(entry.appointed || 'No date listed')),
          node('div','Vacancy field · '+(entry.vacated || 'No date listed')));
        panel.append(line);
      }
      return panel;
    }));
  }
  $('card-controls').oninput = render;
  for (const button of document.querySelectorAll('[data-surname]')) {
    button.onclick=()=>{person.value=button.dataset.surname; office.value=''; year.value=''; render();};
  }
  $('card-controls').hidden = false;
  render();
}

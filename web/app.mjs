import { officePreview } from './office-preview.mjs?v=review1';
import {$,node,link,options,load,nationalLink} from './ui.mjs';
import {matches,historyLines,dateSpan,formatSpan,formatDay,narrowingDay,transferAt,officeHandover} from './model.mjs';
// A fragment keeps the search out of requests to the server.
function directoryLink(query) {
  const text = query.trim();
  return './postal-directory-1874/' + (text ? '#' + new URLSearchParams({office:text}) : '');
}
const archiveForm = $('archive-search'), archiveQuery = $('archive-query');
function describeSearch() {
  const people = archiveForm.elements.scope.value === 'people';
  archiveQuery.setAttribute('aria-label', (people ? 'Postmaster name' : 'Office or district') + ' in the national index');
  archiveQuery.placeholder = people ? 'Try Mulligan' : 'Try Halifax';
}
archiveForm.onchange = describeSearch;
archiveForm.onsubmit = event => {
  event.preventDefault();
  location.assign(nationalLink(archiveForm.elements.scope.value, archiveQuery.value));
};
officePreview(archiveForm, archiveQuery, $('office-preview'));
archiveForm.hidden = false;
addEventListener('pageshow', describeSearch);
$('book-search').hidden = false;
$('book-search').onsubmit = event => {
  event.preventDefault();
  location.assign(directoryLink($('book-query').value));
};
load(data => {
  options('office-names', [...new Set(data.offices.flatMap(o => o.names.map(n => n.name)))].sort());
  options('region',['All areas',...new Set(data.offices.map(o=>o.region))]);
  const params = new URLSearchParams(location.search);
  let officeId = data.offices.find(o => o.id === params.get('office'))?.id;
  if (officeId || params.has('name')) {
    $('search').value = officeId ? '' : params.get('name');
    const date = params.get('date') || '';
    $('date').value = date;
  }
  import('./name-compare.mjs').then(m=>m.connect(data.offices));
  const pageSize = 12;
  let limit = pageSize, previous = '';
  function checkDay(value) {
    previous = $('date').value;
    $('widen').textContent = 'Back to '+formatSpan(dateSpan(previous));
    $('date').value = value;
    render();
    $('summary').focus();
  }
  function explainHandover(change, match) {
    const {name, day, renamed, earlier, later, example} = change;
    const note = $('span-note');
    const history = (label,id) => link(label, './records/offices/'+encodeURIComponent(id)+'/');
    const text = node('p');
    const oldOffice = history('earlier office', earlier);
    const newOffice = history('later office', later);
    if (match === earlier) {
      text.append('The ', oldOffice, ' still used the name '+name+' that day. It became '+renamed+
        ' on '+formatDay(day)+', when the ', newOffice, ' took the name.');
    } else if (match === later) {
      text.append('The ', oldOffice, ' became '+renamed+' on '+formatDay(day)+'. From that day, the ',
        newOffice, ' used the name '+name+'.');
    } else {
      text.append(name+' changed offices on '+formatDay(day)+'. The ', oldOffice,
        ' became '+renamed+' and the ', newOffice, ' took the name. Without the day, either can fit.');
    }
    note.hidden = false;
    note.classList.add('callout');
    note.replaceChildren(node('h3', match ? 'Why does only one office match?' : 'Why do I see two offices?'), text);
    if (!match && example) {
      const tryDay = node('button','Try '+formatDay(example));
      tryDay.type = 'button';
      tryDay.dataset.example = 'day';
      tryDay.onclick = () => checkDay(example);
      note.append(tryDay);
    }
  }
  function render(append = false) {
    if (append !== true) limit = pageSize;
    $('more').hidden = true;
    const current = data.offices.find(o => o.id === officeId);
    $('selected-office').hidden = !current;
    if (current) $('selected-office').textContent = 'Viewing the ' + current.names.map(row => row.name).join(' → ') + ' office history. Change the date to check this office, or browse all histories.';
    $('try-more').hidden = true;
    $('narrow').hidden = $('span-note').hidden = true;
    $('span-note').classList.remove('callout');
    $('span-note').replaceChildren();
    $('widen').hidden = !previous;
    const date = $('date').value.trim();
    const stamp = date && dateSpan(date);
    const partial = stamp && stamp.first !== stamp.last;
    const invalid = date && (!stamp || stamp.first < '1700-01-01' || stamp.last > '1981-12-31');
    $('date').setAttribute('aria-invalid', String(Boolean(invalid)));
    if (invalid) {
      $('cards').replaceChildren();
      $('summary').textContent = 'Use a year, month or day between 1700 and 1981. Try 1911, 1911-05 or 1911-05-17.';
      return;
    }
    const offices = officeId ? data.offices.filter(o => o.id === officeId) : data.offices;
    const selected = matches(offices,$('search').value,date,$('region').value);
    $('summary').textContent = selected.length ? selected.length+' matching office '+(selected.length===1?'history':'histories')+(stamp?' · '+formatSpan(stamp):' · all dates') : 'No matching office in these sources. Try another spelling, change the date or browse all histories.';
    if (partial && selected.length) {
      const day = narrowingDay(selected,stamp);
      const handover = officeHandover(selected,day);
      if (handover) explainHandover(handover);
      else {
        const transfer = transferAt(selected, day);
        $('span-note').hidden = false;
        $('span-note').textContent = (transfer ? transfer+' changed offices on '+formatDay(day)+'. ' : '') +
          'These dates show when the name could fit. A partial stamp alone cannot identify the office.';
      }
      if (day) {
        $('day').min = stamp.first;
        $('day').max = stamp.last;
        $('day').value = day;
        $('narrow').hidden = false;
      }
    } else if (previous && selected.length === 1) {
      // Keep the other history as evidence without counting it as a match.
      const before = matches(offices,$('search').value,previous,$('region').value);
      const handover = officeHandover(before,narrowingDay(before,dateSpan(previous)));
      if (handover) explainHandover(handover,selected[0].office.id);
    }
    $('try-more').hidden = selected.length > 0 || !$('search').value.trim();
    $('try-book').hidden = $('try-more').hidden;
    $('try-archive').href = nationalLink('offices', $('search').value);
    $('try-book').href = directoryLink($('search').value);
    $('more').hidden = selected.length <= limit;
    $('more').textContent = 'Show '+Math.min(pageSize,Math.max(0,selected.length-limit))+' more offices';
    if (selected.length > limit) $('summary').textContent += ' · showing '+limit;
    $('cards').replaceChildren(...selected.slice(0,limit).map(({office,state}) => {
      const card = node('article',undefined,'card');
      card.append(node('p',office.region,'minitag'),node('h3',state?.name || office.names.map(n=>n.name).join(' → ')));
      if (partial) {
        for (const period of state.periods) {
          const label = state.periods.length > 1 ? period.name+' · ' : '';
          card.append(node('p',label+formatSpan(period),'cover-dates'));
        }
      }
      if (office.location) card.append(node('p', office.location, 'minor'));
      if (office.place) card.append(node('p','Manitoba dictionary entry · '+office.place+'. Check the source for postal spelling variants.','minor'));
      if (state?.uncertain) card.append(node('p','Possible match. The source gives a partial date or an upper bound for this period.','callout'));
      const list = node('ul',undefined,'history');
      for (const [when,what] of historyLines(office)) {
        const item=node('li');
        const event = partial && dateSpan(when);
        if (event && event.first <= stamp.last && stamp.first <= event.last) {
          item.classList.add('in-span');
          item.append(node('span',event.first === event.last?'During this period':'May overlap this period','minitag'));
        }
        item.append(node('strong',when+' '),document.createTextNode(what)); list.append(item);
      }
      card.append(list, link('Read this office history and related records', './records/offices/' + encodeURIComponent(office.id) + '/'));
      if (office.id === 'pelly-fort-selkirk') {
        card.append(node('p','The finder follows the postal history tables. The national index places the same change in 1939.','minor'),
          link('Compare the Fort Selkirk card', './archive/#office=23192'));
      }
      if (!office.closed) card.append(node('p','No closing date is recorded here. Later operation is uncertain.','minor'));
      card.append(link(office.sourceLabel || (office.region === 'Dartmouth, NS' ? 'Dartmouth heritage report · PDF p. 23 ↗' : 'Township report · printed p. 64 ↗'), office.source));
      return card;
    }));
  }
  $('narrow').onsubmit = event => {
    event.preventDefault();
    checkDay($('day').value);
  };
  $('widen').onclick = () => {
    $('date').value = previous;
    previous = '';
    render();
    $('summary').focus();
  };
  function preset(text,date) {
    previous = '';
    officeId = undefined;
    $('search').value=text; $('date').value=date; $('region').value='All areas'; render();
  }
  $('month-example').onclick=()=>preset('Langley Prairie','May 1911');
  $('earlier').onclick=()=>preset('Langley Prairie','1910-05-16');
  $('later').onclick=()=>preset('Langley Prairie','1912-05-16');
  $('dart').onclick=()=>preset('Dartmouth','1894-01-01');
  $('prairie').onclick=()=>preset('Bede','1925-06-01');
  $('osprey').onclick=()=>preset('Osprey Lake','1950-04-03');
  $('more').onclick=()=>{
    const first = limit;
    limit += pageSize;
    render(true);
    const next = $('cards').children[first]?.querySelector('h3');
    if (next) { next.tabIndex=-1; next.focus(); }
  };
  $('all').onclick=()=>preset('','');
  $('any-date').onclick=()=>{ previous = ''; $('date').value=''; render(); };
  $('search').onkeydown=event=>{
    if(event.key==='Enter' && !event.isComposing) {
      event.preventDefault();
      $('summary').focus();
    }
  };
  function changeFilter() { officeId = undefined; previous = ''; render(); }
  $('search').oninput=changeFilter; $('date').oninput=()=>{ previous = ''; render(); }; $('region').onchange=changeFilter;
  render();
  // Follow shared regional selections directly, without overriding fragment links.
  if (!location.hash && (officeId || params.has('name'))) {
    $('summary').focus({preventScroll:true});
    $('summary').scrollIntoView({block:'start'});
  }
});

import {showCards} from './cards.mjs';
showCards().catch(() => {
  $('card-count').textContent = 'Could not load the six cards. Use the archive links below.';
});

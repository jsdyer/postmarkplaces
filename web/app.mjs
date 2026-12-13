import {$,node,link,options,load} from './ui.mjs';
import {matches,historyLines} from './model.mjs';
// A fragment keeps the search out of requests to the server.
function directoryLink(query) {
  const text = query.trim();
  return './postal-directory-1874/' + (text ? '#' + new URLSearchParams({office:text}) : '');
}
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
    $('date').value = /^\d{4}-\d{2}-\d{2}$/.test(date) ? date : '';
  }
  import('./name-compare.mjs').then(m=>m.connect(data.offices));
  const pageSize = 12;
  let limit = pageSize;
  function render(append = false) {
    if (append !== true) limit = pageSize;
    $('more').hidden = true;
    const current = data.offices.find(o => o.id === officeId);
    $('selected-office').hidden = !current;
    if (current) $('selected-office').textContent = 'Viewing the ' + current.names.map(row => row.name).join(' → ') + ' office history. Change the date to check this office, or browse all histories.';
    $('try-book').hidden = true;
    if (!$('date').validity.valid) {
      $('cards').replaceChildren();
      $('summary').textContent = 'Choose a valid date from 1700 to 1981, or clear the date to browse the histories.';
      return;
    }
    const date = $('date').value;
    const offices = officeId ? data.offices.filter(o => o.id === officeId) : data.offices;
    const selected = matches(offices,$('search').value,date,$('region').value);
    $('summary').textContent = selected.length ? selected.length+' matching office '+(selected.length===1?'history':'histories')+(date?' · '+date:' · all dates') : 'No matching office in these sources. Try another spelling, change the date or browse all histories.';
    $('try-book').hidden = selected.length > 0 || !$('search').value.trim();
    $('try-book').href = directoryLink($('search').value);
    $('more').hidden = selected.length <= limit;
    $('more').textContent = 'Show '+Math.min(pageSize,Math.max(0,selected.length-limit))+' more offices';
    if (selected.length > limit) $('summary').textContent += ' · showing '+limit;
    $('cards').replaceChildren(...selected.slice(0,limit).map(({office,state}) => {
      const card = node('article',undefined,'card');
      card.append(node('p',office.region,'minitag'),node('h3',state?.name || office.names.map(n=>n.name).join(' → ')));
      if (office.location) card.append(node('p', office.location, 'minor'));
      if (office.place) card.append(node('p','Manitoba dictionary entry · '+office.place+'. Check the source for postal spelling variants.','minor'));
      if (state?.uncertain) card.append(node('p','Possible match. The source gives a partial date or an upper bound for this period.','callout'));
      const list = node('ul',undefined,'history');
      for (const [when,what] of historyLines(office)) {
        const item=node('li'); item.append(node('strong',when+' '),document.createTextNode(what)); list.append(item);
      }
      card.append(list, link('Read this office history and related records', './records/offices/' + encodeURIComponent(office.id) + '/'));
      if (!office.closed) card.append(node('p','No closure is documented in this excerpt.','minor'));
      card.append(link(office.sourceLabel || (office.region === 'Dartmouth, NS' ? 'Dartmouth heritage report · PDF p. 23 ↗' : 'Township report · printed p. 64 ↗'), office.source));
      return card;
    }));
  }
  function preset(text,date) {
    officeId = undefined;
    $('search').value=text; $('date').value=date; $('region').value='All areas'; render();
  }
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
  $('any-date').onclick=()=>{ $('date').value=''; render(); };
  $('search').onkeydown=event=>{
    if(event.key==='Enter' && !event.isComposing) {
      event.preventDefault();
      $('summary').focus();
    }
  };
  function changeFilter() { officeId = undefined; render(); }
  $('search').oninput=changeFilter; $('date').oninput=render; $('region').onchange=changeFilter;
  render();
});

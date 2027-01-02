import { node, link } from '../ui.mjs';
import { dateMatches, displayedPeriods } from './model.mjs?v=review1';

const LAC = 'https://recherche-collection-search.bac-lac.gc.ca/eng/Home/Record?app=posoffposmas&IdNumber=';
const DATE = /^\d{4}(?:-\d{2}(?:-\d{2})?)?$/;

// Preserve tied entries and the source order of notes containing dates, e.g. "PM in 1853".
function datedFirst(rows, column) {
  const key = row => DATE.test(row[column]) ? row[column] : '~';
  return [...rows].sort((a, b) => key(a) < key(b) ? -1 : key(a) > key(b) ? 1 : 0);
}

function action(label, fn, cls = 'of-search') {
  const button = node('button', label, cls);
  button.type = 'button';
  button.addEventListener('click', fn);
  return button;
}

function field(label, value, empty) {
  const box = node('div', undefined, 'of-field');
  const text = node('span', value || empty);
  if (!value) text.className = 'of-muted';
  else if (value === '[check source]') text.className = 'of-flag';
  box.append(node('span', label, 'of-label'), text);
  return box;
}

function heading(office, onClose, onSearch) {
  const block = node('div', undefined, 'of-heading');
  const title = node('div');
  title.append(node('div', 'LAC office ' + office.id + ' · ' + office.province, 'of-label'),
    node('h2', office.name));
  if ([11370, 20064, 20331, 11250, 4906].includes(office.id)) {
    title.append(link('Compare the two Saskatoon offices before and after January 1, 1902 →', '../saskatoon/'));
  }
  if(office.duplicates>1) {
    const others=new URLSearchParams({mode:'offices',q:office.name,province:office.province,category:'title'});
    title.append(link('Compare '+office.duplicates+' matching office titles in '+office.province,'#'+others));
  }
  const districts = office.districts.filter(Boolean);
  if (districts.length) title.append(node('p', 'Electoral district' +
    (districts.length > 1 ? 's' : '') + ' · ' + districts.join(' · ')));
  if (office.numbers) title.append(node('p', 'Office number · ' + office.numbers));

  const source = link('Original LAC record ↗', LAC + encodeURIComponent(office.id));
  source.target = '_blank';
  source.rel = 'noreferrer';
  const tools = node('div', undefined, 'of-tools');
  tools.append(source, action('Back to results', onClose, 'of-return'));
  tools.append(action('New search', onSearch));
  block.append(title);
  block.append(tools);
  return block;
}

function history(office, onName) {
  const events = node('div', undefined, 'of-history');
  const dates = node('div');
  dates.append(node('h3', office.reviews ? 'Other recorded periods' : 'Recorded periods'));
  const periods = displayedPeriods(office);
  for (const [start, end] of datedFirst(periods, 0)) {
    const row = node('div', undefined, 'of-pair');
    row.append(field('Opening', start, 'No date given'), field('Closing', end, 'No date given'));
    dates.append(row);
  }
  if (!periods.length) dates.append(node('p', office.reviews ?
    'All date pairs on this record are under review.' : 'No opening or closing period is listed.'));
  if (periods.some(([, end])=>!end))
    dates.append(node('p', 'No closing date means later status is unknown.', 'of-muted'));
  events.append(dates);

  if (office.former.length || office.next.length) {
    const names = node('div');
    names.append(node('h3', 'Related names'));
    for (const [label, rows] of [['Former post office', office.former], ['Subsequent office', office.next]]) {
      for (const [name, date] of datedFirst(rows, 1)) {
        const row = node('div', undefined, 'of-relation');
        const desc = node('div');
        desc.append(node('div', label, 'of-label'), node('strong', name || 'No name given'));
        row.append(desc, field('Change', date, 'Undated'));
        if (name) {
          const find = action('Search name', () => onName(name));
          find.setAttribute('aria-label', 'Search name ' + name + ' in office records');
          row.append(find);
        }
        names.append(row);
      }
    }
    names.append(node('p', 'These labels come from the archive. Check the district and dates before linking offices.', 'of-muted'));
    events.append(names);
  }
  return events;
}

function comparisonDay(label, date, kind, matches, entryLink) {
  const box = node('div', undefined, 'of-day');
  const stamp = node('time', date);
  stamp.dateTime = date;
  box.append(node('span',label,'of-label'), stamp);
  if (!matches) {
    box.append(node('span','Year only · No day to compare','of-muted'));
  } else if (!matches.length) {
    box.append(node('span','No matching '+kind.toLowerCase()+' shown','of-muted'));
  } else {
    box.append(node('span',kind+' on this day','of-match'));
    for (const [id,,name] of matches) {
      const a = link((name && name!=='[check source]' ? name+' · ' : '')+'Entry '+id,entryLink(id));
      box.append(a);
    }
  }
  return box;
}

function comparisons(office, people, entryLink) {
  const section = node('section',undefined,'of-review');
  const head = node('div',undefined,'of-review-heading');
  head.append(node('span','Under review','of-stamp'),node('h3','Did this office close and reopen?'));
  section.append(head,node('p','These rows list a closing date before an opening date. A postmaster change on the same day is a clue. It cannot confirm a break in service. Both dates stay out of the counts.'));
  for (const pair of dateMatches(office,people)) {
    const row = node('div',undefined,'of-comparison');
    row.dataset.sourceRow = pair.row;
    row.append(node('span','LAC row '+pair.row,'of-label of-row-id'),
      comparisonDay('Possible closure',pair.closing,'Vacancy',pair.vacancies,entryLink),
      comparisonDay('Possible reopening',pair.opening,'Appointment',pair.appointments,entryLink));
    section.append(row);
  }
  const foot = node('div',undefined,'of-review-links');
  foot.append(link('All 63 offices under review','#mode=offices&category=flagged'),
    link('How we compared dates →','https://coolcode.ca/lessons/#post-office-dates'));
  section.append(foot);
  return section;
}

function remarks(notes) {
  const wrap = node('div', undefined, 'of-notes');
  wrap.append(node('h3', 'Office notes'));
  const list = node('ul');
  for (const note of notes.slice(0, 4)) list.append(node('li', note));
  wrap.append(list);
  if (notes.length > 4) {
    const more = node('details');
    const rest = node('ul');
    for (const note of notes.slice(4)) rest.append(node('li', note));
    more.append(node('summary', 'More office notes (' + (notes.length - 4) + ')'), rest);
    wrap.append(more);
  }
  return wrap;
}

function nameLookup(name, onPerson) {
  // Never infer how many words make up a surname, or collapse entries into a single person.
  const box = node('details', undefined, 'of-lookup');
  const toggle = node('summary', 'Trace name');
  toggle.setAttribute('aria-label', 'Trace name · ' + name);
  const form = node('form');
  form.autocomplete = 'off';
  const label = node('label', 'Full name or surname');
  const query = node('input');
  query.type = 'search';
  query.value = name;
  query.required = true;
  label.append(query);
  const go = node('button', 'Search records');
  go.type = 'submit';
  form.append(label, go);
  form.addEventListener('submit', event => {
    event.preventDefault();
    const value = query.value.trim();
    if (value) onPerson(value);
    else query.focus();
  });
  box.append(toggle, form);
  return box;
}

function personnel(people, selected, onPerson) {
  const block = node('div', undefined, 'of-people');
  block.append(node('h3', 'Postmaster entries · ' + people.length));
  if (!people.length) {
    block.append(node('p', 'No postmaster entries are available here. Check the original LAC record.'));
    return block;
  }
  block.append(node('p', 'A name can appear in several entries or belong to different people. Use Trace name to look for a surname across offices.', 'of-muted'));
  const ordered = datedFirst(people, 3);
  const match = ordered.findIndex(row => row[0] === selected);
  if (match > 0) ordered.unshift(...ordered.splice(match, 1));
  const list = node('ul', undefined, 'of-entries');
  const more = node('details');
  const rest = node('ul', undefined, 'of-entries');
  for (const [id, , name, start, end, reason] of ordered) {
    const row = node('li');
    row.dataset.postmaster = id;
    const identity = node('div');
    if (id === selected) {
      row.setAttribute('aria-current', 'true');
      row.tabIndex = -1;
      identity.append(node('span', 'Selected · ', 'of-flag'));
    }
    identity.append(node('span', 'Entry ' + id, 'of-label'), node('strong', name || 'No name given'));
    row.append(identity, field('Appointment', start, '—'), field('Vacancy field', end, '—'),
      field('Recorded cause', reason, '—'));
    if (name && !name.startsWith('[') && /\p{L}/u.test(name) && !/^\(?Vacancy cancel/i.test(name)) {
      row.append(nameLookup(name, onPerson));
    }
    (list.childElementCount < 6 ? list : rest).append(row);
  }
  block.append(list);
  if (rest.childElementCount) {
    more.append(node('summary', 'More postmaster entries (' + rest.childElementCount + ')'), rest);
    block.append(more);
  }
  block.append(node('p', 'The vacancy field can contain a note such as “Acting”. A dash means no value is shown here. Only selected causes are displayed, using the archive’s wording.', 'of-muted'));
  return block;
}

export function renderRecord(container, office, { people, selected, fromNote, onPerson, onName, onClose, onSearch, entryLink }) {
  const parts = [heading(office,onClose,onSearch)];
  const roster = personnel(people,selected,onPerson);
  const notes = office.remarks.length && remarks(office.remarks);
  // Open a linked appointment or route at the top. Keep all other information
  // available without burying the selected office dates under the whole roster.
  if (selected) {
    const chosen=roster.querySelector('[aria-current="true"]');
    const name=chosen.querySelector('strong').textContent;
    parts[0].firstChild.append(action('Jump to entry '+selected+' · '+name,()=>{
      chosen.focus({preventScroll:true});
      chosen.scrollIntoView({block:'center'});
    }));
    if (office.reviews) parts[0].firstChild.append(link('Back to date comparison',entryLink(null)));
    parts.push(roster);
  }
  if (fromNote && notes) parts.push(notes);
  if (office.reviews) parts.push(comparisons(office,people,entryLink));
  parts.push(history(office,onName));
  if (!fromNote && notes) parts.push(notes);
  if (!selected) {
    const list = node('details',undefined,'of-list');
    list.append(node('summary','Postmaster entries ('+people.length+')'),roster);
    parts.push(list);
  }
  const end = node('div', undefined, 'of-end');
  end.append(node('span', 'Library and Archives Canada · RG3-D-3'),
    action('Back to results', onClose, 'of-return'));
  container.replaceChildren(...parts, end);
}

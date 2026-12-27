const normalize = value => value.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f’‘'.]/g, "");
const months = 'January February March April May June July August September October November December'.split(' ');
const iso = value => value.toISOString().slice(0,10);

// A partial stamp and a partial date in a source both cover a whole month or year.
export function dateSpan(raw) {
  let value = raw.trim();
  const words = /^([a-z]+)\s+(?:(\d{1,2}),?\s+)?(\d{4})$/i.exec(value);
  if (words) {
    const month = months.findIndex(m => [m, m.slice(0,3)].includes(
      words[1][0].toUpperCase()+words[1].slice(1).toLowerCase()
    )) + 1;
    value = words[3]+'-'+String(month).padStart(2,'0')+(words[2]?'-'+words[2].padStart(2,'0'):'');
  }
  const parts = /^(\d{4})(?:-(\d{2})(?:-(\d{2}))?)?$/.exec(value);
  if (!parts || Number(parts[1]) < 1000) return null;
  const [,year,month,day] = parts;
  const first = year+'-'+(month || '01')+'-'+(day || '01');
  if (iso(new Date(Date.UTC(+year, +(month || 1)-1, +(day || 1)))) !== first) return null;
  const last = day ? first : iso(new Date(Date.UTC(+year, +(month || 12), 0)));
  return {first, last};
}

export function formatDay(date) {
  const [year,month,day] = date.split('-');
  return months[Number(month)-1]+' '+Number(day)+', '+year;
}

export function formatSpan({first,last}) {
  if (first === last) return formatDay(first);
  if (first.slice(5)==='01-01' && last.slice(5)==='12-31') return first.slice(0,4);
  if (first.slice(0,7)===last.slice(0,7)) {
    return months[+first.slice(5,7)-1]+' '+Number(first.slice(8))+'–'+Number(last.slice(8))+', '+first.slice(0,4);
  }
  return formatDay(first).split(',')[0]+' – '+formatDay(last);
}

function overlap(office, row, i, stamp) {
  const start = row.from && dateSpan(row.from);
  const end = dateSpan(office.names[i+1]?.from || office.closed || '');
  // An exact transfer belongs to the new office on that day. Preserve both
  // possibilities throughout an imprecise change in the source.
  const until = end && (end.first === end.last
    ? iso(new Date(Date.parse(end.first)-86400000)) : end.last);
  const first = start && start.first > stamp.first ? start.first : stamp.first;
  const last = until && until < stamp.last ? until : stamp.last;
  if (first > last) return null;
  const uncertain = (start ? start.first !== start.last && start.last >= first
    : first < (office.documentedBy || office.before)) ||
    Boolean(end && end.first !== end.last && end.first <= last);
  return {name:row.name, first, last, uncertain, start:row.from, end:office.names[i+1]?.from || office.closed};
}

export function matches(offices, query, date, area) {
  const text = normalize(query.trim());
  const stamp = date ? dateSpan(date) : null;
  if (date && !stamp) return [];
  const rows = offices.flatMap(office => {
    if (area !== 'All areas' && area !== office.region) return [];
    if (!stamp) return office.names.some(n => normalize(n.name).includes(text)) ? [{office, state:null}] : [];
    const possible = office.names.map((row,i) => overlap(office,row,i,stamp)).filter(Boolean);
    const periods = possible.filter(row => normalize(row.name).includes(text));
    if (!periods.length) return [];
    const names = (stamp.first === stamp.last ? possible : periods).map(row => row.name);
    const state = {name:names.join(' or '), names, periods, uncertain:periods.some(p => p.uncertain)};
    return [{office,state}];
  });
  if (stamp && stamp.first !== stamp.last)
    rows.sort((a,b) => a.state.periods[0].first.localeCompare(b.state.periods[0].first));
  return rows;
}

// Offer a day check only when at least one matching period could be ruled out.
export function narrowingDay(rows, stamp) {
  if (!stamp || stamp.first === stamp.last) return;
  const changes = rows.flatMap(({state}) => state.periods.flatMap(p => [
    p.first > stamp.first && p.first,
    p.last < stamp.last && iso(new Date(Date.parse(p.last)+86400000)),
  ])).filter(Boolean);
  return changes.sort()[0];
}
export function historyLines(office) {
  const events = office.names.map((n,i) => [n.from || (office.documentedBy ? 'By '+office.documentedBy : 'Before '+office.before.slice(0,4)), (i ? 'Renamed ' : office.documentedBy ? 'Recorded as ' : 'Established as ')+n.name+'.']);
  if (office.closed) events.push([office.closed,'Office closed.']);
  for (const [year,note] of office.events || []) {
    if (events.find(e => e[0] === year)) events.find(e => e[0] === year)[1] = note;
    else events.push([year,note]);
  }
  return events;
}

// A hand-off requires the same name and an exact date in separate histories.
export function transferAt(rows, day) {
  if (!day) return;
  const ending = rows.flatMap(({office,state}) =>
    state.periods.filter(p => p.end === day).map(p => ({id:office.id, name:p.name})));
  for (const {office,state} of rows)
    for (const period of state.periods)
      if (period.start === day && ending.some(e => e.id !== office.id && e.name === period.name))
        return period.name;
}

// Only explain a one-for-one handover. Two similar names in different
// places or uncertain date ranges are not enough to infer a transfer.
export function officeHandover(rows, day) {
  if (!day || rows.length !== 2 || rows.some(({state}) =>
      !state || state.uncertain || state.periods.length !== 1)) return;
  const name = transferAt(rows, day);
  if (!name) return;
  const earlier = rows.find(r => r.state.periods[0].end === day);
  const later = rows.find(r => r.state.periods[0].start === day);
  const renamed = earlier.office.names.find(row => row.from === day)?.name;
  if (!renamed || renamed === name || earlier.office.region !== later.office.region) return;
  // An example after the transfer must still fall inside the stamp range
  // and the new office's own period of use.
  const nextDay = iso(new Date(Date.parse(day) + 86400000));
  return {day, name, renamed, earlier:earlier.office.id, later:later.office.id,
    example:nextDay <= later.state.periods[0].last ? nextDay : null};
}

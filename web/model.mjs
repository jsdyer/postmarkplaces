// A partial date is an interval. Either neighbouring name may fit
// during the change month or year. An exact change day uses the new name.
function stateAt(office, date) {
  const partial = value => Boolean(value && value.length < 10 && date.startsWith(value));
  if (office.closed && date >= office.closed && !partial(office.closed)) return null;
  const possible = office.names.filter((row, i) => {
    const next = office.names[i+1]?.from;
    return (!row.from || row.from <= date) && (!next || date < next || partial(next));
  });
  if (!possible.length) return null;
  const names = possible.map(row => row.name);
  const start = possible[0].from;
  const uncertain = names.length > 1 || partial(office.closed) || partial(start)
    || (!start && date < (office.documentedBy || office.before));
  return {name:names.join(' or '), names, uncertain};
}
const normalize = value => value.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f’‘'.]/g, "");
export function matches(offices, query, date, area) {
  const text = normalize(query.trim());
  return offices.flatMap(office => {
    if (area !== 'All areas' && area !== office.region) return [];
    const state = date ? stateAt(office, date) : null;
    if (date && (!state || !state.names.some(name => normalize(name).includes(text)))) return [];
    if (!date && !office.names.some(n => normalize(n.name).includes(text))) return [];
    return [{office, state}];
  });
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

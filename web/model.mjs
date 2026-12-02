function stateAt(office, date) {
  // A year- or month-only closure leaves dates within that period uncertain.
  const closureUncertain = office.closed?.length < 10 && date.startsWith(office.closed);
  if (office.closed && date >= office.closed && !closureUncertain) return null;
  const name = [...office.names].reverse().find(n => !n.from || n.from <= date);
  if (!name) return null;
  const uncertain = closureUncertain || (!name.from && date < (office.documentedBy || office.before)) || (name.from?.length < 10 && date.startsWith(name.from));
  return {name: name.name, uncertain};
}
const normalize = value => value.toLowerCase().replace(/[’‘']/g, "");
export function matches(offices, query, date, area) {
  const text = normalize(query.trim());
  return offices.flatMap(office => {
    if (area !== 'All areas' && area !== office.region) return [];
    const state = date ? stateAt(office, date) : null;
    if (date && (!state || !normalize(state.name).includes(text))) return [];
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

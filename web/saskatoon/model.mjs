// The build checks both directions of the Jan 1902 name changes against LAC.
const change = '1902-01-01';
export function lookup(day, mark) {
  if (!/^\d{4}-\d\d-\d\d$/.test(day) || day < '1884-10-01' || day > '1919-06-30') return null;
  const date = new Date(day + 'T00:00:00Z');
  if (!Number.isFinite(date.getTime()) || date.toISOString().slice(0, 10) !== day) return null;
  const east = day < change ? {name: 'Saskatoon', id: 11370} : {name: 'Nutana', id: 20064};
  const west = day < '1900-08-01' ? null : day < change
    ? {name: 'West Saskatoon', id: 20331} : {name: 'Saskatoon', id: 11250};
  const match = east.name === mark ? 'east' : west?.name === mark ? 'west' : null;
  return {east, west, match};
}

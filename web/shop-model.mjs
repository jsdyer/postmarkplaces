// Only known LAC IDs travel with a turn. A private lookup date never does.
export function restore(cards, search) {
  const params = new URLSearchParams(search);
  const index = cards.findIndex(c => String(c.id) === params.get('counter'));
  if (index < 0) return {index:0, pick:null};
  const pick = cards[index].options.find(id => String(id) === params.get('pick')) ?? null;
  return {index, pick};
}

export function turnLink(card, pick, peak = false) {
  const query = new URLSearchParams({counter:card.id});
  if (card.options.includes(pick)) query.set('pick',pick);
  if (peak) query.set('day','peak');
  return '?' + query + '#shopfronts';
}

const dateFormat = new Intl.DateTimeFormat('en-CA', {
  year:'numeric', month:'long', day:'numeric', timeZone:'UTC'
});
export function dayLabel(iso) {
  return dateFormat.format(new Date(iso + 'T00:00:00Z'));
}

export function matchesOn(days, iso) {
  return Object.hasOwn(days, iso) ? days[iso] : [];
}

export function byProvince(matches) {
  const groups = new Map();
  for (const record of matches) {
    const region = record[2];
    if (!groups.has(region)) groups.set(region,[]);
    groups.get(region).push(record);
  }
  return [...groups].sort(([a,x],[b,y]) => y.length - x.length || a.localeCompare(b));
}

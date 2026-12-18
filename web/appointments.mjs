const plain = text => text.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f.]/g,'').trim();

export function findEntries(data, name, year, office) {
  const needle = plain(name);
  return data.offices.filter(card => !office || card.office_id === office).map(card => ({
    card,
    entries: data.appointments.filter(row =>
      row.office_id === card.office_id && plain(row.postmaster).includes(needle) &&
      (!year || row.appointed.slice(0,4) === year))
  })).filter(group => group.entries.length);
}

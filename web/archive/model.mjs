// Pure search and chronology. Only validated numeric dates take part in calculations.
export const political = 'Dismissal, political partisanship';
export const modes = ['offices','people','time','map','routes'];
export const PAGE = 18;
export const number = n => n.toLocaleString('en-CA');
export function fold(s) {
  return String(s).normalize('NFD').replace(/\p{M}/gu,'').toLowerCase()
    .replace(/['’]/g,'').replace(/[^\p{L}\d]+/gu,' ').trim();
}
export function year(s) {
  return /^\d{4}(-\d\d(-\d\d)?)?$/.test(s) ? Number(s.slice(0,4)) : 0;
}
const byName = new Intl.Collator('en-CA',{sensitivity:'base',numeric:true});
export function makeIndex(rows) {
  const times = new Map(), offices = new Map(), openings = [];
  let first=Infinity, last=0;
  for (const [id,name,province,districts,numbers,periods,former,next,personCount] of rows) {
    const key = province+'|'+name;
    times.set(key,(times.get(key)||0)+1);
    const o = { id,name,province,districts,numbers,periods,former,next,personCount,key };
    o.terms = fold([name, numbers, ...districts, ...former.map(r=>r[0]), ...next.map(r=>r[0])].join(' '));
    o.starts = [];
    o.ends = [];
    for (const [a,b] of periods) {
      if (year(a)) {
        o.starts.push(a);
        first = Math.min(first,year(a));
        last = Math.max(last,year(a));
        openings.push({office:o, date:a, decade:String(year(a)-year(a)%10)});
      }
      if (year(b)) {
        o.ends.push(b);
        last = Math.max(last,year(b));
      }
    }
    o.starts.sort(); o.ends.sort();
    offices.set(id,o);
  }
  const list = [...offices.values()].sort((a,b)=>byName.compare(a.name,b.name)||a.id-b.id);
  for (const o of list) o.duplicates = times.get(o.key);
  openings.sort((a,b)=>a.date.localeCompare(b.date)||a.office.id-b.office.id);
  return {list,offices,openings,first,last};
}

// Link reviewed rows by office and their original position. Other invalid
// dates also use [check source]. Never replace the dates used by evidence().
export function attachReviews(index, rows, expected) {
  if (!Array.isArray(rows) || rows.length !== expected) throw Error('Unexpected date review count');
  const groups = new Map();
  for (const [id, row, position, opening, closing] of rows) {
    const pair = index.offices.get(id)?.periods[position];
    const list = groups.get(id) || [];
    const n = Math.min(opening.length, closing.length);
    if (!pair || pair[0] !== '[check source]' || pair[1] !== '[check source]' ||
        !year(opening) || !year(closing) || opening.slice(0,n) <= closing.slice(0,n) ||
        list.some(item=>item.position===position)) throw Error('Unmatched date review');
    list.push({row,position,opening,closing});
    groups.set(id,list);
  }
  for (const [id, list] of groups)
    index.offices.get(id).reviews = list.sort((a,b)=>a.closing.localeCompare(b.closing));
}

export function displayedPeriods(office) {
  return office.reviews ? office.periods.filter((_,i)=>!office.reviews.some(r=>r.position===i)) : office.periods;
}

// Count a day once per flagged row, but let the reader inspect every match.
// A partial date can never be a same-day match, even to another partial date.
export function dateMatches(office, people) {
  const onDay = (date, column) => date.length===10
    ? people.filter(person=>person[1]===office.id && person[column]===date) : null;
  return (office.reviews || []).map(r=>({...r,
    vacancies:onDay(r.closing,4), appointments:onDay(r.opening,3)}));
}

// An end date alone supports its own year. It doesn't fill in dates before it.
export function evidence(o,y) {
  let possible = false;
  for (const [a,b] of o.periods) {
    const start=year(a), end=year(b);
    if (start===y || end===y || (start && start<y && y<end)) return 'dated';
    if (start && start<y && !b) possible = true;
  }
  return possible ? 'possible' : '';
}

export function mapData(index, province, decade) {
  const counts={}, decades={}, rows=[];
  for(let d=Math.floor(index.first/10)*10; d<=year(index.openings.at(-1).date); d+=10) decades[d]=0;
  for (const entry of index.openings) {
    const code = entry.office.province;
    const inArea = !province || code===province;
    if (inArea) decades[entry.decade]++;
    if (!decade || entry.decade===decade) {
      counts[code]=(counts[code]||0)+1;
      if (inArea) rows.push(entry);
    }
  }
  const area = index.list.filter(o=>!province||o.province===province);
  return {counts,decades,rows,missing:area.filter(o=>!o.starts.length).length, offices:area.length};
}

export function preparePeople(groups) {
  return groups.flat().sort((a,b)=>a[0]-b[0]).map(person=>({person, terms:fold(person[2])}));
}

export function search(index, s, people=[], notes=[]) {
  const {province,mode,cause,category,year:y,uncertain,when,note,sort}=s;
  const query = fold(s.q || ''), words = query.split(' ');
  const matches = text => words.every(word=>text.includes(word));
  const area = o => !province || o.province===province;
  let rows=[];
  if (mode==='people') {
    for (const {person,terms} of people) {
      if (cause && cause!==person[5]) continue;
      if (y && year(person[when==='vacancy'?4:3])!==+y) continue;
      if (query && !(String(person[0])===query || matches(terms))) continue;
      const office=index.offices.get(person[1]);
      if (area(office)) rows.push({office,person});
    }
  } else if (mode==='routes') {
    for (const [line,[id,kind,text]] of notes.entries()) {
      if (kind!==note) continue;
      const office = index.offices.get(id);
      if (area(office) && (matches(fold(text)+' '+office.terms) || String(id)===query))
        rows.push({office,text,line:line+1});
    }
  } else {
    for (const o of index.list) {
      if (!area(o) || (query && String(o.id)!==query && !matches(o.terms))) continue;
      if (mode==='time') {
        const why=evidence(o,+y);
        if (why==='dated'||(why==='possible' && uncertain)) rows.push({office:o,why});
        continue;
      }
      if (category==='title' && query && fold(o.name)!==query) continue;
      if (category==='closed' && !o.ends.length) continue;
      if (category==='flagged' && !o.reviews) continue;
      if (category==='renamed' && !o.former.length && !o.next.length) continue;
      if (category==='multiple' && o.periods.length<2) continue;
      if (category==='same' && o.duplicates<2) continue;
      if (category==='undated' && o.starts.length) continue;
      rows.push({office:o});
    }
  }
  if (sort==='open' || sort==='close' || sort==='event') {
    const key=r=>sort==='open'?r.office.starts[0]:sort==='close'?r.office.ends.at(-1):
      r.person?.[when==='vacancy'?4:3];
    const date=r=>year(key(r))?key(r):'~';
    rows.sort((a,b)=>date(a).localeCompare(date(b)));
  } else if (sort==='office') rows.sort((a,b)=>byName.compare(a.office.name,b.office.name));
  else if (query && mode==='offices') {
    const rank=({office:o})=>String(o.id)===query?0:fold(o.name)===query?1:fold(o.name).startsWith(query)?2:3;
    const groups=[[],[],[],[]];
    for(const r of rows) groups[rank(r)].push(r);
    rows=groups.flat();
  }
  return rows;
}

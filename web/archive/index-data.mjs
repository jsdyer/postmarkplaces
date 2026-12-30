import { makeIndex } from './model.mjs';
let meta;
const cache = new Map();
export async function get(file) {
  if (!cache.has(file)) {
    const url = new URL('./data/'+file+(meta ? '?v='+meta.assets[file].slice(0,12) : ''), import.meta.url);
    cache.set(file,fetch(url).then(res=>{
      if(!res.ok) throw Error('No file');
      return res.json();
    }).catch(err=>{ cache.delete(file); throw err; }));
  }
  return cache.get(file);
}
// Bound concurrent requests, and reuse personnel partitions opened from a single file.
export async function group(type, n) {
  const parts=[];
  for(let i=0;i<n;i+=4) {
    parts.push(...await Promise.all(Array.from({length:Math.min(n-i,4)},(_,j)=>get(type+'-'+(i+j)+'.json'))));
  }
  return parts;
}

// Both screens use the same office partitions, ranking and IDs. The landing
// page never needs postmaster entries or free-text notes for an office preview.
export async function loadIndex() {
  meta = await get('manifest.json');
  const groups = await group('offices', meta.officeFiles);
  const index = makeIndex(groups.flat());
  if (index.list.length !== meta.counts.csvMatched) throw Error('size');
  return {meta, index};
}

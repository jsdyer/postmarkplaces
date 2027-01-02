import {node, link, nationalLink} from './ui.mjs';
import {loadIndex} from './archive/index-data.mjs?v=review1';
import {displayedPeriods, fold, number, search} from './archive/model.mjs?v=review1';

function previewRow(office, url) {
  const a = link('', url+'&office='+office.id);
  a.append(node('strong',office.name+', '+office.province),
    node('small','Office '+office.id+' →'));
  const dates = node('div',undefined,'dates');
  const periods=displayedPeriods(office);
  for (const [start,end] of periods.slice(0,2)) {
    dates.append(node('span',start || 'Unknown'), node('span',end || 'Unknown'));
  }
  if (!office.periods.length) a.append(node('span','No period recorded'));
  else if (periods.length) {
    dates.prepend(node('small','Opening'),node('small','Closing'));
    a.append(dates);
    if (periods.length>2) a.append(node('small','See all '+periods.length+' periods →'));
  }
  if (office.reviews) a.append(node('small','Dates under review · Compare postmaster changes →'));
  return a;
}

export function officePreview(form, field, panel) {
  let pending, revision=0;
  async function update() {
    const ticket = ++revision;
    const q = field.value.trim();
    panel.hidden = form.elements.scope.value !== 'offices' || !fold(q);
    panel.replaceChildren();
    if (panel.hidden) return;
    try {
      if (!pending) {
        panel.textContent='Opening the office index…';
        pending=loadIndex().catch(error=>{ pending=undefined; throw error; });
      }
      const {index,meta}=await pending;
      if (ticket!==revision) return;
      const matches=search(index,{mode:'offices',q});
      const url=nationalLink('offices',q);
      const rows=matches.slice(0,3).map(({office})=>previewRow(office,url));
      if (!rows.length) rows.push(node('p','No match. Try a shorter name or another spelling.'));
      const label=number(matches.length)+(matches.length===1?' office':' offices');
      panel.replaceChildren(...rows,
        link((matches.length?label+' · ':'')+'Search with filters →',url),
        node('small','Library and Archives Canada · '+meta.delivered));
    } catch {
      if (ticket===revision) panel.textContent='Preview unavailable. Press Search to open the index.';
    }
  }
  field.addEventListener('input',update);
  for (const radio of form.elements.scope) radio.addEventListener('change',update);
  addEventListener('pageshow',update);
}

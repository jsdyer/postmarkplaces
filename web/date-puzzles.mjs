import {$, link, node} from './ui.mjs';

const panel = $('postgame');
const {cards, short, offices, total} = JSON.parse(panel.dataset.puzzles);
const el = name => $('stamp-' + name);
const format = value => value.toLocaleString('en-CA');
const span = days => days === 0 ? 'Same day' : days === 1 ? '1 day' : format(days) + ' days';
const office = item => './archive/#office=' + item.id;
const date = iso => new Intl.DateTimeFormat('en-US', {day:'numeric', month:'short', year:'numeric', timeZone:'UTC'})
  .format(new Date(iso)).replace(',', '');
const range = item => date(item.start) + ' – ' + date(item.end);
const question = el('title').textContent;
let card, answered;

function intervalList() {
  const filters = [[0,0,'Same day'],[1,1,'1 day'],[2,2,'2 days'],[3,7,'3–7 days']];
  filters.forEach(([min,max,text])=>{
    const button = node('button',text);
    button.onclick = ()=>{
      for (const b of el('filters').children) b.setAttribute('aria-pressed', String(b === button));
      const rows = short.filter(item=>item.days >= min && item.days <= max);
      el('list').replaceChildren(...rows.map(item=>{
        const a = link(item.name + ', ' + item.region + ' →', office(item));
        a.append(node('span',range(item)));
        return a;
      }));
    };
    el('filters').append(button);
    if (min === 1) button.click();
  });
  el('method').textContent = 'Library and Archives Canada · RG3-D-3. We compared ' + format(total) +
    ' pairs with full dates across ' + format(offices) + ' office cards. Each gap counts calendar days between the two entries. Service hours are unknown.';
}

function show(answer, pick) {
  answered = answer;
  panel.hidden = false;
  panel.classList.toggle('stamped', answer);
  el('count').textContent = (cards.indexOf(card) + 1) + ' / ' + cards.length;
  el('place').textContent = card.name + ', ' + card.region;
  el('title').textContent = answer ? (card.days === 0 ? 'The same date twice!' : span(card.days) + ' apart') : question;
  el('start').textContent = date(card.start);
  el('start').dateTime = card.start;
  el('end').textContent = answer ? date(card.end) : '?';
  if (answer) el('end').dateTime = card.end;
  else el('end').removeAttribute('datetime');
  el('picks').hidden = answer;
  el('after').hidden = !answer;
  el('copy').textContent = answer ? 'Copy result' : 'Copy challenge';
  el('card').href = office(card);
  el('pairs').open = el('short').open = false;
  el('pair-title').textContent = card.pairs.length === 1 ? 'See this pair on the record' : 'See all ' + card.pairs.length + ' pairs on this card';
  el('rows').replaceChildren(...card.pairs.map(item=>{
    const pair = node('p', range(item), item.start === card.start ? 'current' : '');
    pair.append(node('strong', span(item.days)));
    return pair;
  }), link('Read the original catalogue entry ↗','https://recherche-collection-search.bac-lac.gc.ca/eng/Home/Record?app=posoffposmas&IdNumber='+card.id));
  if (answer) {
    const verdict = pick === undefined ? '' : pick === card.days ? 'Correct! ' : 'You chose ' + span(pick).toLowerCase() + '. ';
    const count = card.matches === 1 ? 'Just 1 pair has' : format(card.matches) + ' pairs have';
    el('result').textContent = verdict + count + ' this gap. The dates don’t tell us the hours of service.';
  } else {
    el('result').textContent = '';
    el('picks').replaceChildren(...card.choices.map(n=>{
      const button = node('button', span(n));
      button.onclick = ()=>turn(card, true, n);
      return button;
    }));
  }
}

function turn(next, answer, pick) {
  card = next;
  history.replaceState(null, '', location.pathname + '#stamp=' + card.key + '&view=' + (answer ? 'answer' : 'play'));
  show(answer, pick);
  el('title').focus({preventScroll:true});
  window.scrollTo(0,0);
}
function restore() {
  const params = new URLSearchParams(location.hash.slice(1));
  card = cards.find(row=>row.key === params.get('stamp'));
  if (!card) {
    panel.hidden = true;
    return;
  }
  show(params.get('view') === 'answer');
  window.scrollTo(0,0);
}
el('next').onclick = ()=>turn(cards[(cards.indexOf(card)+1)%cards.length],false);
el('reset').onclick = ()=>turn(card,false);
el('copy').onclick = async ()=>{
  const url = new URL(location.pathname,location.origin);
  url.hash = 'stamp=' + card.key + '&view=' + (answered ? 'answer' : 'play');
  try {
    await navigator.clipboard.writeText(url.href);
    el('copy').textContent = 'Link copied';
  } catch {
    window.prompt('Copy this link',url.href);
  }
};
el('open').hidden = false;
el('open').onclick = event=>{
  if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
  event.preventDefault();
  history.pushState(null, '', el('open').href);
  restore();
  el('title').focus({preventScroll:true});
};
window.addEventListener('hashchange',restore);
intervalList();
restore();

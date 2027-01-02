import { $, node, link } from '../ui.mjs';
import { get, group, loadIndex } from './index-data.mjs?v=review1';
import { modes, number, PAGE, mapData, preparePeople, search, political, year, displayedPeriods } from './model.mjs?v=review1';
import { renderRecord } from './record.mjs?v=review1';
import { renderMap } from './map.mjs';

let meta, index, people, notes, state={}, version=0, timer;
function focus(el) {
  el.focus({preventScroll:true});
  el.scrollIntoView({block:'start'});
}
const oneOf=(value,keys,fallback='')=>keys.includes(value)?value:fallback;
const validYear=(v,lo,hi)=>/^\d{4}$/.test(v) && +v>=lo && +v<=hi ? String(v) : '';
function normalise(s) {
  const mode=oneOf(s.mode,modes,'offices');
  const v={mode, province:oneOf(s.province,Object.keys(meta.provinces)),page:Math.min(100000,Math.max(1,parseInt(s.page,10)||1))};
  if (mode!=='map') {
    v.q=String(s.q||'').slice(0,120);
    v.sort=oneOf(s.sort,['open','close','office',...(mode==='people'?['event']:[])]);
  }
  if(mode==='offices') v.category=oneOf(s.category,['title','same','closed','multiple','renamed','undated','flagged']);
  if(mode==='time') {
    v.year=validYear(s.year,index.first,index.last)||'1911';
    v.uncertain=s.uncertain==='1'||s.uncertain===true;
  }
  if(mode==='people') {
    v.cause=oneOf(s.cause,Object.keys(meta.causes));
    v.year=validYear(s.year,1750,2019);
    v.when=oneOf(s.when,['vacancy'],'appointment');
  }
  if(mode==='routes') v.note=oneOf(s.note,['location','premises'],'route');
  if(mode==='map') {
    const d=String(s.decade||'');
    v.decade=/^\d{3}0$/.test(d) && +d>=Math.floor(index.first/10)*10 && +d<=year(index.openings.at(-1).date) ? d : '';
  }
  if(s.office) {
    v.office=Number(s.office);
    if(s.line && +s.line>0) v.line=+s.line;
    if (s.entry && Number.isSafeInteger(+s.entry)) v.entry=+s.entry;
  }
  return v;
}
function address(s) {
  const params=new URLSearchParams();
  for(const [key,value] of Object.entries(s)) {
    if (!value || (key==='page'&&value===1) || (key==='when'&&value==='appointment')) continue;
    params.set(key,value===true?'1':value);
  }
  return '#'+params;
}
function visit(s, target='', push=false) {
  clearTimeout(timer);timer=undefined;
  state=normalise(s);
  const hash=address(state);
  if (hash!==location.hash) history[push?'pushState':'replaceState'](null,'',hash);
  display(target);
}
function change(values,target='',push=false) {
  visit({...state,page:1,office:null,entry:null,line:null,...values},target,push);
}
function action(text,handler,cls='') {
  const el=node('button',text,cls);
  el.type='button';
  el.addEventListener('click',handler);
  return el;
}
function examples(items) {
  const box=$('examples');
  box.replaceChildren(node('span','Try'));
  for (const [label,params] of items) box.append(link(label,address(params)));
}
function showControls(s) {
  const {mode}=s;
  $('desk').hidden=false;
  const filters=$('office-filters'), tips=$('tips');
  const filterNames=[s.province, s.category && $('category').querySelector('option[value="'+s.category+'"]').text].filter(Boolean);
  filters.querySelector('summary').textContent=filterNames.length ? 'Filters · '+filterNames.join(' · ') : 'Filters';
  if (mode!=='offices' || filterNames.length) filters.open=true;
  if (tips.dataset.mode!==mode) {
    tips.open=mode!=='offices';
    tips.dataset.mode=mode;
  }
  $('inputs').hidden=mode==='map';
  $('apply').hidden=mode==='map';
  $('share-status').textContent='';
  $('url').hidden=true;
  for (const el of document.querySelectorAll('[data-show]')) {
    el.hidden=el.dataset.show!==mode;
    for(const control of el.querySelectorAll('input,select')) control.disabled=el.hidden;
  }
  for(const a of $('modes').children) {
    if(a.dataset.mode===mode) a.setAttribute('aria-current','page');
    else a.removeAttribute('aria-current');
  }
  for(const key of ['q','province','category','cause','when','note']) {
    const value=s[key]||'';
    if($(key).value!==value) $(key).value=value;
  }
  $('eventYear').value=mode==='people'?s.year:'';
  $('keyword').textContent=mode==='people'?'Name or personnel entry ID':
      mode==='routes'?'Text, place or office ID':'Office, related name, district or ID';
  $('q').placeholder=mode==='people'?'Try Mulligan':mode==='routes'?'Try Halifax':'Try Langley Prairie';
  $('sort-label').hidden=mode==='map';
  const choices=[['','Default'],['office','Office name'],['open','First opening'],['close','Last closure']];
  if(mode==='people') choices.push(['event',s.when==='vacancy'?'Vacancy date':'Appointment date']);
  $('sort').replaceChildren(...choices.map(([value,label])=>new Option(label,value)));
  $('sort').value=s.sort||'';
  if(mode==='time') {
    for (const k of ['chosenYear','slider']) $(k).value=s.year;
    $('earlier').disabled=+s.year===index.first;
    $('later').disabled=+s.year===index.last;
    $('uncertain').checked=s.uncertain;
  }
}
function context(s,map) {
  $('breakdown').hidden=true;
  const {mode}=s;
  let hint;
  if(mode==='offices') {
    if (s.category==='flagged') {
      const panel=$('breakdown');
      panel.replaceChildren(node('strong','Dates under review · Canada'),
        node('span','In 74 rows across 63 offices the closing date comes first. Both dates stay out of the totals.'),
        link('Try Aylmer East, Quebec →',address({mode,category:'flagged',office:20501})),
        link('How we checked the dates','https://coolcode.ca/lessons/#post-office-dates'));
      panel.hidden=false;
    }
    hint=s.category==='closed'?'A dated closure can be followed by a reopening. Open a record to check every period.':
      'Each result has its own archive ID. Search earlier and later names together, then check the dates on each card.';
    examples([['Two Langley Prairies',{q:'Langley Prairie',province:'BC',category:'title'}],
      ['Recorded closures',{category:'closed',sort:'close'}],['Name changes',{category:'renamed'}],
      ['Halifax in 1755',{mode:'time',q:'Halifax',province:'NS',year:1755}]]);
  } else if(mode==='time') {
    hint='Find periods touching '+s.year+', including a recorded opening or closure in that year. Possible matches have an earlier opening and no closing date. Neither establishes what name was used that year.';
    examples([['Halifax, 1755',{mode,year:1755,province:'NS',q:'Halifax'}],
      ['Confederation, 1867',{mode,year:1867}],['Langley, 1911',{mode,year:1911,q:'Langley Prairie',uncertain:true}]]);
  } else if(mode==='people') {
    hint=s.cause===political?
      'Only the exact recorded cause “Dismissal, political partisanship” is included. Other wordings are excluded. This label reports the archive’s entry and makes no independent finding about a person.':
      'Entries can repeat names or record administrative events. Choose a year to match the selected date field. A blank date or “Acting” cannot establish a year.';
    if(s.cause===political) {
      const years=new Map();
      for(const {person} of people) {
        if(person[5]!==political) continue;
        const y=year(person[4]);
        if(y) years.set(y,(years.get(y)||0)+1);
      }
      const peaks=[...years.entries()].sort((a,b)=>b[1]-a[1]||a[0]-b[0]).slice(0,4);
      const leaders=$('breakdown');
      leaders.replaceChildren(node('strong','Most entries by vacancy year · Canada'));
      for(const [y,n] of peaks) leaders.append(link(y+' ('+n+')',address({mode,year:y,when:'vacancy',cause:political})));
      leaders.hidden=false;
    }
    examples([['Trace Mulligan',{mode,q:'Mulligan'}],
      ['Political dismissals',{mode,cause:political,when:'vacancy'}],
      ['Appointments in 1911',{mode,year:1911}],['Retirements',{mode,cause:'Retirement',when:'vacancy'}]]);
  } else if(mode==='routes') {
    hint='Search selected remarks in their original wording. A route name can point to another town. It does not establish an exact path or building location.';
    examples([['Halifax railway',{mode,q:'Halifax Railway'}],['Distribution',{mode,q:'distribution'}],
      ['Township 11',{mode,note:'location',q:'Twp 11'}],['Store premises',{mode,note:'premises',q:'Store'}]]);
  } else {
    hint=number(map.missing)+' of '+number(map.offices)+' offices in this region selection have no usable opening year. Each row below represents one dated opening or reopening.';
    examples([['Show 1750s',{mode,decade:'1750'}],['Prairie growth',{mode,decade:'1910',province:'SK'}],
      ['Newfoundland',{mode,province:'NL'}]]);
  }
  $('hint').textContent=hint;
}
function preview(row,s) {
  const {office:o,person:p,why,text,date}=row;
  const card=node('article',undefined,'card');
  const heading=node('h3');
  const dest=address({...s,office:o.id,entry:p?.[0],line:row.line});
  const label = p ? p[2] : o.name;
  const a=link(label,dest);
  a.setAttribute('aria-label',label+' · '+(p?o.name+', entry '+p[0]+' · ':'')+'office '+o.id);
  heading.append(a);
  const tag=node('div',o.province+' · Office '+o.id,'tag');
  if (why==='possible') tag.append(node('span','Possible','flag'));
  else if(!p && o.reviews) tag.append(node('span','Under review','flag'));
  else if(!p && o.duplicates>1) tag.append(node('span','Shared name','flag'));
  card.append(tag,heading);
  if(p) {
    card.append(node('p',o.name+' · Entry '+p[0],'sub'),
      node('p','Appointment · '+(p[3]||'—')),node('p','Vacancy · '+(p[4]||'—')));
    if(p[5]) card.append(node('p',p[5],'annotation'));
  } else {
    if(o.districts.length) card.append(node('p',o.districts.join(' · '),'sub'));
    if(text) card.append(node('p',text,'annotation'));
    else if(date) card.append(node('p','Opening · '+date,'annotation'));
    else {
      const periods=displayedPeriods(o).map(([start,end])=>(start||'Unknown')+' → '+(end||'closure unknown'));
      if(periods.length || !o.reviews)
        card.append(node('p',periods.length ? periods.slice(0,2).join(' / ')+(periods.length>2?' + '+(periods.length-2)+' more':''):'No period recorded','dates'));
      if(o.reviews) {
        const {closing,opening}=o.reviews[0];
        card.append(node('p','Possible closure · '+closing,'dates'),
          node('p','Possible reopening · '+opening,'dates'));
        if(o.reviews.length>1) card.append(node('p','+ '+(o.reviews.length-1)+' more pairs to check','sub'));
      }
      const names=[...o.former.map(r=>'Former · '+r[0]), ...o.next.map(r=>'Subsequent · '+r[0])];
      if(names.length) card.append(node('p',names.join(' / '),'annotation'));
    }
  }
  card.append(node('span',p?'See entry & office →':o.reviews?'Compare postmaster dates →':
    o.personCount+' personnel '+(o.personCount===1?'entry':'entries')+' →','open'));
  return card;
}
function pageResults(rows,s) {
  const n=rows.length, last=Math.max(1,Math.ceil(n/PAGE)), page=Math.min(s.page,last);
  const start=(page-1)*PAGE, end=Math.min(n,start+PAGE);
  const type={offices:'office',people:'entry',map:'opening',routes:'note',time:'office'}[s.mode];
  $('resultCount').textContent=number(n)+' '+(n===1?type:type==='entry'?'entries':type+'s')+
    (s.mode==='time'?' in '+s.year:'');
  let summary=n?number(start+1)+'–'+number(end)+' of '+number(n):'Try fewer words, a different spelling or another region.';
  if(s.mode==='people' && n && s.cause) summary+=' · '+number(new Set(rows.map(r=>r.office.id)).size)+' distinct offices';
  if(s.mode==='time' && s.uncertain) summary+=' · '+number(rows.filter(r=>r.why==='possible').length)+' possible';
  if(s.category==='flagged' && n) {
    const pairs = rows.reduce((sum,r)=>sum+r.office.reviews.length,0);
    summary+=' · '+pairs+(pairs===1?' pair':' pairs')+' under review';
  }
  $('summary').textContent=summary;
  $('results').replaceChildren(...rows.slice(start,end).map(row=>preview(row,s)));
  const pager=$('pages');
  pager.replaceChildren();
  if(last>1) {
    const goto=n=>change({page:n},'results');
    const prev=action('← Previous',()=>goto(page-1)), next=action('Next →',()=>goto(page+1));
    prev.disabled=page===1; next.disabled=page===last;
    const value=node('input'); value.type='number';value.min=1;value.max=last;value.value=page;
    value.setAttribute('aria-label','Page number');
    const jump=node('form');
    jump.append(value,node('span',' of '+number(last)),node('button','Go'));
    jump.onsubmit=e=>{e.preventDefault();if(value.value) goto(+value.value);};
    pager.append(prev,jump,next);
  }
  $('matches').hidden=false;
}

async function display(target='') {
  const id=++version, s=state;
  $('loading').hidden=false;
  $('loading').textContent=s.mode==='people'&&!people?'Opening the personnel index…':'Finding records…';
  $('matches').hidden=$('record').hidden=$('error').hidden=true;
  try {
    showControls(s);
    if (index.reviewUnavailable && s.category==='flagged') throw Error('reviews');
    let results, map;
    if (s.mode==='map') {
      map=mapData(index,s.province,s.decade);
      renderMap($('map'),{...map,province:s.province,decade:s.decade,
        onProvince:province=>change({province}), onDecade:decade=>change({decade})});
      results=map.rows;
    } else {
      if(s.mode==='people'&&!people) {
        const groups=await group('people',meta.peopleFiles);
        if(id!==version) return;
        people=preparePeople(groups);
      }
      if(s.mode==='routes') notes??=await get('notes-0.json');
      if(id!==version) return;
      results=search(index,s,people,notes);
    }
    context(s,map);
    pageResults(results,s);
    if (s.office) {
      const o=index.offices.get(s.office);
      if (!o) throw Error('office');
      notes??=await get('notes-0.json');
      const rows=(await get('people-'+(o.id%meta.peopleFiles)+'.json')).filter(r=>r[1]===o.id);
      if (id!==version) return;
      if(s.entry && !rows.some(p=>p[0]===s.entry)) throw Error('entry');
      const chosen=notes[s.line-1];
      const records=notes.filter(r=>r[0]===o.id);
      if (chosen?.[0]===o.id) records.unshift(...records.splice(records.indexOf(chosen),1));
      const remarks=records.map(r=>r[2]);
      renderRecord($('record'),{...o,remarks},{people:rows,selected:s.entry,fromNote:chosen?.[0]===o.id,
        entryLink:entry=>address({...s,entry}),
        onSearch:()=>visit({mode:s.mode==='map'?'offices':s.mode},'search',true),
        onClose:()=>visit({...s,office:null,entry:null,line:null},'results'),
        onPerson:q=>visit({mode:'people',q},'search',true),
        onName:q=>visit({mode:'offices',q},'search',true)});
      $('record').hidden=false;
      focus($('record'));
    } else if(target==='results') focus($('resultCount'));
    else if(target==='search') focus($('q'));
  } catch(err) {
    if(id===version) problem(err);
  } finally {
    if(id===version) $('loading').hidden=true;
  }
}
function problem(err) {
  const invalid=['office','entry'].includes(err.message);
  const reviews=err.message==='reviews';
  $('problem').textContent=invalid?'This record ID could not be matched. Return to the national index.':
    reviews?'The comparison dates could not be loaded. Other office records are still available.':
    'The archive could not finish loading. Check your connection and retry.';
  $('error').hidden=false;
  $('loading').hidden=true;
  $('retry').textContent=invalid?'Show all offices':'Try again';
  $('retry').onclick=()=>invalid?visit({}):reviews?location.reload():index?display():start();
}
function apply(target='') {
  if(!$('filters').checkValidity()) return;
  change({q:$('q').value,province:$('province').value,category:$('category').value,
    year:state.mode==='time'?$('chosenYear').value:$('eventYear').value,uncertain:$('uncertain').checked,
    cause:$('cause').value,when:$('when').value,note:$('note').value},target);
}
function restore() {
  clearTimeout(timer);timer=undefined;
  if(location.hash==='#desk') { $('q').focus(); return; }
  if(location.hash==='#sources') {
    $('sources').open=true; $('sources').scrollIntoView(); return;
  }
  const before=state;
  state=normalise(Object.fromEntries(new URLSearchParams(location.hash.slice(1))));
  display(before.office && !state.office?'results':'');
}
async function start() {
  try {
    ({meta,index} = await loadIndex());
    $('review-warning').hidden=!index.reviewUnavailable;
    for(const [code,name] of Object.entries(meta.provinces)) $('province').add(new Option(name,code));
    for(const [cause,n] of Object.entries(meta.causes)) $('cause').add(new Option(cause+' ('+number(n)+')',cause));
    for(const key of ['slider','chosenYear']) {$(key).min=index.first;$(key).max=index.last;}
    $('eventYear').min=1750;$('eventYear').max=2019;
    $('filters').onsubmit=e=>{e.preventDefault();apply('results');};
    $('q').oninput=()=>{clearTimeout(timer);timer=setTimeout(()=>apply(),180);};
    for(const k of ['category','province','cause','when','note','uncertain','eventYear','chosenYear']) $(k).onchange=()=>apply();
    $('sort').onchange=()=>change({sort:$('sort').value});
    $('slider').oninput=()=>change({year:$('slider').value});
    $('earlier').onclick=()=>change({year:+state.year-1});
    $('later').onclick=()=>change({year:+state.year+1});
    $('clear').onclick=()=>{
      $('office-filters').open=false;
      visit({mode:state.mode});
    };
    $('share').onclick=async()=>{
      if(timer) apply();
      try {await navigator.clipboard.writeText(location.href);$('share-status').textContent='Copied';}
      catch {$('url').value=location.href;$('url').hidden=false;$('url').select();}
    };
    // Keep the current search fragment intact when jumping within the page.
    for(const link of document.querySelectorAll('a[href="#desk"],a[href="#sources"]')){
      link.onclick=event=>{
        if(event.metaKey||event.ctrlKey||event.shiftKey||event.altKey)return;
        event.preventDefault();
        if(link.hash==='#desk'){
          $('desk').scrollIntoView();
          $('q').focus({preventScroll:true});
        }else{
          $('sources').open=true;
          $('sources').scrollIntoView();
          $('sources').querySelector('summary').focus({preventScroll:true});
        }
      };
    }
    addEventListener('hashchange',restore);
    if (['#desk','#sources'].includes(location.hash)) {state=normalise({});display();}
    restore();
  } catch(err) {problem(err);}
}
start();

import {$,node,link} from './ui.mjs';
import {matches,historyLines} from './model.mjs';

export function datedName(o,date){
  const match=matches([o],'',date,'All areas')[0];
  if(match)return (match.state.uncertain?'Possible · ':'')+match.state.name;
  return o.closed && o.closed<=date?'Office closed':'Before first record';
}
export function events(records,places){
  return [...new Set(records.flatMap(r=>[...r.names.map(n=>n.from),r.closed,places[r.id]?.decision]))]
    .filter(d=>d && /^\d{4}-\d\d-\d\d$/.test(d) && d<='1981-12-31' && d>='1700-01-01').sort();
}
export function connect(offices){
  const a=$('nm-a'),b=$('nm-b'),date=$('nm-date'),year=$('nm-year');
  let data;
  const ids=['station-innes','station-prairie'];
  const office=id=>offices.find(o=>o.id===id);
  function card(key,rec,postal){
    const place=data.places[rec.id],host=$(key);
    const history=node('ul');
    for(const [when,what] of historyLines(rec)){
      const li=node('li');
      li.append(node('strong',when+' '),document.createTextNode(what));
      history.append(li);
    }
    const lines=[node('div',postal,'stamp'),node('h3','Post office'),history,
      link('Postal source ↗',rec.source),document.createTextNode(' · '),
      link('Full history','./records/offices/'+rec.id+'/'),
      node('h3',place.name+' · '+place.feature),
      node('p',(place.decision?'Decision on '+place.decision:'No decision date supplied')+' · '+place.status+'.'),
      link('BC record '+place.record+' ↗','https://apps.gov.bc.ca/pub/bcgnws/names/'+place.record+'.html'),
      document.createTextNode(' · '), link('Locate in BC Place Names','/bcplacenames/#name='+place.record)];
    if(rec.location)lines.push(node('p',rec.location));
    if(place.map)lines.push(node('p',''),link('Federal map sheet '+place.sheet+' ↗','https://publications.gc.ca/site/eng/'+place.map+'/publication.html'));
    host.replaceChildren(...lines);
  }
  function render(){
    if(!date.value||!date.validity.valid){$('nm-summary').textContent='Enter a date between 1700 and 1981.';return;}
    const pair=[office(a.value),office(b.value)],stamp=date.value;
    const [left,right]=pair.map(r=>datedName(r,stamp));
    year.value=Number(stamp.slice(0,4));
    const dates=events(pair,data.places);
    const prev=dates.filter(d=>d<stamp).at(-1),next=dates.find(d=>d>stamp);
    for(const [id,value] of [['prev',prev],['next',next]]){
      const el=$('nm-'+id);
      el.disabled=!value;el.onclick=()=>{if(value){date.value=value;render();}};
    }
    $('nm-summary').textContent=stamp+' · First history — '+left+'. Second history — '+right+'.';
    card('nm-left',pair[0],left);card('nm-right',pair[1],right);
    const hash='#names?'+new URLSearchParams({a:a.value,b:b.value,day:stamp});
    $('nm-share').href=hash;
    if(location.hash!==hash)history.replaceState(null,'',hash);
  }
  function choose(first,second,when){
    a.value=first;b.value=second;date.value=when;
    if(!date.value||!date.validity.valid)date.value='1911-05-16';
    render();
  }
  async function activate(){
    const active=location.hash==='#names'||location.hash.startsWith('#names?');
    $('finder').hidden=active;$('names').hidden=!active;
    if(!active)return;
    if(!data){
      try{
        const response=await fetch('./data/bc-places.json');
        if(!response.ok)throw Error();
        data=await response.json();
        const entries=Object.keys(data.places).filter(office);
        for(const select of [a,b])
          select.replaceChildren(...entries.map(id=>new Option(office(id).names.map(n=>n.name).join(' → '),id)));
        $('nm-note').textContent=entries.length+' reviewed links to BC Geographical Names, Province of British Columbia. Checked '+data.checked+'. When no closure appears, the last recorded name is carried forward within this view. The change buttons include dated map decisions through 1981.';
      } catch{ $('nm-summary').textContent='Could not open the BC comparison. Return to the finder and try again.';return; }
    }
    if($('names').hidden)return;
    const p=new URLSearchParams(location.hash.split('?')[1]);
    choose(...['a','b'].map((k,i)=>Object.hasOwn(data.places,p.get(k))?p.get(k):ids[i]),p.get('day')||'1911-05-16');
    $('names').scrollIntoView();
  }
  $('nm-shift').onclick=()=>choose(...ids,'1911-05-15');
  $('nm-move').onclick=()=>choose('osprey-lake','donald-station','1950-03-02');
  $('nm-swap').onclick=()=>choose(b.value,a.value,date.value);
  date.onchange=a.onchange=b.onchange=render;
  year.oninput=()=>{
    date.value=year.value+(date.value.slice(4)||'-07-01');
    if(!date.value)date.value=year.value+'-02-28';
    render();
  };
  window.addEventListener('hashchange',activate);
  activate();
}

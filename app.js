{
const $=s=>document.querySelector(s);
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const pad=n=>String(n).padStart(2,'0');
const ymd=d=>`${d.getFullYear()}-${pad(d.getMonth()+1)}-${pad(d.getDate())}`;
const pd=s=>{const [y,m,d]=String(s).split('-').map(Number);return new Date(y,(m||1)-1,d||1)};
const addDays=(s,n)=>{const d=pd(s);d.setDate(d.getDate()+n);return ymd(d)};
const addMonths=(s,n)=>{const d=pd(s),day=d.getDate();d.setDate(1);d.setMonth(d.getMonth()+n);const last=new Date(d.getFullYear(),d.getMonth()+1,0).getDate();d.setDate(Math.min(day,last));return ymd(d)};
const today=()=>ymd(new Date());
const nowHM=()=>{const d=new Date();return pad(d.getHours())+':'+pad(d.getMinutes())};
const newId=()=>Date.now().toString(36)+Math.random().toString(36).slice(2,8);
const r1=n=>Math.round((+n||0)*10)/10;
const num=v=>{const n=parseFloat(String(v??'').replace(',','.'));return isFinite(n)?n:null};
const fmt=(n,dp=0)=>Number(n||0).toLocaleString('en-AU',{maximumFractionDigits:dp});
const longDate=s=>pd(s).toLocaleDateString('en-AU',{weekday:'long',day:'numeric',month:'long'});
const shortDate=s=>pd(s).toLocaleDateString('en-AU',{weekday:'short',day:'numeric',month:'short'});
const NUT=['kcal','protein','fat','carbs','fibre','sodium','sugars','satfat'];
const MEALS=['Breakfast','Lunch','Dinner','Snacks'];
const AREAS=['CORE','FIN','HLT','HOME','FAM','ADM'];
const GOALS=[['kcal','Calories','kcal',2000],['protein','Protein','g',120],['carbs','Carbs','g',200],['fat','Fat','g',65],['fibre','Fibre','g',30],['sodium','Sodium limit','mg',2300],['sugars','Sugars limit','g',90],['weight','Goal weight','kg',null],['height','Height','cm',null],['bodyFat','Goal body fat','%',15]];
const S={goals:{},foods:new Map(),exercises:new Map(),templates:[],tasks:[],body:[],workouts:[],months:new Set(),todayE:[],dayE:[],day:today(),tab:'today',tf:'open',pick:null,live:false,curKey:''};
let db=null,unDay=null,unToday=null,todayKey='';

/* ---------- ui helpers ---------- */
let toastTimer;
function toast(msg,undo){$('#toastT').textContent=msg;const u=$('#toastU');u.hidden=!undo;u.onclick=()=>{$('#toast').hidden=true;undo&&undo()};$('#toast').hidden=false;clearTimeout(toastTimer);toastTimer=setTimeout(()=>$('#toast').hidden=true,undo?6000:3000)}
function fail(e){console.error(e);toast('That did not save. Please try again.')}
function sheet(title,html,onOpen){$('#shBody').onclick=null;$('#shTitle').textContent=title;$('#shBody').innerHTML=html;$('#overlay').hidden=false;onOpen&&onOpen($('#shBody'));const f=$('#shBody').querySelector('input,select,button');f&&f.focus()}
function closeSheet(){$('#overlay').hidden=true;$('#shBody').innerHTML=''}
$('#shClose').onclick=closeSheet;
$('#overlay').addEventListener('click',e=>{if(e.target.id==='overlay')closeSheet()});
addEventListener('keydown',e=>{if(e.key==='Escape'&&!$('#overlay').hidden)closeSheet()});
/* fields: [id,label,type,value,extra] ; type text|number|date|time|select|check|area */
function form(title,fields,onSave,extra){
  const f=fields.map(([id,lab,type,val,opt])=>{
    const full=opt?.full?' full':'';
    if(type==='select')return `<label class="${full}">${esc(lab)}<select name="${id}">${opt.options.map(o=>`<option${o==val?' selected':''}>${esc(o)}</option>`).join('')}</select></label>`;
    if(type==='check')return `<label class="${full}" style="display:flex;gap:8px;align-items:center;align-self:end;min-height:44px"><input type="checkbox" name="${id}"${val?' checked':''} style="width:22px;min-height:22px">${esc(lab)}</label>`;
    if(type==='area')return `<label class="full">${esc(lab)}<textarea name="${id}">${esc(val)}</textarea></label>`;
    const t=type==='number'?'text" inputmode="decimal':type;
    return `<label class="${full}">${esc(lab)}<input name="${id}" type="${t}" value="${esc(val??'')}"${opt?.list?` list="${opt.list}"`:''} autocomplete="off"></label>`;
  }).join('');
  sheet(title,`<form>${f}${extra?.html||''}<button class="btn full">Save</button>${extra?.del?'<button type="button" class="ghost danger full" data-del>Delete</button>':''}</form>`,b=>{
    const fm=b.querySelector('form');
    fm.onsubmit=async e=>{e.preventDefault();const v={};for(const [id,,type] of fields){const el=fm.elements[id];v[id]=type==='check'?el.checked:type==='number'?num(el.value):el.value.trim()}
      const ok=await onSave(v);if(ok!==false)closeSheet()};
    const d=fm.querySelector('[data-del]');if(d)d.onclick=async()=>{await extra.del();closeSheet()};
    extra?.after&&extra.after(fm);
  });
}
function confirmBox(title,msg,yes,onYes){sheet(title,`<p style="margin:0 0 14px">${esc(msg)}</p><div class="row"><button class="btn" id="cfY">${esc(yes)}</button><button class="ghost" id="cfN">Cancel</button></div>`,b=>{b.querySelector('#cfY').onclick=async()=>{closeSheet();await onYes()};b.querySelector('#cfN').onclick=closeSheet})}

/* ---------- routing ---------- */
const VIEWS={today:'today',food:'food',train:'train',money:'money',more:'more',tasks:'more',body:'more',data:'more',mealplan:'food',groceries:'food',bills:'more',dates:'more',assets:'more',projects:'more',import:'money',review:'money',networth:'money',shares:'money',tax:'money'};
function route(){const h=location.hash.slice(1);S.view=VIEWS[h]?h:'today';S.tab=VIEWS[S.view];for(const v in VIEWS){const el=$('#v-'+v);if(el)el.hidden=v!==S.view}document.querySelectorAll('nav.tabs a').forEach(a=>a.dataset.tab===S.tab?a.setAttribute('aria-current','page'):a.removeAttribute('aria-current'));scrollTo(0,0);for(const f of hooks.route)try{f(S.view)}catch(e){console.error(e)}}
const hooks={render:[],start:[],route:[]};
addEventListener('hashchange',route);

/* ---------- data ---------- */
const docs=s=>s.docs.map(d=>({id:d.id,...d.data()}));
function sumE(list){const t={};for(const k of NUT)t[k]=0;for(const e of list)for(const k of NUT)t[k]+=+e[k]||0;return t}
function calc(f,grams){const o={};for(const k of NUT)o[k]=r1((f.per100?.[k]||0)*grams/100);if(f.per100?.sodium!=null)o.sodium=Math.round((f.per100.sodium||0)*grams/100);return o}
const goal=k=>{const g=S.goals[k];if(g!=null&&g!=='')return +g;const d=GOALS.find(x=>x[0]===k);return d?d[3]:null};
async function ensureMonth(m){if(S.months.has(m))return;S.months.add(m);await db.doc('log/'+m).set({month:m})}
async function addEntry(e){
  const m=e.date.slice(0,7);await ensureMonth(m);const id=newId();
  const data={source:'app',...e,createdAt:new Date().toISOString()};
  await db.doc(`log/${m}/entries/${id}`).set(data);return id;
}
function defaultMeal(){const h=new Date().getHours()+new Date().getMinutes()/60;return h<10.5?'Breakfast':h<14.5?'Lunch':h<17?'Snacks':'Dinner'}

function subDay(){
  unDay?.();const m=S.day.slice(0,7);
  unDay=db.collection(`log/${m}/entries`).where('date','==',S.day).onSnapshot(s=>{S.dayE=docs(s);renderDiary()},fail);
}
function subToday(){
  const t=today();if(t===todayKey)return;todayKey=t;unToday?.();
  unToday=db.collection(`log/${t.slice(0,7)}/entries`).where('date','==',t).onSnapshot(s=>{S.todayE=docs(s);renderToday()},fail);
}
function live(){}
function subscribeAll(){
  db.doc('settings/goals').onSnapshot(s=>{S.goals=s.exists?{...s.data()}:{};renderGoals();renderAll()},fail);
  db.doc('settings/device').onSnapshot(s=>{S.device=s.exists?{...s.data()}:{};renderBackup()},fail);
  db.collection('foods').onSnapshot(s=>{live(s);S.foods=new Map(docs(s).map(f=>[f.id,f]));renderResults();renderMore()},fail);
  db.collection('exercises').onSnapshot(s=>{S.exercises=new Map(docs(s).map(f=>[f.id,f]))},fail);
  db.collection('templates').onSnapshot(s=>{S.templates=docs(s).sort((a,b)=>(a.name||'').localeCompare(b.name||''));renderTrain()},fail);
  db.collection('tasks').onSnapshot(s=>{live(s);S.tasks=docs(s);renderTasks();renderToday();renderMore()},fail);
  db.collection('body').orderBy('date','desc').limit(200).onSnapshot(s=>{S.body=docs(s);renderToday();renderBody();renderMore()},fail);
  db.collection('workouts').orderBy('date','desc').limit(60).onSnapshot(s=>{S.workouts=docs(s);renderTrain();renderToday();renderMore()},fail);
  db.collection('log').onSnapshot(s=>{for(const d of s.docs)S.months.add(d.id)},fail);
  subDay();subToday();
}
document.addEventListener('visibilitychange',()=>{if(!document.hidden&&db){subToday();renderAll()}});

/* ---------- today ---------- */
function bar(label,v,g,color,unit='g'){const p=g?Math.min(100,v/g*100):0;return `<div><div class="between small"><span style="font-weight:600">${label}</span><span class="mute"><b style="color:var(--ink)">${fmt(v)}</b> / ${fmt(g)} ${unit}</span></div><div class="bar" style="margin-top:4px"><i style="width:${p}%;background:${color}"></i></div></div>`}
function weekDays(){const t=pd(today());const dow=(t.getDay()+6)%7;const mon=addDays(today(),-dow);return [...Array(7)].map((_,i)=>addDays(mon,i))}
function weightStats(){
  const b=S.body.filter(x=>x.weight!=null).slice().sort((a,c)=>a.date<c.date?-1:1);if(!b.length)return null;
  const avgAt=i=>{const end=b[i].date,start=addDays(end,-6);const w=b.filter(x=>x.date>=start&&x.date<=end);return w.reduce((s,x)=>s+ +x.weight,0)/w.length};
  const pts=b.slice(-30).map((x,j,arr)=>avgAt(b.length-arr.length+j));
  return {latest:b[b.length-1],avg:pts[pts.length-1],first:pts[0],firstDate:b[Math.max(0,b.length-30)].date,pts};
}
function macroParts(tot,word){const gk=goal('kcal')||1,p=Math.min(1,tot.kcal/gk),C=339.3;const o={};
  o.ring=`<svg width="128" height="128" viewBox="0 0 128 128" role="img" aria-label="${fmt(tot.kcal)} of ${fmt(gk)} calories eaten"><circle cx="64" cy="64" r="54" fill="none" stroke="var(--line)" stroke-width="12"/><circle cx="64" cy="64" r="54" fill="none" stroke="var(--acc)" stroke-width="12" stroke-linecap="round" stroke-dasharray="${(p*C).toFixed(1)} ${C}" transform="rotate(-90 64 64)"/></svg><div class="in"><div class="num big">${fmt(tot.kcal)}</div><div class="tiny mute" style="margin-top:4px">of ${fmt(gk)} kcal</div></div>`;
  const left=gk-tot.kcal;
  o.macros=`<div class="small mute">${left>=0?fmt(left)+' kcal left '+word:fmt(-left)+' kcal over '+word}</div>`+bar('Protein',tot.protein,goal('protein'),'var(--prot)')+bar('Carbs',tot.carbs,goal('carbs'),'var(--carb)')+bar('Fat',tot.fat,goal('fat'),'var(--fat)');
  const fg=goal('fibre'),sg=goal('sodium'),ug=goal('sugars');
  o.tiles=`<div class="tile"><div class="tiny mute">Fibre</div><div class="num">${fmt(tot.fibre)} <span class="tiny mute">/ ${fmt(fg)} g</span></div><div class="tiny" style="color:${tot.fibre>=fg?'var(--good)':'var(--mute)'};font-weight:600">${tot.fibre>=fg?'Goal met':fmt(fg-tot.fibre)+' g to go'}</div></div>
  <div class="tile"><div class="tiny mute">Sodium</div><div class="num">${fmt(tot.sodium)}</div><div class="tiny" style="color:${tot.sodium>sg?'var(--bad)':'var(--mute)'}">of ${fmt(sg)} mg</div></div>
  <div class="tile"><div class="tiny mute">Sugars</div><div class="num">${fmt(tot.sugars)} <span class="tiny mute">/ ${fmt(ug)} g</span></div><div class="tiny" style="color:${tot.sugars>ug?'var(--bad)':'var(--warn)'};font-weight:600">${tot.sugars>ug?fmt(tot.sugars-ug)+' g over':fmt(ug-tot.sugars)+' g to limit'}</div></div>`;
return o}
function renderToday(){
  const t=today();$('#tDate').textContent=longDate(t);
  const tot=sumE(S.todayE),mp=macroParts(tot,'today');$('#ring').innerHTML=mp.ring;$('#macros').innerHTML=mp.macros;$('#tiles').innerHTML=mp.tiles;
  // training
  const wd=weekDays(),doneDates=new Set(S.workouts.filter(w=>w.status==='done').map(w=>w.date));
  const tw=S.workouts.find(w=>w.date===t&&w.status==='done'),act=S.workouts.find(w=>w.status==='active');
  let head;
  if(act)head=`<div class="between"><div><div style="font-weight:600">${esc(act.name||'Session')} · in progress</div><div class="tiny mute">${woSets(act)} sets logged</div></div><a class="btn" href="#train" style="display:inline-flex;align-items:center;text-decoration:none">Resume</a></div>`;
  else if(tw){const st=woStats(tw);head=`<div><div style="font-weight:600">${esc(tw.name||'Session')} · done</div><div class="tiny mute">${esc(tw.finishedAt?new Date(tw.finishedAt).toLocaleTimeString('en-AU',{hour:'numeric',minute:'2-digit'}):'')}</div></div><div class="grid3" style="margin-top:10px;text-align:center"><div class="card2"><div class="num" style="font-weight:700">${st.sets}</div><div class="tiny mute">sets</div></div><div class="card2"><div class="num" style="font-weight:700">${fmt(st.vol)} kg</div><div class="tiny mute">lifted</div></div><div class="card2"><div class="num" style="font-weight:700">${st.ex}</div><div class="tiny mute">exercises</div></div></div>`}
  else head=`<div class="between"><div><div style="font-weight:600">No session yet today</div><div class="tiny mute">${doneDates.size?'Last: '+esc(shortDate([...doneDates].sort().pop())):'Nothing logged yet'}</div></div><a class="ghost" href="#train" style="display:inline-flex;align-items:center;text-decoration:none;color:var(--ink)">Train</a></div>`;
  $('#tTrain').innerHTML=head+`<div class="row" style="margin-top:12px;flex-wrap:nowrap"><span class="tiny mute" style="width:70px;flex:none">This week</span><div class="week" style="flex:1">${wd.map(d=>`<span class="${doneDates.has(d)?'on':''} ${d===t?'now':''}">${'MTWTFSS'[(pd(d).getDay()+6)%7]}</span>`).join('')}</div></div>`;
  // weight
  const ws=weightStats();
  if(!ws)$('#tWeight').innerHTML=`<div class="between"><div><div class="tiny mute">Weight</div><div style="font-weight:600">No weigh-ins yet</div></div><button class="ghost" data-weigh>Log weight</button></div>`;
  else{const ch=ws.avg-ws.first,mn=Math.min(...ws.pts),mx=Math.max(...ws.pts),rg=(mx-mn)||1,n=ws.pts.length;
    const pts=ws.pts.map((v,i)=>`${n>1?(i/(n-1)*132).toFixed(1):132},${(6+(mx-v)/rg*36).toFixed(1)}`).join(' ');
    const last=pts.split(' ').pop().split(',');
    $('#tWeight').innerHTML=`<div class="between"><div><div class="tiny mute">Weight · 7-day average</div><div class="num" style="font-size:24px;font-weight:700">${fmt(ws.avg,1)} <span class="small mute">kg</span></div>${n>1?`<div class="tiny" style="color:${ch<=0?'var(--good)':'var(--warn)'};font-weight:600">${ch<=0?'−':'+'}${fmt(Math.abs(ch),1)} kg since ${esc(shortDate(ws.firstDate))}</div>`:'<div class="tiny mute">First weigh-in</div>'}</div><svg width="132" height="48" viewBox="0 0 132 48" role="img" aria-label="Weight trend, latest ${fmt(ws.avg,1)} kg">${n>1?`<polyline points="${pts}" fill="none" stroke="var(--acci)" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"/>`:''}<circle cx="${last[0]}" cy="${last[1]}" r="3.5" fill="var(--acci)"/></svg></div><div class="between" style="margin-top:8px"><span class="tiny mute">Last weigh-in ${esc(shortDate(ws.latest.date))}: ${fmt(ws.latest.weight,1)} kg</span><button class="ghost" data-weigh style="min-height:36px">Log weight</button></div>`}
  // tasks
  const due=S.tasks.filter(x=>x.status==='open'&&x.due&&x.due<=t).sort(taskSort);
  $('#tTasks').innerHTML=due.length?due.slice(0,6).map(taskRow).join('')+(due.length>6?`<div class="tiny mute">and ${due.length-6} more</div>`:''):'<div class="empty">Nothing due today.</div>';
}
document.addEventListener('click',e=>{if(e.target.closest('[data-weigh]'))weighForm()});
function weighForm(){location.hash='body';setTimeout(()=>{const w=document.querySelector('#tpF [name=weight]');if(w){w.scrollIntoView({block:'center'});w.focus()}},120)}
async function saveWeigh(date,w,bf){if(!date||w==null){toast('Add a date and a weight.');return false}
  const ex=S.body.find(b=>b.date===date);const data={...(ex||{}),date,weight:w,source:'app',updatedAt:new Date().toISOString()};delete data.id;if(bf!=null)data.bodyFat=bf;
  try{await db.doc('body/'+date).set(data);toast('Weigh-in saved')}catch(e){fail(e);return false}}
$('#fab').onclick=()=>sheet('Add',`<div class="list"><button class="ghost" data-a="food" style="justify-content:flex-start">Log food</button><button class="ghost" data-a="weigh">Log weight</button><button class="ghost" data-a="train">Start or resume a workout</button><button class="ghost" data-a="task">Add a task</button><button class="ghost" data-a="claude">Paste from Claude</button></div>`,b=>b.onclick=e=>{const a=e.target.closest('[data-a]')?.dataset.a;if(!a)return;closeSheet();if(a==='weigh')weighForm();else if(a==='food'){S.day=today();subDay();location.hash='food';setTimeout(()=>$('#fSearch').focus(),50)}else if(a==='train')location.hash='train';else if(a==='claude'){location.hash='more';setTimeout(()=>$('#cPaste').focus(),50)}else{location.hash='tasks';setTimeout(()=>$('#tkTitle').focus(),50)}});

/* ---------- food ---------- */
$('#fMeal').innerHTML=MEALS.map(m=>`<option>${m}</option>`).join('');$('#fMeal').value=defaultMeal();
function renderDiary(){
  const t=today();$('#dTitle').textContent=S.day===t?'Today':S.day===addDays(t,-1)?'Yesterday':shortDate(S.day);
  const tot=sumE(S.dayE);
  const mp=macroParts(tot,S.day===t?'today':'that day');$('#dTotals').innerHTML=`<div class="card row" style="gap:16px;flex-wrap:nowrap"><div class="ring">${mp.ring}</div><div style="flex:1;display:flex;flex-direction:column;gap:10px">${mp.macros}</div></div><div class="grid3" style="margin-bottom:12px">${mp.tiles}</div>`;
  const by={};for(const m of MEALS)by[m]=[];for(const e of S.dayE.slice().sort((a,b)=>(a.time||'').localeCompare(b.time||'')))(by[MEALS.includes(e.meal)?e.meal:'Snacks']).push(e);
  $('#diary').innerHTML=S.dayE.length?MEALS.filter(m=>by[m].length).map(m=>`<div class="meal"><h3><span>${m}</span><span>${fmt(sumE(by[m]).kcal)} kcal</span></h3><div class="list">${by[m].map(e=>`<div class="item"><div class="grow"><div style="font-weight:600;font-size:15px">${esc(e.name)} ${e.source==='claude'?'<span class="tag claude">Claude</span>':''}</div><div class="tiny mute">${e.unit==='serve'?esc(fmt(e.qty,2))+' serve'+(e.qty==1?'':'s')+(e.grams?' · '+fmt(e.grams)+' g':''):e.grams?fmt(e.grams)+' g':''} ${e.time?'· '+esc(e.time):''} · P ${fmt(e.protein)} C ${fmt(e.carbs)} F ${fmt(e.fat)}</div><select class="msel" data-meal="${esc(e.id)}" aria-label="Meal for ${esc(e.name)}">${MEALS.map(x=>`<option${x===(MEALS.includes(e.meal)?e.meal:'Snacks')?' selected':''}>${x}</option>`).join('')}</select></div><div class="num" style="font-weight:700">${fmt(e.kcal)}</div><button class="x" data-delentry="${esc(e.id)}" aria-label="Remove ${esc(e.name)}">×</button></div>`).join('')}</div></div>`).join(''):`<div class="empty">Nothing logged for ${S.day===t?'today':'this day'} yet.</div>`;
}
$('#diary').addEventListener('click',async e=>{const b=e.target.closest('[data-delentry]');if(!b)return;const en=S.dayE.find(x=>x.id===b.dataset.delentry);if(!en)return;const {id,...data}=en;const path=`log/${en.date.slice(0,7)}/entries/${id}`;
  try{await db.doc(path).delete();toast('Removed '+en.name,async()=>{try{await db.doc(path).set(data)}catch(err){fail(err)}})}catch(err){fail(err)}});
$('#diary').addEventListener('change',async e=>{const sl=e.target.closest('[data-meal]');if(!sl)return;const en=S.dayE.find(x=>x.id===sl.dataset.meal);if(!en||en.meal===sl.value)return;const {id,...data}=en;const old=en.meal;
  try{await db.doc(`log/${en.date.slice(0,7)}/entries/${id}`).set({...data,meal:sl.value,updatedAt:new Date().toISOString()});toast(`${en.name} moved to ${sl.value.toLowerCase()}`)}catch(err){fail(err);sl.value=old}});
$('#dPrev').onclick=()=>{S.day=addDays(S.day,-1);subDay();renderDiary()};
$('#dNext').onclick=()=>{S.day=addDays(S.day,1);subDay();renderDiary()};
function foodLine(f){const p=f.per100||{};return f.serveG?`${fmt(p.kcal*f.serveG/100)} kcal per ${esc(f.serveName||'serve')} (${fmt(f.serveG)} g)`:`${fmt(p.kcal)} kcal per 100 g`}
function renderResults(){
  const q=$('#fSearch').value.trim().toLowerCase();if(!q){$('#fResults').innerHTML='';return}
  let list=[...S.foods.values()].filter(f=>!f.archived);
  if(q){const w=q.split(/\s+/);list=list.filter(f=>{const h=((f.name||'')+' '+(f.brand||'')).toLowerCase();return w.every(x=>h.includes(x))})}
  list.sort((a,b)=>(b.lastUsed||'').localeCompare(a.lastUsed||'')||(a.name||'').localeCompare(b.name||''));
  const lab=q?'':(list.length?'<div class="tiny mute">Recent and saved foods</div>':'<div class="empty">No saved foods yet. Add one with New food, or use Quick calories.</div>');
  $('#fResults').innerHTML=lab+list.slice(0,8).map(f=>`<button data-food="${esc(f.id)}"><div style="font-weight:600;font-size:15px">${esc(f.name)}${f.brand?` <span class="mute" style="font-weight:400">· ${esc(f.brand)}</span>`:''}</div><div class="tiny mute">${foodLine(f)}</div></button>`).join('')+(q&&!list.length?'<div class="empty">No match. Try New food or Quick calories.</div>':'');
}
$('#fSearch').addEventListener('input',()=>{S.pick=null;$('#fPick').hidden=true;renderResults()});
$('#fResults').addEventListener('click',e=>{const b=e.target.closest('[data-food]');if(!b)return;pickFood(b.dataset.food)});
function pickFood(id){const f=S.foods.get(id);if(!f)return;S.pick=id;$('#fPickName').textContent=f.name+(f.brand?' · '+f.brand:'');
  if(f.serveG){$('#fUnit').value='serve';$('#fQty').value=f.lastQty&&f.lastUnit==='serve'?f.lastQty:1}else{$('#fUnit').value='g';$('#fQty').value=f.lastUnit==='g'&&f.lastQty?f.lastQty:100}
  $('#fUnit').options[1].disabled=!f.serveG;$('#fPick').hidden=false;$('#fSearch').value='';renderResults();preview();$('#fQty').focus();$('#fQty').select()}
function pickedGrams(){const f=S.foods.get(S.pick);const q=num($('#fQty').value);if(!f||q==null||q<=0)return null;return $('#fUnit').value==='serve'?q*(f.serveG||0):q}
function preview(){const f=S.foods.get(S.pick);const g=pickedGrams();if(!f||!g){$('#fPreview').textContent='';return}const n=calc(f,g);$('#fPreview').textContent=`${fmt(g)} g · ${fmt(n.kcal)} kcal · P ${fmt(n.protein,1)} C ${fmt(n.carbs,1)} F ${fmt(n.fat,1)} · fibre ${fmt(n.fibre,1)} g`}
$('#fQty').addEventListener('input',preview);$('#fUnit').addEventListener('change',preview);
$('#fAdd').onclick=async()=>{const f=S.foods.get(S.pick);const g=pickedGrams();if(!f||!g){toast('Enter an amount.');return}
  const unit=$('#fUnit').value,qty=num($('#fQty').value);
  try{await addEntry({date:S.day,time:S.day===today()?nowHM():'12:00',meal:$('#fMeal').value,foodId:f.id,name:f.name,qty:unit==='serve'?qty:g,unit,grams:r1(g),...calc(f,g)});
    S.pick=null;$('#fPick').hidden=true;toast(`Added ${f.name}`);
    db.doc('foods/'+f.id).update({lastUsed:new Date().toISOString(),lastQty:qty,lastUnit:unit}).catch(()=>{});
  }catch(e){fail(e)}};
$('#fQuick').onclick=()=>form('Quick calories',[['name','What was it?','text','',{full:true}],['kcal','Calories','number',''],['protein','Protein g','number',''],['carbs','Carbs g','number',''],['fat','Fat g','number',''],['meal','Meal','select',$('#fMeal').value,{options:MEALS}]],async v=>{
  if(v.kcal==null){toast('Add the calories.');return false}const e={date:S.day,time:S.day===today()?nowHM():'12:00',meal:v.meal,name:v.name||'Quick calories',qty:1,unit:'entry',grams:0};for(const k of NUT)e[k]=0;Object.assign(e,{kcal:v.kcal,protein:v.protein||0,carbs:v.carbs||0,fat:v.fat||0});
  try{await addEntry(e);toast('Added')}catch(err){fail(err);return false}});
const FOODF=[['name','Name','text','',{full:true}],['brand','Brand','text',''],['serveName','Serve name (e.g. slice)','text',''],['serveG','Grams per serve','number',''],['kcal','kcal per 100 g','number',''],['protein','Protein per 100 g','number',''],['carbs','Carbs per 100 g','number',''],['fat','Fat per 100 g','number',''],['fibre','Fibre per 100 g','number',''],['sugars','Sugars per 100 g','number',''],['satfat','Sat fat per 100 g','number',''],['sodium','Sodium mg per 100 g','number',''],['notes','Notes','area','']];
function foodForm(f){const p=f?.per100||{};const fields=FOODF.map(x=>{const c=[...x];c[3]=f?(NUT.includes(c[0])?p[c[0]]??'':f[c[0]]??''):'';return c});
  form(f?'Edit food':'New food',fields,async v=>{if(!v.name||v.kcal==null){toast('Add a name and kcal per 100 g.');return false}
    const per100={};for(const k of NUT)per100[k]=v[k]||0;const data={...(f||{}),name:v.name,brand:v.brand,serveName:v.serveName,serveG:v.serveG||0,notes:v.notes,per100,kind:f?.kind||'food',updatedAt:new Date().toISOString()};delete data.id;
    if(!f){data.createdAt=data.updatedAt;data.source='app'}
    const id=f?.id||newId();try{await db.doc('foods/'+id).set(data);toast(f?'Food updated':'Food saved');if(!f)setTimeout(()=>pickFood(id),300)}catch(e){fail(e);return false}},
    f?{del:async()=>{try{await db.doc('foods/'+f.id).update({archived:true});toast('Food hidden from search',()=>db.doc('foods/'+f.id).update({archived:false}).catch(fail))}catch(e){fail(e)}}}:null)}
$('#fNew').onclick=()=>foodForm(null);
$('#fLib').onclick=()=>{const list=[...S.foods.values()].filter(f=>!f.archived).sort((a,b)=>(a.name||'').localeCompare(b.name||''));
  sheet(`Foods library (${list.length})`,`<input type="search" id="libQ" placeholder="Filter" aria-label="Filter foods"><div class="res" id="libR"></div>`,b=>{const draw=()=>{const q=b.querySelector('#libQ').value.toLowerCase();b.querySelector('#libR').innerHTML=list.filter(f=>((f.name||'')+' '+(f.brand||'')).toLowerCase().includes(q)).slice(0,100).map(f=>`<button data-ed="${esc(f.id)}"><div style="font-weight:600">${esc(f.name)}${f.brand?' <span class="mute" style="font-weight:400">· '+esc(f.brand)+'</span>':''}</div><div class="tiny mute">${foodLine(f)}</div></button>`).join('')||'<div class="empty">No foods.</div>'};draw();b.querySelector('#libQ').oninput=draw;b.querySelector('#libR').onclick=e=>{const x=e.target.closest('[data-ed]');if(x)foodForm(S.foods.get(x.dataset.ed))}})};

/* ---------- train ---------- */
const woSets=w=>(w.items||[]).reduce((s,i)=>s+(i.done||[]).length,0);
function woStats(w){let sets=0,vol=0,ex=0;for(const i of w.items||[]){const d=i.done||[];if(d.length)ex++;sets+=d.length;if((i.unit||'reps')==='reps')for(const s of d)vol+=(+s.reps||0)*(+s.kg||0)}return{sets,vol,ex}}
const active=()=>S.workouts.find(w=>w.status==='active');
function lastTime(exId,name,beforeId){for(const w of S.workouts){if(w.id===beforeId||w.status!=='done')continue;const it=(w.items||[]).find(i=>(exId&&i.exId===exId)||(i.name||'').toLowerCase()===(name||'').toLowerCase());if(it&&(it.done||[]).length)return{date:w.date,sets:it.done}}return null}
const unitWord=u=>u==='sec'?'sec':u==='min'?'min':'reps';
function target(i){const r=i.min&&i.max&&i.min!=i.max?`${i.min}–${i.max}`:(i.max||i.min||'');return `${i.sets||'?'} × ${r} ${unitWord(i.unit)}${i.rest?` · rest ${i.rest} s`:''}${i.kg?` · ${fmt(i.kg,1)} kg`:''}`}
let tick=null,restEnd=0,restLen=0;
function startTicker(){if(tick)return;tick=setInterval(()=>{const a=active();if(!a){$('#elapsed').textContent='';}else{const s=Math.max(0,Math.floor((Date.now()-new Date(a.startedAt).getTime())/1000));$('#elapsed').textContent=`${Math.floor(s/60)}:${pad(s%60)}`}
  if(restEnd){const left=Math.ceil((restEnd-Date.now())/1000);if(left<=0){restEnd=0;$('#rest').hidden=true;toast('Rest done')}else{$('#restT').textContent=`${Math.floor(left/60)}:${pad(left%60)}`;$('#restBar').style.width=(100-left/restLen*100)+'%'}}},1000)}
$('#restSkip').onclick=()=>{restEnd=0;$('#rest').hidden=true};
function renderTrain(){
  const a=active();$('#trIdle').hidden=!!a;$('#trActive').hidden=!a;
  if(a){startTicker();$('#trTitle').textContent=a.name||'Session';$('#trSub').textContent='In progress · '+shortDate(a.date);renderWorkout(a)}
  else{$('#trTitle').textContent='Train';$('#trSub').textContent='Training';$('#elapsed').textContent='';
    $('#trTemplates').innerHTML=S.templates.length?S.templates.map(t=>`<div class="item"><div class="grow"><div style="font-weight:600">${esc(t.name)}</div><div class="tiny mute">${(t.items||[]).length} exercises</div></div><button class="ghost" data-tpdel="${esc(t.id)}" aria-label="Delete template ${esc(t.name)}" style="min-height:40px">Delete</button><button class="btn" data-tpl="${esc(t.id)}" style="min-height:40px">Start</button></div>`).join(''):'<div class="empty">No templates yet. Start an empty session, then save it as a template from Recent sessions.</div>';
    const wd=weekDays(),dd=new Set(S.workouts.filter(w=>w.status==='done').map(w=>w.date)),t=today();
    $('#trWeek').innerHTML=wd.map(d=>`<span class="${dd.has(d)?'on':''} ${d===t?'now':''}">${'MTWTFSS'[(pd(d).getDay()+6)%7]}</span>`).join('');
    const rec=S.workouts.filter(w=>w.status==='done').slice(0,12);
    $('#trRecent').innerHTML=rec.length?rec.map(w=>{const st=woStats(w);return `<div class="item" style="flex-wrap:wrap"><div class="grow"><div style="font-weight:600">${esc(w.name||'Session')} ${w.source==='claude'?'<span class="tag claude">Claude</span>':''}</div><div class="tiny mute">${esc(shortDate(w.date))} · ${st.sets} set${st.sets===1?'':'s'} · ${fmt(st.vol)} kg lifted</div></div><button class="ghost" data-rep="${esc(w.id)}" style="min-height:40px">Repeat</button><button class="ghost" data-mktpl="${esc(w.id)}" style="min-height:40px">Save as template</button></div>`}).join(''):'<div class="empty">No sessions yet.</div>';
  }
}
function itemsFrom(src,useLast){return (src||[]).map(i=>{const l=useLast&&i.done?.length?i.done[i.done.length-1]:null;return{exId:i.exId||'',name:i.name,unit:i.unit||'reps',sets:i.sets||(i.done?.length)||3,min:i.min||null,max:i.max||null,rest:i.rest||90,kg:l?+l.kg||0:(i.kg||0),done:[]}})}
async function startWorkout(name,items){if(active()){location.hash='train';return}
  const id=newId();try{await db.doc('workouts/'+id).set({date:today(),name:name||'Session',status:'active',startedAt:new Date().toISOString(),items,cur:0,source:'app'});location.hash='train'}catch(e){fail(e)}}
$('#trEmpty').onclick=()=>form('Empty session',[['name','Session name','text','Session',{full:true}]],v=>{startWorkout(v.name||'Session',[])});
$('#trIdle').addEventListener('click',async e=>{const b=e.target.closest('button');if(!b)return;const d=b.dataset;
  if(d.tpl){const t=S.templates.find(x=>x.id===d.tpl);if(t)startWorkout(t.name,itemsFrom(t.items,false))}
  else if(d.tpdel){const t=S.templates.find(x=>x.id===d.tpdel);confirmBox('Delete template?',`Delete the ${t?.name||''} template? Past sessions stay.`,'Delete',async()=>{try{await db.doc('templates/'+d.tpdel).delete()}catch(err){fail(err)}})}
  else if(d.rep){const w=S.workouts.find(x=>x.id===d.rep);if(w)startWorkout(w.name,itemsFrom(w.items,true))}
  else if(d.mktpl){const w=S.workouts.find(x=>x.id===d.mktpl);if(!w)return;form('Save as template',[['name','Template name','text',w.name||'Session',{full:true}]],async v=>{try{await db.doc('templates/'+newId()).set({name:v.name||w.name,items:itemsFrom(w.items,true).map(({done,...i})=>i),createdAt:new Date().toISOString()});toast('Template saved')}catch(err){fail(err);return false}})}});
function renderWorkout(a){
  const items=a.items||[],cur=Math.min(a.cur||0,Math.max(0,items.length-1)),it=items[cur];
  $('#woProg').innerHTML=items.map((i,k)=>`<i class="${(i.done||[]).length>=(i.sets||1)?'d':k===cur?'c':''}"></i>`).join('');
  $('#woLog').hidden=!it;
  if(!it){$('#woCur').innerHTML='<div class="empty">Add your first exercise to start logging sets.</div>';$('#woHint').innerHTML=''}
  else{const lt=lastTime(it.exId,it.name,a.id),ex=S.exercises.get(it.exId);
    $('#woCur').innerHTML=`<div class="eyebrow">Now · ${cur+1} of ${items.length}</div><h2 style="font-size:24px;margin-top:4px;line-height:1.15">${esc(it.name)}</h2><div class="small mute" style="margin-top:4px">Target ${esc(target(it))}${ex?.cues?' · '+esc(ex.cues):''}</div>${lt?`<div class="tiny mute" style="margin-top:4px">Last time (${esc(shortDate(lt.date))}): ${lt.sets.map(s=>`${fmt(s.reps,1)}${+s.kg?'×'+fmt(s.kg,1)+'kg':''}`).join(', ')}</div>`:''}
    <div>${(it.done||[]).map((s,k)=>`<div class="setrow"><span class="num mute" style="font-weight:700">${k+1}</span><span class="num" style="font-size:18px;font-weight:600">${fmt(s.reps,1)} <span class="tiny mute">${unitWord(it.unit)}</span></span><span class="num" style="font-size:18px;font-weight:600">${fmt(s.kg,1)} <span class="tiny mute">kg</span></span><button class="x" data-unset="${k}" aria-label="Remove set ${k+1}">×</button></div>`).join('')}</div>`;
    $('#repLbl').textContent=unitWord(it.unit)==='reps'?'Reps':unitWord(it.unit)==='sec'?'Seconds':'Minutes';
    const key=a.id+':'+cur+':'+(it.done||[]).length;if(key!==S.curKey){S.curKey=key;const l=(it.done||[]).slice(-1)[0];$('#wReps').value=l?l.reps:(it.max||it.min||'');$('#wKg').value=l?l.kg:(it.kg||lt?.sets?.slice(-1)[0]?.kg||0)}
    const d=it.done||[];let h='';
    if(it.max&&d.length>=(it.sets||1)&&d.every(s=>+s.reps>=+it.max)&&d.every(s=>+s.kg===+d[0].kg)&&+d[0].kg>0)h=`You hit ${it.max} ${unitWord(it.unit)} on every set at ${fmt(d[0].kg,1)} kg. Next time, try ${fmt(+d[0].kg+2.5,1)} kg.`;
    $('#woHint').innerHTML=h?`<div class="hint">${esc(h)}</div>`:'';
  }
  $('#woList').innerHTML=items.length?items.map((i,k)=>`<div class="item"><button class="grow" data-cur="${k}" style="text-align:start;min-height:40px"><div style="font-weight:600;font-size:15px">${k===cur?'▸ ':''}${esc(i.name)}</div><div class="tiny mute">${(i.done||[]).length} of ${i.sets||'?'} sets · ${esc(target(i))}</div></button><button class="x" data-up="${k}" aria-label="Move ${esc(i.name)} up" ${k?'':'disabled'}>↑</button><button class="x" data-rm="${k}" aria-label="Remove ${esc(i.name)}">×</button></div>`).join(''):'<div class="empty">No exercises yet.</div>';
}
async function saveWo(a,patch){try{await db.doc('workouts/'+a.id).update(patch)}catch(e){fail(e)}}
$('#wLog').onclick=async()=>{const a=active();if(!a)return;const items=structuredClone(a.items||[]),cur=Math.min(a.cur||0,items.length-1),it=items[cur];if(!it)return;
  const reps=num($('#wReps').value),kg=num($('#wKg').value)||0;if(reps==null||reps<=0){toast('Enter '+(unitWord(it.unit)==='reps'?'reps':'a time')+'.');return}
  it.done=[...(it.done||[]),{reps,kg,at:new Date().toISOString()}];let nc=cur;
  if(it.done.length>=(it.sets||1)){const nx=items.findIndex((x,k)=>k>cur&&(x.done||[]).length<(x.sets||1));if(nx>=0)nc=nx}
  await saveWo(a,{items,cur:nc});restLen=it.rest||90;restEnd=Date.now()+restLen*1000;$('#rest').hidden=false;$('#restT').textContent=`${Math.floor(restLen/60)}:${pad(restLen%60)}`;$('#restBar').style.width='0';startTicker()};
$('#trActive').addEventListener('click',async e=>{const b=e.target.closest('button');const a=active();if(!b||!a)return;const d=b.dataset,items=structuredClone(a.items||[]);
  if(d.cur!=null)await saveWo(a,{cur:+d.cur});
  else if(d.unset!=null){const cur=Math.min(a.cur||0,items.length-1);items[cur].done.splice(+d.unset,1);await saveWo(a,{items})}
  else if(d.rm!=null){const k=+d.rm;const nm=items[k].name;items.splice(k,1);await saveWo(a,{items,cur:Math.max(0,Math.min(a.cur||0,items.length-1))});toast('Removed '+nm,()=>saveWo(a,{items:a.items,cur:a.cur||0}))}
  else if(d.up!=null){const k=+d.up;if(k>0){[items[k-1],items[k]]=[items[k],items[k-1]];const c=a.cur||0;await saveWo(a,{items,cur:c===k?k-1:c===k-1?k:c})}}});
$('#woAdd').onclick=()=>{const names=[...S.exercises.values()].map(x=>x.name).sort();
  form('Add exercise',[['name','Exercise','text','',{full:true,list:'exl'}],['unit','Measured in','select','reps',{options:['reps','sec','min']}],['sets','Sets','number',3],['min','Target min','number',8],['max','Target max','number',12],['kg','Start kg','number',0],['rest','Rest seconds','number',90]],async v=>{
    const a=active();if(!a||!v.name){toast('Add a name.');return false}
    let ex=[...S.exercises.values()].find(x=>(x.name||'').toLowerCase()===v.name.toLowerCase());
    if(!ex){ex={id:newId(),name:v.name,unit:v.unit,source:'app',createdAt:new Date().toISOString()};const {id,...data}=ex;try{await db.doc('exercises/'+id).set(data)}catch(e){fail(e);return false}}
    const items=[...(a.items||[]),{exId:ex.id,name:ex.name,unit:v.unit||ex.unit||'reps',sets:v.sets||3,min:v.min,max:v.max,kg:v.kg||0,rest:v.rest||90,done:[]}];
    await saveWo(a,{items,cur:(a.items||[]).length&&(a.items[a.cur||0]?.done||[]).length<(a.items[a.cur||0]?.sets||1)?a.cur||0:items.length-1})},
    {html:`<datalist id="exl">${names.map(n=>`<option value="${esc(n)}"></option>`).join('')}</datalist>`,after:fm=>{fm.elements.name.addEventListener('change',()=>{const ex=[...S.exercises.values()].find(x=>(x.name||'').toLowerCase()===fm.elements.name.value.trim().toLowerCase());if(ex?.unit)fm.elements.unit.value=ex.unit})}})};
$('#woFinish').onclick=()=>{const a=active();if(!a)return;const st=woStats(a);confirmBox('Finish session?',`${st.sets} sets logged, ${fmt(st.vol)} kg lifted.`,'Finish',async()=>{await saveWo(a,{status:'done',finishedAt:new Date().toISOString()});restEnd=0;$('#rest').hidden=true;toast('Session saved')})};
$('#woDiscard').onclick=()=>{const a=active();if(!a)return;confirmBox('Discard session?','This deletes the session and its sets.','Discard',async()=>{try{await db.doc('workouts/'+a.id).delete();restEnd=0;$('#rest').hidden=true}catch(e){fail(e)}})};

/* ---------- tasks ---------- */
$('#tkArea').innerHTML='<option value="">No area</option>'+AREAS.map(a=>`<option>${a}</option>`).join('');
function taskSort(a,b){return (a.due||'9999').localeCompare(b.due||'9999')||(a.dueTime||'').localeCompare(b.dueTime||'')||(b.important?1:0)-(a.important?1:0)||(a.createdAt||'').localeCompare(b.createdAt||'')}
function taskRow(x){const t=today(),over=x.status==='open'&&x.due&&x.due<t;
  return `<div class="item ${x.status==='done'?'done':''}"><button class="tick ${x.status==='done'?'done':''}" data-tick="${esc(x.id)}" aria-label="${x.status==='done'?'Mark not done':'Mark done'}: ${esc(x.title)}">${x.status==='done'?'<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12l5 5L20 7"/></svg>':''}</button><button class="ttl" data-edit="${esc(x.id)}"><div style="font-weight:500">${esc(x.title)}</div><div class="row" style="gap:4px;margin-top:2px">${x.due?`<span class="tag ${over?'over':''}">${x.due===t?'Today':esc(shortDate(x.due))}${x.dueTime?' '+esc(x.dueTime):''}</span>`:''}${x.area?`<span class="tag">${esc(x.area)}</span>`:''}${x.important?'<span class="tag imp">Important</span>':''}${x.repeats&&x.repeats!=='No'?`<span class="tag">${esc(x.repeats)}</span>`:''}${x.source==='claude'?'<span class="tag claude">Claude</span>':''}</div></button></div>`}
function renderTasks(){const t=today(),open=S.tasks.filter(x=>x.status==='open').sort(taskSort);
  $('#tkSub').textContent=`${open.length} open · ${open.filter(x=>x.due&&x.due<t).length} overdue`;
  document.querySelectorAll('[data-tf]').forEach(b=>b.setAttribute('aria-pressed',b.dataset.tf===S.tf));
  if(S.tf==='open'){const g=[['Overdue',open.filter(x=>x.due&&x.due<t)],['Today',open.filter(x=>x.due===t)],['Upcoming',open.filter(x=>x.due&&x.due>t)],['No date',open.filter(x=>!x.due)]].filter(x=>x[1].length);
    $('#tkList').innerHTML=g.length?g.map(([n,l])=>`<div class="card"><h2 style="font-size:15px;color:var(--mute)">${n} · ${l.length}</h2><div class="list" style="margin-top:8px">${l.map(taskRow).join('')}</div></div>`).join(''):'<div class="card empty">No open tasks.</div>'}
  else{const d=S.tasks.filter(x=>x.status!=='open').sort((a,b)=>(b.doneDate||b.updatedAt||'').localeCompare(a.doneDate||a.updatedAt||'')).slice(0,50);$('#tkList').innerHTML=`<div class="card"><div class="list">${d.map(taskRow).join('')||'<div class="empty">Nothing done yet.</div>'}</div></div>`}}
document.querySelectorAll('[data-tf]').forEach(b=>b.onclick=()=>{S.tf=b.dataset.tf;renderTasks()});
$('#tkForm').onsubmit=async e=>{e.preventDefault();const title=$('#tkTitle').value.trim();if(!title){$('#tkTitle').focus();return}
  const now=new Date().toISOString(),data={title,due:$('#tkDue').value||'',dueTime:'',area:$('#tkArea').value,important:$('#tkImp').checked,repeats:$('#tkRep').value,status:'open',notes:'',createdAt:now,updatedAt:now,source:'app'};
  try{await db.doc('tasks/'+newId()).set(data);e.target.reset();toast('Task added')}catch(err){fail(err)}};
function nextDue(d,r){return r==='Weekly'?addDays(d,7):r==='Monthly'?addMonths(d,1):r==='Quarterly'?addMonths(d,3):r==='Yearly'?addMonths(d,12):null}
async function toggleTask(id){const x=S.tasks.find(t=>t.id===id);if(!x)return;const now=new Date().toISOString();
  try{if(x.status==='open'){await db.doc('tasks/'+id).update({status:'done',doneDate:today(),updatedAt:now});
      let nid=null;const nd=x.due&&nextDue(x.due,x.repeats);if(nd){nid=newId();const {id:_,...c}=x;await db.doc('tasks/'+nid).set({...c,due:nd,status:'open',doneDate:'',createdAt:now,updatedAt:now,repeatOf:x.repeatOf||x.id})}
      toast('Done: '+x.title+(nd?` · next ${shortDate(nd)}`:''),async()=>{await db.doc('tasks/'+id).update({status:'open',doneDate:'',updatedAt:new Date().toISOString()});if(nid)await db.doc('tasks/'+nid).delete()})}
    else await db.doc('tasks/'+id).update({status:'open',doneDate:'',updatedAt:now})}catch(e){fail(e)}}
function editTask(id){const x=S.tasks.find(t=>t.id===id);if(!x)return;
  form('Edit task',[['title','Task','text',x.title,{full:true}],['due','Due date','date',x.due||''],['dueTime','Time','time',x.dueTime||''],['area','Area','select',x.area||'',{options:['',...AREAS]}],['repeats','Repeats','select',x.repeats||'No',{options:['No','Weekly','Monthly','Quarterly','Yearly']}],['status','Status','select',x.status,{options:['open','done','cancelled']}],['important','Important','check',!!x.important],['notes','Notes','area',x.notes||'']],async v=>{
    if(!v.title){toast('A task needs a name.');return false}try{await db.doc('tasks/'+id).update({...v,updatedAt:new Date().toISOString(),...(v.status!=='open'&&!x.doneDate?{doneDate:today()}:{})})}catch(e){fail(e);return false}},
    {del:async()=>{const {id:_,...data}=x;try{await db.doc('tasks/'+id).delete();toast('Task deleted',()=>db.doc('tasks/'+id).set(data).catch(fail))}catch(e){fail(e)}}})}
document.addEventListener('click',e=>{const t=e.target.closest('[data-tick]');if(t){toggleTask(t.dataset.tick);return}const ed=e.target.closest('[data-edit]');if(ed)editTask(ed.dataset.edit)});

/* ---------- more ---------- */
if($('#bDate'))$('#bDate').value=today();
if($('#bForm'))$('#bForm').onsubmit=async e=>{e.preventDefault();const ok=await saveWeigh($('#bDate').value,num($('#bKg').value),num($('#bBf').value));if(ok!==false){$('#bKg').value='';$('#bBf').value=''}};
function renderBody(){$('#bList').innerHTML=S.body.slice(0,8).map(b=>`<div class="item"><div class="grow"><div style="font-weight:600">${fmt(b.weight,1)} kg${b.bodyFat!=null&&b.bodyFat!==''?` · ${fmt(b.bodyFat,1)}% body fat`:''} ${b.source==='claude'?'<span class="tag claude">Claude</span>':''}</div><div class="tiny mute">${esc(shortDate(b.date))}</div></div><button class="x" data-delbody="${esc(b.id)}" aria-label="Remove weigh-in ${esc(b.date)}">×</button></div>`).join('')||'<div class="empty">No weigh-ins yet.</div>'}
$('#bList').addEventListener('click',async e=>{const b=e.target.closest('[data-delbody]');if(!b)return;const x=S.body.find(y=>y.id===b.dataset.delbody);if(!x)return;const {id,...data}=x;try{await db.doc('body/'+id).delete();toast('Weigh-in removed',()=>db.doc('body/'+id).set(data).catch(fail))}catch(err){fail(err)}});
$('#gForm').innerHTML=GOALS.map(([k,l,u])=>`<label>${l} (${u})<input name="${k}" inputmode="decimal" autocomplete="off"></label>`).join('')+'<button class="btn" style="grid-column:1/-1">Save goals</button><div class="tiny mute" style="grid-column:1/-1" id="gNote"></div>';
function renderGoals(){const f=$('#gForm');if(f.contains(document.activeElement))return;for(const [k,,,d] of GOALS)f.elements[k].value=S.goals[k]??'';for(const [k,,,d] of GOALS)f.elements[k].placeholder=d??'';$('#gNote').textContent=Object.keys(S.goals).length?'':'Showing starter values until you save your own.'}
$('#gForm').onsubmit=async e=>{e.preventDefault();const f=e.target,data={...S.goals};for(const [k] of GOALS){const v=num(f.elements[k].value);if(v==null)delete data[k];else data[k]=v}data.updatedAt=new Date().toISOString();try{await db.doc('settings/goals').set(data);document.activeElement.blur();toast('Goals saved')}catch(err){fail(err)}};
function renderMore(){$('#counts').textContent=`In this app now: ${S.foods.size} foods, ${S.tasks.filter(t=>t.status==='open').length} open tasks, ${S.body.length} weigh-ins, ${S.workouts.length} recent sessions.`}

/* ---------- backup, restore, merge ---------- */
const stampName=()=>{const d=new Date();return `${today()}-${pad(d.getHours())}${pad(d.getMinutes())}`};
function backupJSON(){const recs=db.exportAll().filter(r=>r.path!=='settings/device');return {json:JSON.stringify({app:'Life System',format:2,device:S.device?.id||'',exportedAt:new Date().toISOString(),count:recs.length,docs:recs}),n:recs.filter(r=>!r.del).length}}
function daysSince(iso){return iso?Math.floor((Date.now()-Date.parse(iso))/864e5):null}
function renderBackup(){const last=S.device?.lastBackup,d=daysSince(last);
  $('#bkStatus').innerHTML=last?`Last backup: <b>${esc(new Date(last).toLocaleString('en-AU',{weekday:'short',day:'numeric',month:'short',hour:'numeric',minute:'2-digit'}))}</b>`:'<b>No backup saved yet.</b>';
  const b=$('#banner');if(S.tab==='today'&&(d==null?S.tasks.length+S.foods.size+S.body.length>0:d>=7)){b.innerHTML=`${d==null?'You have no backup yet.':`Your last backup was ${d} days ago.`} <a href="#data" style="color:inherit;font-weight:700">Save one</a>`;b.hidden=false}else b.hidden=true;
  const a=(S.device?.pcAddr||'');if(document.activeElement!==$('#pcAddr'))$('#pcAddr').value=a;updatePcLink();
  if(document.activeElement!==$('#pcCode'))$('#pcCode').value=S.device?.pcCode||'';
  const ls=S.device?.lastPcSync;if(!$('#pcSyncMsg').dataset.busy)$('#pcSyncMsg').textContent=ls?'Last synced with this PC: '+new Date(ls).toLocaleString('en-AU',{weekday:'short',day:'numeric',month:'short',hour:'numeric',minute:'2-digit'}):'Not synced on this PC yet.'}
async function markBackup(){try{await db.doc('settings/device').set({...(S.device||{}),lastBackup:new Date().toISOString()})}catch(e){}}
$('#exp').onclick=async()=>{const m=$('#expMsg');const g=backupJSON();const name=`life-backup-${stampName()}.json`;
  try{const file=new File([g.json],name,{type:'application/json'});
    if(navigator.canShare&&navigator.canShare({files:[file]})){await navigator.share({files:[file],title:'Life System backup'});await markBackup();m.textContent=`Backup of ${g.n} items ready. If you chose Save to Files, it's in the Files app.`;return}
    const url=URL.createObjectURL(file);const a=document.createElement('a');a.href=url;a.download=name;document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),5000);await markBackup();m.textContent=`Saved ${name} (${g.n} items).`}
  catch(e){m.textContent=e?.name==='AbortError'?'Backup cancelled.':'The backup did not save. Try Copy backup instead.'}};
$('#expCopy').onclick=async()=>{const m=$('#expMsg');const g=backupJSON();try{await navigator.clipboard.writeText(g.json);await markBackup();m.textContent=`Copied ${g.n} items. Paste them into a note or file to keep.`}catch(e){m.textContent='Copy did not work here.'}};
function readBackup(text){let obj;try{obj=JSON.parse(text)}catch{return null}
  if(!obj||obj.app!=='Life System'||!Array.isArray(obj.docs))return null;
  const fallback=typeof obj.exportedAt==='string'&&!isNaN(Date.parse(obj.exportedAt))?obj.exportedAt:'2000-01-01T00:00:00.000Z';
  return obj.docs.map(d=>({path:d.path,data:d.data??null,u:d.u||fallback,del:!!d.del}))}
$('#restore').onchange=async e=>{const file=e.target.files[0];e.target.value='';if(!file)return;const m=$('#expMsg');
  const list=readBackup(await file.text());if(!list){m.textContent='That file is not a Life System backup.';return}
  confirmBox('Merge this backup?',`${file.name} holds ${list.filter(x=>!x.del).length} items. For each item, the newer version is kept, so nothing newer on this phone is overwritten.`,'Merge',async()=>{
    try{const r=await db.merge(list.filter(x=>x.path!=='settings/device'));m.textContent=`Done: ${r.added} added, ${r.updated} updated, ${r.skipped} already up to date.`}catch(err){m.textContent='The merge did not finish. Nothing was lost; try again.';console.error(err)}})};
/* PC address */
function pcUrl(){const v=($('#pcAddr').value||'').trim().replace(/^https?:\/\//i,'').replace(/\/.*$/,'');if(!v||!/^[A-Za-z0-9.\-]+(:\d{1,5})?$/.test(v))return null;return 'http://'+v+(v.includes(':')?'':':8765')+'/'}
function updatePcLink(){const u=pcUrl(),a=$('#pcOpen');if(u){a.href=u;a.removeAttribute('aria-disabled');$('#pcMsg').textContent='Opens '+u}else{a.href='#data';a.setAttribute('aria-disabled','true');$('#pcMsg').textContent='Enter the address shown by the PC setup script.'}}
$('#pcAddr').addEventListener('input',updatePcLink);
$('#pcAddr').addEventListener('change',async()=>{const v=$('#pcAddr').value.trim();try{await db.doc('settings/device').set({...(S.device||{}),pcAddr:v})}catch(e){}});

/* PC sync: the app open in Chrome or Edge on the PC talks to the receiver on the same PC */
const isPhone=/iPhone|iPad|iPod|Android/i.test(navigator.userAgent);
$('#pcSyncCard').hidden=isPhone;
async function saveDevice(patch){try{await db.doc('settings/device').set({...(S.device||{}),...patch})}catch(e){}}
$('#pcCode').addEventListener('change',()=>saveDevice({pcCode:$('#pcCode').value.trim()}));
async function pcSync(quiet){const code=($('#pcCode').value||S.device?.pcCode||'').trim();const m=$('#pcSyncMsg');
  if(!code){if(!quiet)m.textContent='Enter the sync code first.';return}
  m.dataset.busy='1';m.textContent='Syncing with this PC…';
  try{const r=await fetch('http://localhost:8765/sync?code='+encodeURIComponent(code),{method:'POST',headers:{'Content-Type':'text/plain;charset=utf-8'},body:backupJSON().json});
    const text=await r.text();if(!r.ok){let e='';try{e=JSON.parse(text).error}catch{}throw new Error(e||('The receiver said '+r.status))}
    const list=readBackup(text);if(!list)throw new Error('The receiver sent something unexpected.');
    const res=await db.merge(list.filter(x=>x.path!=='settings/device'));await saveDevice({pcCode:code,lastPcSync:new Date().toISOString(),lastBackup:new Date().toISOString()});
    m.textContent=`Synced: ${res.added} added and ${res.updated} updated here, and the master copy is up to date.`}
  catch(e){m.textContent=(e&&e.message&&!/fetch|network|load/i.test(e.message))?e.message:"Couldn't reach the receiver on this PC. Check it's running, and allow access if the browser asks about devices on your local network."}
  finally{delete m.dataset.busy}}
$('#pcSyncNow').onclick=()=>pcSync(false);

/* ---------- add from Claude ---------- */
let pasted=[];
const str=(v,n=200)=>typeof v==='string'?v.trim().slice(0,n):'';
const nn=v=>{const n=typeof v==='number'?v:num(v);return n!=null&&isFinite(n)&&n>=0&&n<1e6?n:null};
const okDate=v=>typeof v==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(v)&&!isNaN(pd(v))?v:null;
const okTime=v=>typeof v==='string'&&/^\d{2}:\d{2}$/.test(v)?v:'';
function parseClaude(text){const a=text.indexOf('{'),b=text.lastIndexOf('}');if(a<0||b<a)throw new Error('No block found. Paste the whole block Claude gave you.');
  let obj;try{obj=JSON.parse(text.slice(a,b+1).replace(/[\u201C\u201D]/g,'"').replace(/[\u2018\u2019]/g,"'"))}catch{throw new Error("That block couldn't be read. Ask Claude to send it again as a Life System block.")}
  const items=Array.isArray(obj)?obj:Array.isArray(obj.items)?obj.items:[obj];const out=[];
  for(const it of items.slice(0,200)){const t=str(it?.type,20).toLowerCase();
    if(t==='food'){const e={date:okDate(it.date)||today(),time:okTime(it.time)||nowHM(),meal:MEALS.includes(it.meal)?it.meal:defaultMeal(),name:str(it.name,120)||'Food',qty:nn(it.qty)??1,unit:['g','serve','entry'].includes(it.unit)?it.unit:(nn(it.grams)?'g':'entry'),grams:nn(it.grams)??0,notes:str(it.notes,300)};
      for(const k of NUT)e[k]=nn(it[k])??0;if(e.unit==='g')e.qty=e.grams;if(!e.kcal&&!e.protein){continue}out.push({kind:'Food',label:`${e.name} · ${fmt(e.kcal)} kcal · ${e.meal}${e.date!==today()?' · '+shortDate(e.date):''}`,data:e})}
    else if(t==='savefood'){const per={};for(const k of NUT)per[k]=nn(it.per100?.[k])??0;const f={name:str(it.name,120),brand:str(it.brand,80),serveName:str(it.serveName,40),serveG:nn(it.serveG)??0,per100:per,notes:str(it.notes,300),kind:'food'};if(!f.name)continue;out.push({kind:'Saved food',label:`${f.name} · ${fmt(per.kcal)} kcal per 100 g`,data:f})}
    else if(t==='weight'){const w={date:okDate(it.date)||today(),weight:nn(it.weight)};if(w.weight==null||w.weight<20||w.weight>400)continue;if(nn(it.bodyFat)!=null)w.bodyFat=nn(it.bodyFat);out.push({kind:'Weigh-in',label:`${fmt(w.weight,1)} kg · ${shortDate(w.date)}`,data:w})}
    else if(t==='task'){const k={title:str(it.title,200),due:okDate(it.due)||'',dueTime:okTime(it.dueTime),area:AREAS.includes(it.area)?it.area:'',important:!!it.important,repeats:['No','Weekly','Monthly','Quarterly','Yearly'].includes(it.repeats)?it.repeats:'No',notes:str(it.notes,500)};if(!k.title)continue;out.push({kind:'Task',label:k.title+(k.due?' · due '+shortDate(k.due):''),data:k})}
    else if(t==='workout'){const ex=(Array.isArray(it.items)?it.items:[]).slice(0,40).map(x=>({exId:'',name:str(x?.name,120),unit:['reps','sec','min'].includes(x?.unit)?x.unit:'reps',sets:0,min:null,max:null,kg:0,rest:90,done:(Array.isArray(x?.sets)?x.sets:[]).slice(0,30).map(z=>({reps:nn(z?.reps)??0,kg:nn(z?.kg)??0,at:''})).filter(z=>z.reps>0)})).filter(x=>x.name&&x.done.length);ex.forEach(x=>x.sets=x.done.length);
      if(!ex.length)continue;const w={date:okDate(it.date)||today(),name:str(it.name,80)||'Session',items:ex};out.push({kind:'Workout',label:`${w.name} · ${ex.reduce((s,x)=>s+x.done.length,0)} sets · ${shortDate(w.date)}`,data:w})}}
  if(!out.length)throw new Error('Nothing in that block could be added.');return out}
function renderPasted(){$('#cList').innerHTML=pasted.map((p,i)=>`<div class="item preview"><div class="grow"><div class="tiny mute">${esc(p.kind)}</div><div style="font-weight:600;font-size:15px">${esc(p.label)}</div></div><button class="x" data-cdrop="${i}" aria-label="Leave out ${esc(p.label)}">×</button></div>`).join('');$('#cAdd').hidden=!pasted.length;$('#cClear').hidden=!pasted.length;$('#cAdd').textContent=pasted.length===1?'Add it':`Add all ${pasted.length}`}
$('#cPreview').onclick=()=>{try{pasted=parseClaude($('#cPaste').value);renderPasted()}catch(e){pasted=[];renderPasted();$('#cList').innerHTML=`<div class="empty">${esc(e.message)}</div>`}};
$('#cList').addEventListener('click',e=>{const b=e.target.closest('[data-cdrop]');if(!b)return;pasted.splice(+b.dataset.cdrop,1);renderPasted()});
$('#cClear').onclick=()=>{pasted=[];$('#cPaste').value='';renderPasted()};
$('#cAdd').onclick=async()=>{const now=new Date().toISOString();let n=0;
  try{for(const p of pasted){const d=p.data;
      if(p.kind==='Food')await addEntry({...d,source:'claude'});
      else if(p.kind==='Saved food')await db.doc('foods/'+newId()).set({...d,source:'claude',createdAt:now,updatedAt:now});
      else if(p.kind==='Weigh-in'){const ex=S.body.find(b=>b.date===d.date);const v={...(ex||{}),...d,source:'claude',updatedAt:now};delete v.id;await db.doc('body/'+d.date).set(v)}
      else if(p.kind==='Task')await db.doc('tasks/'+newId()).set({...d,status:'open',doneDate:'',createdAt:now,updatedAt:now,source:'claude'});
      else if(p.kind==='Workout')await db.doc('workouts/'+newId()).set({...d,status:'done',startedAt:'',finishedAt:now,cur:0,source:'claude'});
      n++}
    toast(`Added ${n} item${n===1?'':'s'} from Claude`);pasted=[];$('#cPaste').value='';renderPasted()}
  catch(e){fail(e);pasted=pasted.slice(n);renderPasted()}};

/* ---------- boot ---------- */
function renderAll(){renderToday();renderDiary();renderTrain();renderTasks();renderBody();renderMore();renderBackup();for(const f of hooks.render)try{f()}catch(e){console.error(e)}}
async function start(){
  route();renderResults();renderGoals();
  try{db=await LocalDB.open()}catch(e){$('#banner').textContent="This phone's browser storage isn't available, so nothing can be saved. Private Browsing turns it off.";$('#banner').hidden=false;return}
  if(!S.deviceChecked){S.deviceChecked=true;const s=await db.doc('settings/device').get();if(!s.exists||!s.data().id)await db.doc('settings/device').set({...(s.data()||{}),id:newId(),createdAt:new Date().toISOString()});S.device=(await db.doc('settings/device').get()).data()}
  try{if(navigator.storage?.persist&&!(await navigator.storage.persisted()))await navigator.storage.persist()}catch(e){}
  subscribeAll();for(const f of hooks.start)try{f()}catch(e){console.error(e)}renderAll();
  if(!isPhone&&S.device?.pcCode)setTimeout(()=>pcSync(true),800);
}
addEventListener('hashchange',()=>{if(db)renderBackup()});
if('serviceWorker' in navigator&&(location.protocol==='https:'||location.hostname==='localhost'))navigator.serviceWorker.register('sw.js').catch(()=>{});
window.L={$,esc,pad,ymd,pd,addDays,addMonths,today,nowHM,newId,r1,num,fmt,longDate,shortDate,NUT,MEALS,AREAS,S,toast,fail,sheet,closeSheet,form,confirmBox,get db(){return db},addEntry,defaultMeal,foodLine,calc,taskRow,taskSort,nextDue,hooks,renderAll,goal,sumE,bar};
setTimeout(start,0);
}

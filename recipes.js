/* Life System: Recipes (list, favourites, recipe page, new and edit recipe) and recipes from Claude.
   A recipe is saved as a food with kind 'recipe', so it can be logged and planned like any food.
   Loads after app.js and uses the helpers it shares on window.L. */
{
const L=window.L;
const {$,esc,today,newId,r1,num,fmt,shortDate,NUT,MEALS,S,toast,fail,sheet,closeSheet,form,calc,defaultMeal}=L;
const db=()=>L.db;
const now=()=>new Date().toISOString();
const R={q:'',sort:'az',hidden:false,cur:sessionStorage.getItem('rcCur')||'',ed:null,scanFor:''};
const nm=f=>(f.name||'').trim()||'Unnamed recipe';
const recipes=()=>[...S.foods.values()].filter(f=>f.kind==='recipe');
const legacy=()=>{const m=new Map();for(const f of S.foods.values())if(f.legacyId)m.set(f.legacyId,f);return m};
function foodFor(i,lg){return (i.foodId&&S.foods.get(i.foodId))||(i.foodLegacyId&&(lg||legacy()).get(i.foodLegacyId))||null}
function perServe(f){const g=+f.serveG||((+f.totalGrams||0)/(+f.servings||1))||0;return calc(f,g)}
const g0=n=>fmt(n,n<10?1:0);
function methodSteps(m){if(Array.isArray(m))return m.map(x=>String(x||'').trim()).filter(Boolean);return String(m||'').split(/\r?\n/).map(x=>x.replace(/^\s*(\d+[.)]|[-•*])\s*/,'').trim()).filter(Boolean)}
const words=q=>q.toLowerCase().split(/\s+/).filter(Boolean);
function totals(ings){const t={};for(const k of NUT)t[k]=0;let g=0;const miss=[];const lg=legacy();
  for(const i of ings){const f=foodFor(i,lg),gr=+i.grams||0;g+=gr;if(!f||!f.per100){miss.push(i.name||'Ingredient');continue}for(const k of NUT){if(L.MIN.includes(k)&&(f.per100[k]==null||f.per100[k]==='')){t['_no_'+k]=1;continue}t[k]+=(+f.per100[k]||0)*gr/100}}return{t,g,miss}}
const goRecipe=id=>{R.cur=id;sessionStorage.setItem('rcCur',id);if(location.hash==='#recipe')renderView();else location.hash='recipe'};

/* ---------- list ---------- */
function row(f){const p=perServe(f),m=methodSteps(f.method).length;
  return `<div class="item rcrow"><button class="star" data-fav="${esc(f.id)}" aria-label="${f.fav?'Remove from':'Add to'} favourites: ${esc(nm(f))}" aria-pressed="${!!f.fav}">${f.fav?'★':'☆'}</button><button class="grow" data-open="${esc(f.id)}" style="text-align:start;min-height:44px"><div style="font-weight:600;font-size:15px">${esc(nm(f))}</div><div class="tiny mute">${fmt(p.kcal)} kcal · ${g0(p.protein)} g protein a serve · serves ${fmt(f.servings||1)}</div>${m?'':'<span class="tag" style="margin-top:4px;display:inline-block">no method yet</span>'}</button><span class="mute" aria-hidden="true" style="padding-right:8px">›</span></div>`}
function renderList(){if(location.hash!=='#recipes')return;const all=recipes(),vis=all.filter(f=>!f.archived),hid=all.length-vis.length;
  $('#rcSub').textContent=`Food · ${vis.length} recipe${vis.length===1?'':'s'}`;
  let list=R.hidden?all:vis;const w=words(R.q);
  if(w.length)list=list.filter(f=>{const h=((f.name||'')+' '+(f.ingredients||[]).map(i=>i.name).join(' ')).toLowerCase();return w.every(x=>h.includes(x))});
  const by={az:(a,b)=>(a.name||'').localeCompare(b.name||''),protein:(a,b)=>perServe(b).protein-perServe(a).protein,kcal:(a,b)=>perServe(a).kcal-perServe(b).kcal,recent:(a,b)=>(b.lastUsed||'').localeCompare(a.lastUsed||'')||(a.name||'').localeCompare(b.name||'')}[R.sort];
  list.sort(by);const fav=list.filter(f=>f.fav),rest=list.filter(f=>!f.fav);
  let h='';if(fav.length)h+=`<div class="sec">★ Favourites (${fav.length})</div><div class="card" style="padding:8px"><div class="list">${fav.map(row).join('')}</div></div>`;
  if(rest.length)h+=`<div class="sec">${fav.length?'All recipes':'Recipes'}</div><div class="card" style="padding:8px"><div class="list">${rest.map(row).join('')}</div></div>`;
  if(!list.length)h=`<div class="card empty">${w.length?'No recipe matches that. Try an ingredient, like chicken.':'No recipes yet. Tap New recipe, or paste one from your food chat in More.'}</div>`;
  if(hid&&!w.length)h+=`<div class="row" style="margin:4px 0 12px"><button class="ghost" data-showhid>${R.hidden?'Hide the hidden recipes':`Show ${hid} hidden recipe${hid===1?'':'s'}`}</button></div>`;
  $('#rcList').innerHTML=h}
$('#rcQ').addEventListener('input',e=>{R.q=e.target.value;renderList()});
$('#rcSort').addEventListener('change',e=>{R.sort=e.target.value;renderList()});
async function toggleFav(id){const f=S.foods.get(id);if(!f)return;try{await db().doc('foods/'+id).update({fav:!f.fav})}catch(e){fail(e)}}
$('#rcList').addEventListener('click',e=>{const b=e.target.closest('button');if(!b)return;if(b.dataset.fav)toggleFav(b.dataset.fav);else if(b.dataset.open)goRecipe(b.dataset.open);else if(b.hasAttribute('data-showhid')){R.hidden=!R.hidden;renderList()}});
document.addEventListener('click',e=>{if(e.target.closest('[data-newrecipe]'))R.ed=null},true);

/* ---------- recipe page ---------- */
function renderView(){if(location.hash!=='#recipe')return;const f=S.foods.get(R.cur);
  if(!f||f.kind!=='recipe'){$('#rcvBody').innerHTML='<div class="card empty">That recipe isn\'t here any more.</div>';return}
  const p=perServe(f),ing=f.ingredients||[],steps=methodSteps(f.method),tg=+f.totalGrams||ing.reduce((s,i)=>s+(+i.grams||0),0);
  const amt=i=>i.amountText||(+i.grams>=1000?fmt(i.grams/1000,2)+' kg':i.grams?fmt(i.grams)+' g':'');
  $('#rcvBody').innerHTML=`<div class="top"><div><div class="sub">Recipe · serves ${fmt(f.servings||1)}${f.archived?' · hidden':''}</div><h1 style="font-size:28px;line-height:1.1">${esc(nm(f))}</h1></div><button class="star big" data-fav="${esc(f.id)}" aria-label="${f.fav?'Remove from':'Add to'} favourites" aria-pressed="${!!f.fav}">${f.fav?'★':'☆'}</button></div>
  <div class="card"><div class="num" style="font-size:26px;font-weight:700">${fmt(p.kcal)} <span class="small mute">kcal a serve</span></div><div class="small mute">${g0(p.protein)} g protein · ${g0(p.carbs)} g carbs · ${g0(p.fat)} g fat · ${g0(p.fibre)} g fibre · ${fmt(p.sodium)} mg sodium</div><div class="tiny mute">One serve is ${fmt(f.serveG)} g</div>
   <div class="row" style="margin-top:12px"><button class="btn" data-rv="log">Log a serve</button><button class="ghost" data-rv="plan">Add to meal plan</button><button class="ghost" data-rv="groc">Add to groceries</button><button class="ghost" data-rv="edit">Edit</button></div></div>
  <div class="card"><div class="between"><h2>Ingredients</h2><span class="small mute">${fmt(tg)} g in total</span></div><div class="list" style="margin-top:8px">${ing.map(i=>`<div class="item small"><div class="grow">${esc(i.name)}</div><span class="mute" style="padding-right:8px;text-align:right">${esc(amt(i))}</span></div>`).join('')||'<div class="empty">No ingredients saved.</div>'}</div></div>
  <div class="card"><h2>Method</h2>${steps.length?`<ol class="small method-list">${steps.map(s=>`<li>${esc(s)}</li>`).join('')}</ol>`:'<p class="small mute" style="margin:6px 0 0">No method yet. Tap Edit to add the steps, or ask your food chat for a recipe block.</p>'}</div>
  ${f.notes&&!/^Recipe: \d/.test(f.notes)?`<div class="card"><h2>Notes</h2><p class="small" style="margin:6px 0 0;white-space:pre-wrap">${esc(f.notes)}</p></div>`:''}`}
$('#rcvBody').addEventListener('click',e=>{const b=e.target.closest('button');if(!b)return;const f=S.foods.get(R.cur);if(!f)return;
  if(b.dataset.fav)toggleFav(f.id);
  else if(b.dataset.rv==='log'){S.day=today();L.subDay();location.hash='food';setTimeout(()=>L.pickFood(f.id),80)}
  else if(b.dataset.rv==='plan')form('Add to meal plan',[['date','Date','date',today()],['meal','Meal','select','Dinner',{options:MEALS}],['qty','Serves','number',1]],async v=>{if(!v.date){toast('Pick a date.');return false}
      try{await db().doc('mealplan/'+newId()).set({date:v.date,meal:v.meal,foodId:f.id,food:f.name,qty:v.qty||1,unit:'serve',status:'planned',createdAt:now(),updatedAt:now()});toast(`${f.name} planned for ${v.meal.toLowerCase()}, ${shortDate(v.date)}`)}catch(err){fail(err);return false}},{html:`<div class="full small mute">${esc(f.name)} · ${fmt(perServe(f).kcal)} kcal a serve</div>`});
  else if(b.dataset.rv==='edit'){R.ed=draftFrom(f);location.hash='recipeedit'}
  else if(b.dataset.rv==='groc')grocSheet(f)});
function grocSheet(f){const ing=f.ingredients||[];let mult=1;const amt=i=>{const g=(+i.grams||0)*mult;return mult===1&&i.amountText?i.amountText:g?(g>=1000?fmt(g/1000,2)+' kg':fmt(g)+' g'):(i.amountText?mult+' × '+i.amountText:'')};
  L.sheet('Add to groceries',`<div class="small mute" style="margin-bottom:8px">${esc(nm(f))}</div><div class="row" style="flex-wrap:nowrap;align-items:center;gap:10px;margin-bottom:10px"><span class="grow">Cooking it</span><div class="step"><button type="button" data-gm="-1" aria-label="Cook it fewer times">−</button><span class="sv" id="gmV" style="display:inline-flex;align-items:center;justify-content:center">1 ×</span><button type="button" data-gm="1" aria-label="Cook it more times">+</button></div></div><div class="tiny mute" style="margin-bottom:6px">Untick what you already have</div><div class="list" id="gmL">${ing.map((i,k)=>`<label class="ingc"><input type="checkbox" data-gk="${k}" checked><span class="grow">${esc(i.name)}</span><span class="am" data-ga="${k}">${esc(amt(i))}</span></label>`).join('')||'<div class="empty">This recipe has no ingredients saved.</div>'}</div><button type="button" class="btn" id="gmGo" style="margin-top:12px;width:100%"></button><div class="tiny mute" style="margin-top:8px">Items already on your list aren't added twice. Each one goes in its aisle, marked "for ${esc(nm(f))}".</div>`,b=>{
    const upd=()=>{b.querySelector('#gmV').textContent=mult+' ×';ing.forEach((i,k)=>{const el=b.querySelector(`[data-ga="${k}"]`);if(el)el.textContent=amt(i)});const n=b.querySelectorAll('[data-gk]:checked').length;const go=b.querySelector('#gmGo');go.textContent=n?`Add ${n} item${n===1?'':'s'} to groceries`:'Tick at least one item';go.disabled=!n};upd();
    b.onclick=async e=>{const m=e.target.closest('[data-gm]');if(m){mult=Math.max(1,Math.min(10,mult+ +m.dataset.gm));upd();return}
      if(e.target.closest('#gmGo')){const keep=new Set([...b.querySelectorAll('[data-gk]:checked')].map(x=>+x.dataset.gk));L.closeSheet();try{const r=await L.recipeToGroceries(f,mult,keep);toast(r.added?`${r.added} added to groceries${r.dup?`, ${r.dup} already on the list`:''}`:(r.dup?'Those are already on your list.':'Nothing to add.'),r.added?r.undo:null)}catch(err){fail(err)}}};
    b.querySelector('#gmL').addEventListener('change',upd)})}

/* ---------- new and edit recipe ---------- */
function draftFrom(f){const lg=legacy();return{id:f?.id||'',name:f?.name||'',servings:f?.servings||4,ings:(f?.ingredients||[]).map(i=>{const fd=foodFor(i,lg);return{foodId:fd?.id||i.foodId||'',foodLegacyId:i.foodLegacyId||'',name:i.name||fd?.name||'',grams:+i.grams||0,amountText:i.amountText||'',notes:i.notes||''}}),method:methodSteps(f?.method).join('\n'),notes:f&&!/^Recipe: \d/.test(f.notes||'')?f.notes||'':'',q:''}}
function totalsHtml(){const ed=R.ed,{t,g,miss}=totals(ed.ings),sv=+ed.servings||1,ps={};for(const k of NUT)ps[k]=t[k]/sv;
  return `<div style="font-weight:700;font-size:17px">Per serve · ${fmt(ps.kcal)} kcal · ${g0(ps.protein)} g protein</div><div class="tiny mute">Fat ${g0(ps.fat)} g · Carbs ${g0(ps.carbs)} g · Fibre ${g0(ps.fibre)} g · Sodium ${fmt(ps.sodium)} mg · Sugar ${g0(ps.sugars)} g</div><div class="tiny mute">Whole recipe ${fmt(t.kcal)} kcal · ${g0(t.protein)} g protein · ${fmt(g)} g · ${fmt(sv)} serve${sv===1?'':'s'}</div>${miss.length?`<div class="tiny" style="color:var(--warn)">Not counted, no food linked: ${esc(miss.join(', '))}</div>`:''}`}
function ingRow(i,k){const f=foodFor(i),n=f?calc(f,+i.grams||0):null;
  return `<div class="item"><div class="grow" style="min-width:0"><div style="font-weight:600;font-size:15px">${esc(i.name)}</div><div class="tiny mute">${n?`${fmt(n.kcal)} kcal · ${g0(n.protein)} g protein`:'No food linked, so not counted'}${i.amountText?' · '+esc(i.amountText):''}</div></div><input class="ingg" data-ig="${k}" inputmode="decimal" value="${esc(i.grams||'')}" aria-label="Grams of ${esc(i.name)}"><span class="small mute">g</span><button class="x" data-irm="${k}" aria-label="Remove ${esc(i.name)}">×</button></div>`}
function renderEdit(){if(location.hash!=='#recipeedit')return;if(!R.ed)R.ed=draftFrom(null);const ed=R.ed;
  if($('#reBody').contains(document.activeElement)&&$('#reBody').dataset.for===(ed.id||'new')){refreshTotals();return}
  $('#reBody').dataset.for=ed.id||'new';
  $('#reBody').innerHTML=`<div class="stick"><a class="back" href="${ed.id?'#recipe':'#recipes'}" data-recancel>Cancel</a><div class="card" id="reTot" style="margin-bottom:8px;padding:12px 16px">${totalsHtml()}</div></div>
  <div class="sec">${ed.id?'Edit recipe':'New recipe'}</div>
  <div class="card"><label>Name<input id="reName" value="${esc(ed.name)}" autocomplete="off"></label><label style="margin-top:8px;width:50%">Serves<input id="reServ" inputmode="decimal" value="${esc(ed.servings)}"></label></div>
  <div class="sec">Ingredients</div>
  <div class="card"><div class="list" id="reIngs">${ed.ings.map(ingRow).join('')||'<div class="empty">No ingredients yet. Search your foods below.</div>'}</div>
   <input id="reQ" type="search" placeholder="Add ingredient: search your foods" aria-label="Add ingredient: search your foods" autocomplete="off" style="margin-top:10px" value="${esc(ed.q||'')}"><div class="res" id="reRes"></div>
   <div class="row" style="margin-top:8px"><button class="ghost" data-re="scan">Scan a barcode</button><button class="ghost" data-re="newfood">New food</button></div></div>
  <div class="sec">Method, one step per line</div>
  <div class="card"><textarea id="reMethod" style="min-height:120px;line-height:1.5" placeholder="Brown the mince.&#10;Add the veggies and stir fry for 4 min.">${esc(ed.method)}</textarea>
   <label style="margin-top:8px">Notes<textarea id="reNotes" style="min-height:60px" placeholder="Freezes well, swaps, where it's from">${esc(ed.notes)}</textarea></label>
   <button class="btn" data-re="save" style="width:100%;margin-top:12px">Save recipe</button>${ed.id?`<button class="ghost danger" data-re="hide" style="width:100%;margin-top:8px">${S.foods.get(ed.id)?.archived?'Show this recipe again':'Hide this recipe'}</button>`:''}</div>`;
  drawRes()}
function refreshTotals(){const t=$('#reTot');if(t)t.innerHTML=totalsHtml()}
function drawRes(){const el=$('#reRes');if(!el)return;const w=words(R.ed.q||'');if(!w.length){el.innerHTML='';return}
  const list=[...S.foods.values()].filter(f=>f.kind!=='recipe'&&!f.archived).filter(f=>{const h=((f.name||'')+' '+(f.brand||'')).toLowerCase();return w.every(x=>h.includes(x))}).sort((a,b)=>(b.lastUsed||'').localeCompare(a.lastUsed||'')||(a.name||'').localeCompare(b.name||'')).slice(0,8);
  el.innerHTML=list.map(f=>`<button data-addf="${esc(f.id)}"><div style="font-weight:600;font-size:15px">${esc(f.name)}${f.brand?` <span class="mute" style="font-weight:400">· ${esc(f.brand)}</span>`:''}</div><div class="tiny mute">${L.foodLine(f)}</div></button>`).join('')||'<div class="empty">No saved food matches. Try New food or Scan a barcode.</div>'}
function addIngredient(id){const f=S.foods.get(id);if(!f||!R.ed)return;R.ed.ings.push({foodId:f.id,foodLegacyId:f.legacyId||'',name:f.name+(f.brand?', '+f.brand:''),grams:+f.serveG||100,amountText:'',notes:''});R.ed.q='';
  const focusLast=()=>setTimeout(()=>{const ins=document.querySelectorAll('#reIngs .ingg');const x=ins[ins.length-1];if(x){x.focus();x.select()}},60);
  if(location.hash==='#recipeedit'){$('#reBody').dataset.for='';renderEdit();focusLast()}else{location.hash='recipeedit';focusLast()}}
L.recipeAddIngredient=addIngredient;L.recipeScanFor=()=>R.scanFor;L.recipeScanClear=()=>{R.scanFor=''};
$('#reBody').addEventListener('input',e=>{const ed=R.ed;if(!ed)return;const t=e.target;
  if(t.id==='reName')ed.name=t.value;else if(t.id==='reServ'){ed.servings=num(t.value)||0;refreshTotals()}else if(t.id==='reMethod')ed.method=t.value;else if(t.id==='reNotes')ed.notes=t.value;
  else if(t.id==='reQ'){ed.q=t.value;drawRes()}
  else if(t.dataset.ig!=null){const i=ed.ings[+t.dataset.ig];if(!i)return;const g=num(t.value)||0;if(g!==i.grams)i.amountText='';i.grams=g;refreshTotals();const f=foodFor(i),n=f?calc(f,g):null;const sub=t.closest('.item').querySelector('.tiny');if(sub)sub.textContent=n?`${fmt(n.kcal)} kcal · ${g0(n.protein)} g protein`:'No food linked, so not counted'}});
$('#reBody').addEventListener('click',async e=>{const b=e.target.closest('button,a');if(!b||!R.ed)return;const ed=R.ed;
  if(b.dataset.addf)addIngredient(b.dataset.addf);
  else if(b.dataset.irm!=null){ed.ings.splice(+b.dataset.irm,1);$('#reBody').dataset.for='';renderEdit()}
  else if(b.hasAttribute('data-recancel')){R.ed=null}
  else if(b.dataset.re==='scan'){R.scanFor='recipe';location.hash='scan'}
  else if(b.dataset.re==='newfood')L.foodForm(null,id=>setTimeout(()=>addIngredient(id),200));
  else if(b.dataset.re==='hide'){const f=S.foods.get(ed.id);if(!f)return;const v=!f.archived;try{await db().doc('foods/'+f.id).update({archived:v});toast(v?'Recipe hidden. It stays in your history.':'Recipe shown again',v?()=>db().doc('foods/'+f.id).update({archived:false}).catch(fail):null);R.ed=null;location.hash=v?'recipes':'recipe'}catch(err){fail(err)}}
  else if(b.dataset.re==='save')saveDraft()});
async function saveDraft(){const ed=R.ed,name=(ed.name||'').trim(),sv=+ed.servings;
  if(!name){toast('Add a name.');$('#reName')?.focus();return}if(!(sv>0)){toast('Add how many serves it makes.');$('#reServ')?.focus();return}
  const ings=ed.ings.filter(i=>+i.grams>0);if(!ings.length){toast('Add at least one ingredient with grams.');return}
  const dup=recipes().find(f=>f.id!==ed.id&&!f.archived&&(f.name||'').toLowerCase()===name.toLowerCase());if(dup){toast('You already have a recipe called that. Change the name, or edit that one.');return}
  try{const id=await writeRecipe({id:ed.id,name,servings:sv,ings,method:methodSteps(ed.method).join('\n'),notes:(ed.notes||'').trim(),source:'app'});R.ed=null;toast('Recipe saved');goRecipe(id)}catch(e){fail(e)}}
async function writeRecipe({id,name,servings,ings,method,notes,source}){const {t,g}=totals(ings);const per100={};for(const k of NUT){if(L.MIN.includes(k)&&(t['_no_'+k]||!g))continue;per100[k]=g?(['sodium','potassium','calcium','magnesium'].includes(k)?Math.round(t[k]/g*100):r1(t[k]/g*100)):0}
  const old=id?S.foods.get(id):null,base=old?{...old}:{createdAt:now(),source};delete base.id;
  const data={...base,name,brand:'',serveName:'serve',serveG:r1(g/servings),per100,kind:'recipe',servings,totalGrams:r1(g),ingredients:ings.map(i=>({foodId:i.foodId||'',foodLegacyId:i.foodLegacyId||'',name:i.name,grams:+i.grams||0,amountText:i.amountText||'',notes:i.notes||''})),method,notes,updatedAt:now()};
  const nid=id||newId();await db().doc('foods/'+nid).set(data);return nid}

/* ---------- recipes from Claude ---------- */
const nn=v=>{const n=typeof v==='number'?v:num(v);return n!=null&&isFinite(n)&&n>=0&&n<1e6?n:null};
const str=(v,n=200)=>typeof v==='string'?v.trim().slice(0,n):'';
function findFood(name,brand){const n=name.toLowerCase(),b=(brand||'').toLowerCase();const c=[...S.foods.values()].filter(f=>f.kind!=='recipe'&&(f.name||'').toLowerCase()===n);
  return c.find(f=>b&&(f.brand||'').toLowerCase()===b&&!f.archived)||c.find(f=>!f.archived&&(!b||!(f.brand||'')))||c.find(f=>!f.archived)||c[0]||null}
L.parseRecipe=it=>{const name=str(it?.name,120);const sv=nn(it?.serves??it?.servings);if(!name||!(sv>0))return null;
  const ings=(Array.isArray(it.ingredients)?it.ingredients:[]).slice(0,60).map(x=>{const per=x&&typeof x.per100==='object'&&x.per100?(()=>{const p={};for(const k of NUT){const v=nn(x.per100[k]);if(L.MIN.includes(k)){if(v!=null)p[k]=v}else p[k]=v??0}return p})():null;return{name:str(x?.name,120),brand:str(x?.brand,80),grams:nn(x?.grams)??0,amountText:str(x?.amount,60),per100:per}}).filter(x=>x.name&&x.grams>0);
  if(!ings.length)return null;const method=methodSteps(Array.isArray(it.method)?it.method.slice(0,40).map(s=>str(s,400)):str(it.method,6000)).join('\n');
  const known=ings.filter(i=>findFood(i.name,i.brand)).length,newF=ings.filter(i=>!findFood(i.name,i.brand)&&i.per100).length,miss=ings.filter(i=>!findFood(i.name,i.brand)&&!i.per100).map(i=>i.name);
  const upd=recipes().some(f=>(f.name||'').toLowerCase()===name.toLowerCase());
  const label=`${name} · serves ${fmt(sv)} · ${ings.length} ingredient${ings.length===1?'':'s'}${upd?' · updates your saved recipe':''}${newF?` · ${newF} new food${newF===1?'':'s'}`:''}${miss.length?` · not counted: ${miss.join(', ')}`:''}`;
  return{label,data:{name,servings:sv,ings,method,notes:str(it.notes,1000)},known}};
L.saveClaudeRecipe=async d=>{const ings=[];
  for(const i of d.ings){let f=findFood(i.name,i.brand);
    if(!f&&i.per100){const id=newId(),fd={name:i.name,brand:i.brand,serveName:'',serveG:0,per100:i.per100,notes:'Added from a Claude recipe',kind:'food',source:'claude',createdAt:now(),updatedAt:now()};await db().doc('foods/'+id).set(fd);f={id,...fd};S.foods.set(id,f)}
    ings.push({foodId:f?.id||'',foodLegacyId:f?.legacyId||'',name:f?f.name+(f.brand?', '+f.brand:''):i.name,grams:i.grams,amountText:i.amountText,notes:''})}
  const ex=recipes().find(f=>(f.name||'').toLowerCase()===d.name.toLowerCase()&&!f.archived)||recipes().find(f=>(f.name||'').toLowerCase()===d.name.toLowerCase());
  return writeRecipe({id:ex?.id||'',name:ex?.name||d.name,servings:d.servings,ings,method:d.method||(ex?methodSteps(ex.method).join('\n'):''),notes:d.notes||ex?.notes||'',source:'claude'})};

/* ---------- wiring ---------- */
L.hooks.route.push(v=>{if(v==='recipes'){$('#rcQ').value=R.q;renderList()}else if(v==='recipe')renderView();else if(v==='recipeedit'){$('#reBody').dataset.for='';renderEdit()}});
const redraw=()=>{renderList();if(!document.activeElement||!$('#rcvBody').contains(document.activeElement))renderView();if(location.hash==='#recipeedit'&&!$('#reBody').contains(document.activeElement))refreshTotals()};
L.hooks.render.push(redraw);L.hooks.foods.push(redraw);
}

/* Life System: Fill in minerals.
   Adds iron, calcium, potassium and magnesium to saved foods, recipes and past diary entries
   where they're missing. Values come from minerals-pack.js (estimates per 100 g for the foods
   that came from LS Data). It never overwrites a mineral number that's already there.
   Loads after recipes.js and uses the helpers app.js shares on window.L. */
{
const L=window.L;
const {$,esc,fmt,NUT,S,toast,fail}=L;
const MIN=L.MIN;
const db=()=>L.db;
const now=()=>new Date().toISOString();
const has=(o,k)=>o&&o[k]!=null&&o[k]!=='';
const round=(k,v)=>k==='iron'?Math.round(v*10)/10:Math.round(v);
const strip=o=>{const {id,...d}=o;return d};
const packFor=f=>{const P=window.MINERAL_PACK||{};const lid=f.legacyId||(String(f.id||'').startsWith('ls-')?String(f.id).slice(3):'');return P[lid]||null};
const missing=f=>MIN.some(k=>!has(f.per100,k));

async function allEntries(){const out=[];const ms=await db().collection('log').get();
  for(const m of ms.docs){const es=await db().collection('log/'+m.id+'/entries').get();for(const d of es.docs)out.push({path:'log/'+m.id+'/entries/'+d.id,id:d.id,...d.data()})}return out}

/* Works out every change without saving, so the card can show counts and the button can save them. */
async function plan(){
  const foods=new Map();for(const f of S.foods.values())foods.set(f.id,{...f,per100:{...(f.per100||{})}});
  const byLegacy=new Map();for(const f of foods.values())if(f.legacyId)byLegacy.set(f.legacyId,f);
  const ops=[],undo=[];let nFood=0,nRecipe=0,nEntry=0,noEntry=0,quick=0;const changed=new Set();
  for(const f of foods.values()){if(f.kind==='recipe'||!missing(f))continue;const p=packFor(f);if(!p)continue;
    let any=false;for(const [k,pk] of [['iron','fe'],['calcium','ca'],['potassium','k'],['magnesium','mg']])if(!has(f.per100,k)&&p[pk]!=null){f.per100[k]=p[pk];any=true}
    if(any){f.mineralsSource='estimate';changed.add(f.id);nFood++}}
  for(const f of foods.values()){if(f.kind!=='recipe'||!missing(f)||!Array.isArray(f.ingredients)||!f.ingredients.length)continue;
    const t={},no={};let g=0;for(const k of MIN)t[k]=0;
    for(const i of f.ingredients){const gr=+i.grams||0;g+=gr;const x=(i.foodId&&foods.get(i.foodId))||(i.foodLegacyId&&byLegacy.get(i.foodLegacyId));
      for(const k of MIN){if(!x||!has(x.per100,k)){no[k]=1;continue}t[k]+=(+x.per100[k]||0)*gr/100}}
    if(!g)continue;let any=false;for(const k of MIN)if(!has(f.per100,k)&&!no[k]){f.per100[k]=round(k,t[k]/g*100);any=true}
    if(any){f.mineralsSource='estimate';changed.add(f.id);nRecipe++}}
  for(const id of changed){const f=foods.get(id),old=S.foods.get(id);ops.push({path:'foods/'+id,data:{...strip(f),updatedAt:now()}});undo.push({path:'foods/'+id,data:strip(old)})}
  for(const e of await allEntries()){if(!MIN.some(k=>!has(e,k)))continue;
    const f=e.foodId&&foods.get(e.foodId);const gr=+e.grams||0;
    if(!f||!gr){if(!e.foodId)quick++;else noEntry++;continue}
    const add={};for(const k of MIN)if(!has(e,k)&&has(f.per100,k))add[k]=round(k,(+f.per100[k]||0)*gr/100);
    if(!Object.keys(add).length){noEntry++;continue}
    const {path,id,...data}=e;ops.push({path,data:{...data,...add,updatedAt:now()}});undo.push({path,data});nEntry++}
  return{ops,undo,nFood,nRecipe,nEntry,noEntry,quick}}

function counts(){let fm=0,fa=0,rm=0,ra=0;for(const f of S.foods.values()){if(f.kind==='recipe'){ra++;if(missing(f))rm++}else{fa++;if(missing(f))fm++}}return{fm,fa,rm,ra}}

function renderCard(){const c=$('#minCard');if(!c||location.hash!=='#data')return;const n=counts();
  $('#minStat').textContent=n.fm||n.rm?`${n.fa-n.fm} of ${n.fa} saved foods and ${n.ra-n.rm} of ${n.ra} recipes have mineral numbers.`:`All ${n.fa} saved foods and ${n.ra} recipes have mineral numbers.`}

async function run(btn){btn.disabled=true;btn.textContent='Working it out…';
  try{const p=await plan();
    if(!p.ops.length){toast('Nothing to fill in. Everything that can have minerals already does.');$('#minRes').textContent='Nothing was missing that could be filled in.';return}
    for(let i=0;i<p.ops.length;i+=400)await db().setMany(p.ops.slice(i,i+400));
    const bits=[];if(p.nFood)bits.push(`${p.nFood} food${p.nFood===1?'':'s'}`);if(p.nRecipe)bits.push(`${p.nRecipe} recipe${p.nRecipe===1?'':'s'}`);if(p.nEntry)bits.push(`${p.nEntry} past entr${p.nEntry===1?'y':'ies'}`);
    const left=p.quick+p.noEntry;
    $('#minRes').textContent=`Filled in minerals for ${bits.join(', ')}.${left?` ${left} entr${left===1?'y':'ies'} couldn't be filled: ${p.quick?`${p.quick} quick calories or pasted entr${p.quick===1?'y':'ies'} with no saved food`:''}${p.quick&&p.noEntry?', and ':''}${p.noEntry?`${p.noEntry} whose food has no mineral numbers`:''}.`:''}`;
    toast(`Minerals filled in for ${bits.join(', ')}`,async()=>{try{for(let i=0;i<p.undo.length;i+=400)await db().setMany(p.undo.slice(i,i+400));$('#minRes').textContent='Undone. Nothing was changed.'}catch(e){fail(e)}});
  }catch(e){fail(e)}finally{btn.disabled=false;btn.textContent='Fill in minerals';renderCard()}}

function mount(){const sec=$('#v-data');if(!sec||$('#minCard'))return;const g=$('#gForm')?.closest('.card');if(!g)return;
  const d=document.createElement('div');d.className='card';d.id='minCard';
  d.innerHTML=`<h2>Minerals for past logs</h2><p class="small" id="minStat" style="margin:6px 0 0"></p>
  <p class="tiny mute" style="margin:6px 0 10px">Adds iron, calcium, potassium and magnesium to your saved foods, recipes and past diary entries wherever they're missing, using the grams you logged. The numbers are estimates from standard food tables. Anything that already has mineral numbers stays as it is.</p>
  <button class="btn" id="minGo" type="button">Fill in minerals</button><p class="small" id="minRes" role="status" style="margin:10px 0 0"></p>`;
  g.after(d);$('#minGo').onclick=e=>run(e.currentTarget);renderCard()}

mount();
L.hooks.route.push(()=>{mount();renderCard()});
L.hooks.foods.push(renderCard);
L.mineralsPlan=plan;
}

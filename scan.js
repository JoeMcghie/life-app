/* Life System: scan a food's barcode with the phone camera.
   Your saved foods are checked first. A new barcode is looked up on Open Food Facts (only the number is sent),
   then you check the numbers and save. The barcode is kept on the food, so the next scan finds it at once.
   Reads barcodes with the phone's own detector where there is one, otherwise with ZXing (vendor/zxing.min.js, Apache 2.0). */
{
const L=window.L;
const {$,esc,today,newId,r1,num,fmt,NUT,S,toast,fail}=L;
const db=()=>L.db;
const now=()=>new Date().toISOString();
const C={st:'cam',stream:null,timer:0,det:null,zx:null,code:'',found:null,src:'',note:'',busy:false};
const forRecipe=()=>L.recipeScanFor&&L.recipeScanFor()==='recipe';

/* ---------- barcodes ---------- */
function validEAN(c){if(!/^\d{8}$|^\d{12,14}$/.test(c))return false;const d=c.split('').map(Number),chk=d.pop();let s=0;d.reverse().forEach((n,i)=>s+=n*(i%2===0?3:1));return (10-s%10)%10===chk}
const norm=c=>c.length===12?'0'+c:c;
function savedFor(code){const c=norm(code);return [...S.foods.values()].find(f=>f.barcode&&norm(String(f.barcode))===c&&f.kind!=='recipe')||null}

/* ---------- camera ---------- */
async function loadZX(){if(window.ZXing)return;await new Promise((res,rej)=>{const s=document.createElement('script');s.src='vendor/zxing.min.js';s.onload=res;s.onerror=()=>rej(new Error("The barcode reader couldn't load."));document.head.appendChild(s)})}
function zxReader(){const Z=window.ZXing,h=new Map();h.set(Z.DecodeHintType.POSSIBLE_FORMATS,[Z.BarcodeFormat.EAN_13,Z.BarcodeFormat.EAN_8,Z.BarcodeFormat.UPC_A,Z.BarcodeFormat.UPC_E]);h.set(Z.DecodeHintType.TRY_HARDER,true);const r=new Z.MultiFormatReader();r.setHints(h);return r}
async function startCam(){stopCam();const v=$('#scVideo');if(!v)return;
  if(!navigator.mediaDevices?.getUserMedia){camProblem("This browser can't use the camera here. You can type the barcode instead.");return}
  try{C.stream=await navigator.mediaDevices.getUserMedia({audio:false,video:{facingMode:{ideal:'environment'},width:{ideal:1280},height:{ideal:720}}})}
  catch(e){camProblem(e&&e.name==='NotAllowedError'?'Camera access is off for this app. Allow the camera in your phone settings, or type the barcode instead.':"The camera couldn't start. You can type the barcode instead.");return}
  if(location.hash!=='#scan'||C.st!=='cam'){stopCam();return}
  v.setAttribute('playsinline','');v.muted=true;v.srcObject=C.stream;try{await v.play()}catch(e){}
  try{if('BarcodeDetector' in window){const f=await window.BarcodeDetector.getSupportedFormats?.()||[];if(f.includes('ean_13'))C.det=new window.BarcodeDetector({formats:['ean_13','ean_8','upc_a','upc_e'].filter(x=>f.includes(x))})}}catch(e){C.det=null}
  if(!C.det){try{await loadZX();C.zx=C.zx||zxReader()}catch(e){camProblem(e.message+' You can type the barcode instead.');return}}
  loop()}
function stopCam(){clearTimeout(C.timer);C.timer=0;if(C.stream){for(const t of C.stream.getTracks())t.stop();C.stream=null}const v=$('#scVideo');if(v)v.srcObject=null}
function camProblem(msg){stopCam();const m=$('#scMsg');if(m)m.textContent=msg;const c=$('#scCam');if(c)c.classList.add('off')}
const cv=document.createElement('canvas');
async function readFrame(v){if(C.det){const r=await C.det.detect(v);return r&&r[0]?.rawValue||''}
  const vw=v.videoWidth,vh=v.videoHeight;if(!vw||!vh)return'';const sy=Math.round(vh*.28),sh=Math.round(vh*.44),w=Math.min(960,vw),h=Math.round(sh*w/vw);cv.width=w;cv.height=h;
  const ctx=cv.getContext('2d',{willReadFrequently:true});ctx.drawImage(v,0,sy,vw,sh,0,0,w,h);const Z=window.ZXing;
  try{const res=C.zx.decode(new Z.BinaryBitmap(new Z.HybridBinarizer(new Z.HTMLCanvasElementLuminanceSource(cv))));return res?.getText()||''}catch(e){return''}finally{try{C.zx.reset()}catch(e){}}}
async function loop(){if(!C.stream||location.hash!=='#scan'||C.st!=='cam')return;const v=$('#scVideo');
  try{const code=v?await readFrame(v):'';if(code&&validEAN(code)){try{navigator.vibrate&&navigator.vibrate(60)}catch(e){}stopCam();got(code);return}}catch(e){}
  C.timer=setTimeout(loop,140)}

/* ---------- after a scan ---------- */
async function got(code){stopCam();C.code=norm(code);const f=savedFor(code);if(f){done(f.id,'Found in your foods');return}
  C.st='look';render();C.found=null;C.src='';C.note='';
  try{const ac=new AbortController(),t=setTimeout(()=>ac.abort(),9000);
    const r=await fetch(`https://world.openfoodfacts.org/api/v2/product/${encodeURIComponent(C.code)}.json?fields=code,product_name,product_name_en,brands,serving_quantity,nutriments`,{signal:ac.signal,cache:'no-store'});clearTimeout(t);
    const j=await r.json().catch(()=>null);
    if(j&&j.status===1&&j.product){C.found=fromOFF(j.product);C.src='off'}else C.note="This barcode isn't on Open Food Facts, so type the numbers from the label."}
  catch(e){C.note="Couldn't reach Open Food Facts just now, so type the numbers from the label."}
  if(location.hash!=='#scan')return;C.st='form';render()}
function fromOFF(p){const n=p.nutriments||{},g=k=>{const v=n[k+'_100g'];return v==null||v===''||isNaN(+v)?null:+v};
  let kcal=g('energy-kcal');if(kcal==null&&g('energy')!=null)kcal=g('energy')/4.184;let sod=g('sodium');sod=sod!=null?sod*1000:(g('salt')!=null?g('salt')/2.5*1000:null);
  const per={kcal:kcal!=null?Math.round(kcal):null,protein:g('proteins'),fat:g('fat'),carbs:g('carbohydrates'),fibre:g('fiber'),sodium:sod!=null?Math.round(sod):null,sugars:g('sugars'),satfat:g('saturated-fat'),iron:g('iron')!=null?g('iron')*1000:null,calcium:g('calcium')!=null?g('calcium')*1000:null,potassium:g('potassium')!=null?g('potassium')*1000:null,magnesium:g('magnesium')!=null?g('magnesium')*1000:null};
  for(const k in per)if(per[k]!=null&&k!=='kcal'&&k!=='sodium')per[k]=['potassium','calcium','magnesium'].includes(k)?Math.round(per[k]):r1(per[k]);
  return{name:String(p.product_name_en||p.product_name||'').trim().slice(0,120),brand:String(p.brands||'').split(',')[0].trim().slice(0,80),serveG:+p.serving_quantity>0?r1(+p.serving_quantity):'',per}}
function done(id,msg){const f=S.foods.get(id);C.st='cam';
  if(forRecipe()){L.recipeScanClear();toast(msg+(f?': '+f.name:''));L.recipeAddIngredient(id);return}
  toast(msg+(f?': '+f.name:''));S.day=today();L.subDay();location.hash='food';setTimeout(()=>L.pickFood(id),80)}

/* ---------- screens ---------- */
const FL=[['kcal','kcal /100 g'],['protein','Protein g'],['fat','Fat g'],['carbs','Carbs g'],['fibre','Fibre g'],['sodium','Sodium mg'],['sugars','Sugars g'],['satfat','Sat fat g'],['iron','Iron mg'],['calcium','Calcium mg'],['potassium','Potassium mg'],['magnesium','Magnesium mg']];
function render(){const b=$('#scBody'),bk=$('#scBack');if(!b)return;const rc=forRecipe();
  if(C.st==='form'){bk.textContent='Scan again';bk.href='#scan';bk.dataset.again='1'}else{delete bk.dataset.again;bk.textContent=rc?'Recipe':'Food';bk.href=rc?'#recipeedit':'#food'}
  if(C.st==='cam'){b.innerHTML=`<div class="top"><div><div class="sub">${rc?'Add an ingredient':'Add a food'}</div><h1>Scan barcode</h1></div></div>
   <div class="cam" id="scCam"><video id="scVideo" playsinline muted autoplay></video><div class="box"></div><div class="line"></div><div class="msg" id="scMsg">Hold the barcode inside the box</div></div>
   <div class="row" style="margin-top:12px"><button class="ghost" data-sc="type">Type the barcode</button><button class="ghost" data-sc="cancel">Cancel</button></div>
   <p class="small mute" style="margin-top:10px">Your saved foods are checked first. If it's new, only the barcode number is looked up on Open Food Facts.</p>`;startCam()}
  else if(C.st==='look'){b.innerHTML=`<div class="top"><div><div class="sub">Barcode ${esc(C.code)}</div><h1>Looking it up</h1></div></div><div class="card empty">Checking Open Food Facts…</div>`}
  else{const f=C.found||{name:'',brand:'',serveG:'',per:{}},p=f.per||{},v=x=>x==null?'':x;
   b.innerHTML=`<div class="top"><div><div class="sub">${C.src==='off'?'Found on Open Food Facts':'New barcode'} · ${esc(C.code)}</div><h1 style="font-size:26px">Check and save</h1></div></div>
   <div class="card"><div class="small" style="color:var(--warn);margin-bottom:8px">${C.src==='off'?'Volunteers add this data, so check it against the label before saving.':esc(C.note)}</div>
   <form class="scform" id="scForm"><label class="full">Name<input name="name" value="${esc(f.name)}" autocomplete="off"></label><label>Brand<input name="brand" value="${esc(f.brand)}" autocomplete="off"></label><label>Serve (g)<input name="serveG" inputmode="decimal" value="${esc(v(f.serveG))}"></label>
   ${FL.map(([k,l])=>`<label>${l}<input name="${k}" inputmode="decimal" value="${esc(v(p[k]))}"></label>`).join('')}
   ${rc?'<button class="btn full" data-save="recipe">Save and add to recipe</button>':'<button class="btn full" data-save="log">Save and log it now</button><button class="ghost full" type="button" data-save="only">Save food</button>'}</form></div>
   <div class="card"><h2>Already saved this food?</h2><p class="small mute" style="margin:6px 0 10px">Link this barcode to one of your saved foods, so the next scan finds it straight away.</p><button class="ghost" data-sc="link">Pick a saved food</button></div>
   ${C.src==='off'?'':`<div class="card"><h2>Not on the label?</h2><p class="small mute" style="margin:6px 0 0">You can also send your food chat a photo of the nutrition panel and paste its block in More. The barcode is saved with whatever you save here.</p></div>`}`}}
async function saveForm(mode){const fm=$('#scForm');const val=k=>num(fm.elements[k].value);const name=fm.elements.name.value.trim();
  if(!name){toast('Add a name.');fm.elements.name.focus();return}if(val('kcal')==null){toast('Add kcal per 100 g.');fm.elements.kcal.focus();return}
  const per100={};for(const k of NUT){if(L.MIN.includes(k)){if(val(k)!=null)per100[k]=val(k)}else per100[k]=val(k)||0}const sg=val('serveG')||0;
  const data={name,brand:fm.elements.brand.value.trim(),serveName:sg?'serve':'',serveG:sg,per100,notes:C.src==='off'?'From Open Food Facts, checked by you':'',kind:'food',barcode:C.code,source:C.src==='off'?'openfoodfacts':'app',createdAt:now(),updatedAt:now()};
  const id=newId();try{await db().doc('foods/'+id).set(data);S.foods.set(id,{id,...data})}catch(e){fail(e);return}
  if(mode==='only'){C.st='cam';toast('Saved '+name);location.hash='food';return}done(id,'Saved')}
function linkSheet(){L.sheet('Link the barcode',`<input type="search" id="scQ" placeholder="Search your foods" aria-label="Search your foods" autocomplete="off"><div class="res" id="scR"></div>`,b=>{const all=[...S.foods.values()].filter(f=>f.kind!=='recipe'&&!f.archived);
  const draw=()=>{const w=b.querySelector('#scQ').value.toLowerCase().split(/\s+/).filter(Boolean);b.querySelector('#scR').innerHTML=all.filter(f=>w.every(x=>((f.name||'')+' '+(f.brand||'')).toLowerCase().includes(x))).sort((a,c)=>(c.lastUsed||'').localeCompare(a.lastUsed||'')||(a.name||'').localeCompare(c.name||'')).slice(0,30).map(f=>`<button data-lk="${esc(f.id)}"><div style="font-weight:600">${esc(f.name)}${f.brand?' <span class="mute" style="font-weight:400">· '+esc(f.brand)+'</span>':''}</div><div class="tiny mute">${L.foodLine(f)}${f.barcode?' · has a barcode already':''}</div></button>`).join('')||'<div class="empty">No foods match.</div>'};
  draw();b.querySelector('#scQ').oninput=draw;b.querySelector('#scR').onclick=async e=>{const x=e.target.closest('[data-lk]');if(!x)return;L.closeSheet();try{await db().doc('foods/'+x.dataset.lk).update({barcode:C.code,updatedAt:now()});done(x.dataset.lk,'Barcode linked')}catch(err){fail(err)}}})}
$('#scBody').addEventListener('click',e=>{const b=e.target.closest('button');if(!b)return;
  if(b.dataset.sc==='cancel'){stopCam();if(forRecipe()){L.recipeScanClear();location.hash='recipeedit'}else location.hash='food'}
  else if(b.dataset.sc==='type')L.form('Type the barcode',[['code','Barcode number (under the bars)','text','',{full:true}]],v=>{const c=String(v.code||'').replace(/\D/g,'');if(!validEAN(c)){toast("That number doesn't look right. Check the digits under the bars.");return false}setTimeout(()=>got(c),50)},{after:fm=>fm.elements.code.setAttribute('inputmode','numeric')});
  else if(b.dataset.sc==='link')linkSheet()});
$('#scBody').addEventListener('submit',e=>{e.preventDefault();saveForm(e.submitter?.dataset.save||(forRecipe()?'recipe':'log'))});
$('#scBody').addEventListener('click',e=>{const b=e.target.closest('[data-save="only"]');if(b){e.preventDefault();saveForm('only')}});
$('#scBack').addEventListener('click',e=>{if(e.currentTarget.dataset.again){e.preventDefault();C.st='cam';render()}else if(forRecipe())L.recipeScanClear()});
$('#fScan').onclick=()=>{if(L.recipeScanClear)L.recipeScanClear();location.hash='scan'};

L.hooks.route.push(v=>{if(v==='scan'){C.st='cam';render()}else stopCam()});
document.addEventListener('visibilitychange',()=>{if(document.hidden)stopCam();else if(location.hash==='#scan'&&C.st==='cam')startCam()});
L.scanTest={validEAN,fromOFF,got};
}

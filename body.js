/* Life System: the Body page (weight, body fat from tape, waist). Loads after more.js. */
{
const L=window.L;
const {$,esc,pad,ymd,pd,addDays,today,fmt,r1,num,shortDate,S,toast,fail,goal}=L;
const db=()=>L.db;
const B={day:today(),body:[],food:new Map(),subs:new Map()};
const WIN=32;
const docs=s=>s.docs.map(d=>({id:d.id,...d.data()}));

/* body fat from tape, US Navy method for men (cm), as the old app did */
function navyBF(neck,navel,height){const d=navel-neck;if(!(d>0)||!(height>0))return null;return r1(495/(1.0324-0.19077*Math.log10(d)+0.15456*Math.log10(height))-450)}
function diffFor(bf,height){/* navel minus neck that gives this body fat */return Math.pow(10,(1.0324+0.15456*Math.log10(height)-495/(bf+450))/0.19077)}
const hasTape=b=>b&&num(b.neckCm)!=null&&num(b.navelCm)!=null;
const bfOf=b=>{if(!b)return null;if(b.bodyFat!=null&&b.bodyFat!=='')return +b.bodyFat;const h=goal('height');return hasTape(b)&&h?navyBF(+b.neckCm,+b.navelCm,h):null};

/* ---------- data ---------- */
L.hooks.start.push(()=>{db().collection('body').onSnapshot(s=>{B.body=docs(s).filter(b=>b.date).sort((a,b)=>a.date.localeCompare(b.date));render()},fail);watchMonths()});
L.hooks.render.push(()=>render());
$('#bwSw').addEventListener('click',e=>{const x=e.target.closest('[data-bw]');if(!x)return;localStorage.setItem('bwMode',x.dataset.bw);render()});
function watchMonths(){const need=new Set([B.day.slice(0,7),addDays(B.day,-WIN).slice(0,7)]);
  for(const m of need){if(B.subs.has(m))continue;B.subs.set(m,db().collection(`log/${m}/entries`).onSnapshot(s=>{for(const k of [...B.food.keys()])if(k.startsWith(m))B.food.delete(k);
    for(const d of s.docs){const e=d.data();if(!e.date)continue;const t=B.food.get(e.date)||{kcal:0,sodium:0,sugars:0};t.kcal+=+e.kcal||0;t.sodium+=+e.sodium||0;t.sugars+=+e.sugars||0;B.food.set(e.date,t)}render()},fail))}}
function avg7(d){const lo=addDays(d,-6),v=B.body.filter(b=>b.date>=lo&&b.date<=d&&num(b.weight)!=null).map(b=>+b.weight);return v.length?v.reduce((a,b)=>a+b,0)/v.length:null}

/* ---------- drawing ---------- */
const W=340,PADL=34,PADR=8;
const xFor=(i,n)=>PADL+(n>1?i/(n-1):1)*(W-PADL-PADR);
function axisY(lo,hi,top,bot,step,fmtL){let s='';for(let v=Math.ceil(lo/step)*step;v<=hi+1e-9;v+=step){const y=bot-(v-lo)/(hi-lo||1)*(bot-top);s+=`<line class="gl" x1="${PADL}" x2="${W-PADR}" y1="${y.toFixed(1)}" y2="${y.toFixed(1)}"/><text x="${PADL-6}" y="${(y+4).toFixed(1)}" text-anchor="end">${fmtL(v)}</text>`}return s}
const path=pts=>pts.filter(Boolean).map((p,i)=>(i?'L':'M')+p[0].toFixed(1)+' '+p[1].toFixed(1)).join(' ');
function weightChart(){const days=[...Array(WIN)].map((_,i)=>addDays(B.day,i-WIN+1)),n=days.length;
  const daily=days.map(d=>{const b=B.body.find(x=>x.date===d);return b&&num(b.weight)!=null?+b.weight:null}),av=days.map(avg7);
  const vals=[...daily,...av].filter(v=>v!=null);if(!vals.length)return '<div class="empty">No weigh-ins in these weeks yet.</div>';
  let lo=Math.floor(Math.min(...vals)-0.3),hi=Math.ceil(Math.max(...vals)+0.3);if(hi-lo<2)hi=lo+2;
  const top=12,bot=128,y=v=>bot-(v-lo)/(hi-lo)*(bot-top),step=hi-lo>6?2:1;
  const btop=146,b100=164,bbot=214,by=p=>bbot-Math.min(p,1.3)*(bbot-b100);
  const gk=goal('kcal')||0,gs=goal('sodium')||0,gu=goal('sugars')||0,bw=Math.max(1.5,(W-PADL-PADR)/n/3.6);
  let bars='';days.forEach((d,i)=>{const f=B.food.get(d);if(!f||!f.kcal)return;const x=xFor(i,n);
    [[gk?f.kcal/gk:0,'var(--good)'],[gs?f.sodium/gs:0,'var(--warn)'],[gu?f.sugars/gu:0,'var(--fat)']].forEach(([p,c],k)=>{const yy=by(p);bars+=`<rect x="${(x-1.5*bw+k*bw).toFixed(1)}" y="${yy.toFixed(1)}" width="${(bw*0.9).toFixed(1)}" height="${Math.max(0,bbot-yy).toFixed(1)}" fill="${c}" rx="1"/>`})});
  const dPts=daily.map((v,i)=>v==null?null:[xFor(i,n),y(v)]),aPts=av.map((v,i)=>v==null?null:[xFor(i,n),y(v)]);
  return `<svg class="chart" viewBox="0 0 ${W} 236" role="img" aria-label="Weight over ${WIN} days with 7-day average, and daily calories, sodium and sugar as a percent of target">
   ${axisY(lo,hi,top,bot,step,v=>v)}
   <line x1="${PADL}" x2="${W-PADR}" y1="${b100}" y2="${b100}" stroke="var(--mute)" stroke-dasharray="4 4" stroke-width="1"/><text x="${PADL-6}" y="${b100+4}" text-anchor="end">100%</text>
   ${bars}
   <path d="${path(dPts)}" fill="none" stroke="var(--mute)" stroke-width="1.4" stroke-dasharray="3 3"/>
   <path d="${path(aPts)}" fill="none" stroke="var(--prot)" stroke-width="3" stroke-linejoin="round" stroke-linecap="round"/>
   <text x="${PADL}" y="232">${esc(shortDate(days[0]))}</text><text x="${W-PADR}" y="232" text-anchor="end">${esc(shortDate(days[n-1]))}</text>
  </svg><div class="tiny mute" style="margin-top:6px">kg · <span style="color:var(--prot);font-weight:700">blue</span> = 7-day average · dotted = daily weigh-ins</div><div class="tiny mute">Bars = % of daily target (dashed = 100%) <span class="key" style="background:var(--good)"></span>calories <span class="key" style="background:var(--warn)"></span>sodium <span class="key" style="background:var(--fat)"></span>sugar</div>`}
function lineChart(series,{lo,hi,step,unit,target,label}){const all=series.flatMap(s=>s.pts.map(p=>p[1]));if(!all.length)return '';
  const dates=[...new Set(series.flatMap(s=>s.pts.map(p=>p[0])))].sort(),t0=pd(dates[0]).getTime(),t1=pd(dates[dates.length-1]).getTime(),xr=t=>PADL+(t1>t0?(t-t0)/(t1-t0):1)*(W-PADL-PADR);
  const top=10,bot=150,y=v=>bot-(v-lo)/(hi-lo)*(bot-top);
  return `<svg class="chart" viewBox="0 0 ${W} 176" role="img" aria-label="${esc(label)}">${axisY(lo,hi,top,bot,step,v=>v+unit)}
   ${target!=null?`<line x1="${PADL}" x2="${W-PADR}" y1="${y(target).toFixed(1)}" y2="${y(target).toFixed(1)}" stroke="var(--warn)" stroke-dasharray="5 4" stroke-width="1.5"/>`:''}
   ${series.map(s=>`<path d="${path(s.pts.map(p=>[xr(pd(p[0]).getTime()),y(p[1])]))}" fill="none" stroke="${s.color}" stroke-width="2.5" stroke-linejoin="round"/>${s.pts.map(p=>`<circle cx="${xr(pd(p[0]).getTime()).toFixed(1)}" cy="${y(p[1]).toFixed(1)}" r="2.6" fill="${s.color}"/>`).join('')}`).join('')}
   <text x="${PADL}" y="170">${esc(shortDate(dates[0]))}</text><text x="${W-PADR}" y="170" text-anchor="end">${esc(shortDate(dates[dates.length-1]))}</text></svg>`}


function allTimeChart(){const ws=B.body.filter(x=>num(x.weight)!=null&&x.date<=B.day);if(ws.length<2)return '<div class="empty">Weigh in a few more times to see the long-term line.</div>';
  const d0=ws[0].date,n=Math.round((pd(B.day)-pd(d0))/864e5)+1,X=i=>PADL+(n>1?i/(n-1):1)*(W-PADL-PADR),pts=[];
  for(let i=0;i<n;i++){const v=avg7(addDays(d0,i));if(v!=null)pts.push([X(i),v])}
  const vals=ws.map(x=>+x.weight);let lo=Math.floor(Math.min(...vals)-0.5),hi=Math.ceil(Math.max(...vals)+0.5);if(hi-lo<2)hi=lo+2;const top=12,bot=150,y=v=>bot-(v-lo)/(hi-lo)*(bot-top),step=hi-lo>8?2:1;
  let ticks='';const every=n>400?3:1;let k=0;for(let i=0;i<n;i++){const d=addDays(d0,i);if(d.slice(8)==='01'&&i>8&&i<n-8){if(k++%every===0)ticks+=`<text x="${X(i).toFixed(1)}" y="168" text-anchor="middle">${pd(d).toLocaleDateString('en-AU',{month:'short'})}</text>`}}
  const dots=ws.map(x=>`<circle cx="${X(Math.round((pd(x.date)-pd(d0))/864e5)).toFixed(1)}" cy="${y(+x.weight).toFixed(1)}" r="2" fill="var(--mute)" opacity=".55"/>`).join('');
  const g=goal('weight');
  return `<svg class="chart" viewBox="0 0 ${W} 190" role="img" aria-label="7-day average weight since ${esc(shortDate(d0))}">${axisY(lo,hi,top,bot,step,v=>v)}${g&&g>=lo&&g<=hi?`<line x1="${PADL}" x2="${W-PADR}" y1="${y(g).toFixed(1)}" y2="${y(g).toFixed(1)}" stroke="var(--warn)" stroke-dasharray="5 4" stroke-width="1.5"/>`:''}${dots}
   <path d="${path(pts.map(p=>[p[0],y(p[1])]))}" fill="none" stroke="var(--acc)" stroke-width="3" stroke-linejoin="round" stroke-linecap="round"/>${ticks}
   <text x="${PADL}" y="184">${esc(shortDate(d0))}</text><text x="${W-PADR}" y="184" text-anchor="end">${esc(shortDate(B.day))}</text></svg><div class="tiny mute" style="margin-top:6px">kg · line = 7-day average · dots = each weigh-in${g?' · dashed = goal':''}</div>`}
/* ---------- page ---------- */
function render(){if(!$('#v-body')||!db())return;const d=B.day,t=today();
  $('#bdLabel').textContent=(d===t?'Today · ':'')+shortDate(d);$('#bdNext').disabled=d>=t;
  const rec=B.body.find(b=>b.date===d),last=[...B.body].reverse().find(b=>b.date<=d&&num(b.weight)!=null),a=avg7(d),aw=avg7(addDays(d,-7));
  $('#bwDelta').textContent=a!=null&&aw!=null?`${a-aw>=0?'+':'−'}${fmt(Math.abs(a-aw),1)} kg vs last week`:'';
  const mode=localStorage.getItem('bwMode')==='all'?'all':'recent';document.querySelectorAll('#bwSw [data-bw]').forEach(x=>{const o=x.dataset.bw===mode;x.classList.toggle('on',o);x.setAttribute('aria-pressed',o)});
  if(mode==='all'){const ws=B.body.filter(x=>num(x.weight)!=null&&x.date<=d),first=ws[0]?avg7(ws[0].date):null,now=avg7(d)??(ws.length?+ws[ws.length-1].weight:null);
    $('#bWeight').innerHTML=ws.length?`<div style="font-size:20px;font-weight:700">${now!=null?fmt(now,1)+' kg <span class="small mute" style="font-weight:400">7-day average</span>':''}</div><div class="small mute">${first!=null&&now!=null?`${now-first>=0?'+':'−'}${fmt(Math.abs(now-first),1)} kg since ${esc(shortDate(ws[0].date))} · `:''}${ws.length} weigh-in${ws.length===1?'':'s'}</div><div style="margin-top:10px">${allTimeChart()}</div>`:'<div class="empty">No weigh-ins yet.</div>'}
  else $('#bWeight').innerHTML=`<div style="font-size:20px;font-weight:700">${rec&&num(rec.weight)!=null?fmt(rec.weight,1)+' kg':last?fmt(last.weight,1)+' kg <span class="small mute" style="font-weight:400">last weighed '+esc(shortDate(last.date))+'</span>':'No weigh-ins yet'}</div><div class="small mute">${esc(shortDate(d))}${a!=null?' · 7-day avg '+fmt(a,1)+' kg':''}${goal('weight')?' · goal '+fmt(goal('weight'),1)+' kg':''}</div><div style="margin-top:10px">${weightChart()}</div>`;
  renderTape(rec);
  // body fat
  const h=goal('height'),tg=goal('bodyFat')??15;$('#bfTarget').textContent='Target '+fmt(tg,1)+'%';
  const bfs=B.body.filter(b=>b.date<=d).map(b=>({b,bf:bfOf(b)})).filter(x=>x.bf!=null);
  if(!bfs.length)$('#bFat').innerHTML=`<div class="empty">${h?'Add neck and navel above to work out body fat.':'Add your height and a tape measurement above to work out body fat.'}</div>`;
  else{const cur=bfs[bfs.length-1],prev=bfs[bfs.length-2],first=B.body.map(b=>bfOf(b)).find(v=>v!=null);
    const prog=first!=null&&first>tg?Math.max(0,Math.min(1,(first-cur.bf)/(first-tg))):null,w=+cur.b.weight||0,fat=w*cur.bf/100,lean=w-fat;
    const pw=prev?+prev.b.weight||0:0,pfat=prev?pw*prev.bf/100:null,plean=prev?pw-pfat:null;
    const sgn=v=>(v>=0?'+':'−')+fmt(Math.abs(v),1);let tape='';
    if(hasTape(cur.b)&&h){const dd=cur.b.navelCm-cur.b.neckCm,need=diffFor(tg,h);tape=`<div class="item" style="display:block;padding:10px 12px;margin-top:10px"><b>Navel − neck ${fmt(dd,1)} cm</b><div class="tiny mute">${dd>need?`${fmt(dd-need,1)} cm to go to ${fmt(need,1)} cm (${fmt(tg,1)}%)`:'At or under your target'}</div></div>`}
    $('#bFat').innerHTML=`<div style="font-size:26px;font-weight:700">${fmt(cur.bf,1)}%</div><div class="small mute">${esc(shortDate(cur.b.date))}${hasTape(cur.b)?' · from tape':''}${prev?` · ${sgn(cur.bf-prev.bf)} pts vs ${esc(shortDate(prev.b.date))}`:''}</div>
     ${prog!=null?`<div class="bar" style="margin-top:10px;height:8px"><i style="width:${(prog*100).toFixed(0)}%;background:var(--good);height:8px"></i></div><div class="tiny mute" style="margin-top:4px">${fmt(prog*100)}% of the way from ${fmt(first,1)}% to ${fmt(tg,1)}%</div>`:''}
     ${tape}
     ${w?`<div class="row" style="gap:18px;margin-top:10px"><div><div class="tiny mute">Fat</div><b>${fmt(fat,1)} kg</b>${pfat!=null?` <span class="tiny mute">(${sgn(fat-pfat)})</span>`:''}</div><div><div class="tiny mute">Lean</div><b>${fmt(lean,1)} kg</b>${plean!=null?` <span class="tiny mute">(${sgn(lean-plean)})</span>`:''}</div></div>`:''}
     <div style="margin-top:12px">${lineChart([{pts:bfs.map(x=>[x.b.date,x.bf]),color:'var(--prot)'}],{lo:Math.max(0,Math.floor(Math.min(tg,...bfs.map(x=>x.bf))/5)*5-5),hi:Math.ceil(Math.max(...bfs.map(x=>x.bf))/5)*5+5,step:5,unit:'%',target:tg,label:'Body fat trend with target'})}</div><div class="tiny mute">Body fat % · <span style="color:var(--warn)">dashed</span> = ${fmt(tg,1)}% target</div>`}
  // waist
  const tp=B.body.filter(b=>b.date<=d&&(num(b.navelCm)!=null||num(b.waistCm)!=null)),lt=tp[tp.length-1];
  $('#bwaistNow').textContent=lt?[lt.navelCm,lt.waistCm].filter(v=>num(v)!=null).map(v=>fmt(v,1)).join(' / ')+' cm':'';
  if(!tp.length)$('#bWaist').innerHTML='<div class="empty">Add navel and narrowest waist above to see the trend.</div>';
  else{const vals=tp.flatMap(b=>[b.navelCm,b.waistCm]).map(num).filter(v=>v!=null),lo=Math.floor(Math.min(...vals)/5)*5,hi=Math.ceil(Math.max(...vals)/5)*5+(Math.max(...vals)%5===0?5:0);
    $('#bWaist').innerHTML=lineChart([{pts:tp.filter(b=>num(b.navelCm)!=null).map(b=>[b.date,+b.navelCm]),color:'var(--prot)'},{pts:tp.filter(b=>num(b.waistCm)!=null).map(b=>[b.date,+b.waistCm]),color:'var(--good)'}],{lo,hi:Math.max(hi,lo+10),step:5,unit:'',label:'Navel and narrowest waist over time'})+`<div class="tiny mute"><span style="color:var(--prot);font-weight:700">blue</span> = navel · <span style="color:var(--good);font-weight:700">green</span> = narrowest waist · cm</div>`}}
function renderTape(rec){const f=$('#bTape');if(f.contains(document.activeElement))return;const h=goal('height');
  const v=k=>rec&&rec[k]!=null&&rec[k]!==''?esc(rec[k]):'';
  f.innerHTML=`<div class="between"><h2>Weigh-in / tape</h2><span class="small mute">${esc(shortDate(B.day))}</span></div>
   <form id="tpF" style="display:grid;grid-template-columns:1fr 1fr;gap:10px;margin-top:10px">
    <label style="grid-column:1/-1">Weight kg<input name="weight" inputmode="decimal" value="${v('weight')}" autocomplete="off"></label>
    <div class="small mute" style="grid-column:1/-1">Weekly tape (cm). Body fat is worked out from neck and navel.</div>
    <label>Neck<input name="neckCm" inputmode="decimal" value="${v('neckCm')}" autocomplete="off"></label>
    <label>Navel<input name="navelCm" inputmode="decimal" value="${v('navelCm')}" autocomplete="off"></label>
    <label>Narrowest waist<input name="waistCm" inputmode="decimal" value="${v('waistCm')}" autocomplete="off"></label>
    ${h?'':'<label>Your height cm<input name="height" inputmode="decimal" autocomplete="off"></label>'}
    <div class="small" id="tpBF" style="grid-column:1/-1;min-height:20px"></div>
    <button class="btn" style="grid-column:1/-1">${rec?'Update':'Save'}</button></form>`;
  const fm=$('#tpF');const live=()=>{const hh=h||num(fm.elements.height?.value),bf=navyBF(num(fm.elements.neckCm.value),num(fm.elements.navelCm.value),hh);$('#tpBF').textContent=bf!=null?`Body fat ${fmt(bf,1)}% from this tape`:''};live();fm.oninput=live;
  fm.onsubmit=async e=>{e.preventDefault();const g=k=>num(fm.elements[k].value);const w=g('weight'),neck=g('neckCm'),navel=g('navelCm'),waist=g('waistCm');
    if(w==null&&neck==null&&navel==null&&waist==null){toast('Add a weight or a tape measurement.');return}
    let hh=h;if(!hh&&fm.elements.height){hh=g('height');if(hh){try{await db().doc('settings/goals').set({...S.goals,height:hh,updatedAt:new Date().toISOString()})}catch(err){fail(err);return}}}
    const data={...(rec||{}),date:B.day,source:rec?.source||'app',updatedAt:new Date().toISOString()};delete data.id;
    if(w!=null)data.weight=w;else if(data.weight==null){const l=[...B.body].reverse().find(b=>b.date<B.day&&num(b.weight)!=null);if(l)data.weight=+l.weight}
    for(const [k,val] of [['neckCm',neck],['navelCm',navel],['waistCm',waist]]){if(val!=null)data[k]=val;else delete data[k]}
    const bf=neck!=null&&navel!=null&&hh?navyBF(neck,navel,hh):null;if(bf!=null){data.bodyFat=bf;data.bodyFatSource='tape'}else if(data.bodyFatSource==='tape'||neck!=null||navel!=null){delete data.bodyFat;delete data.bodyFatSource}
    if(data.weight==null){toast('Add a weight for this day.');return}
    try{await db().doc('body/'+B.day).set(data);toast(bf!=null?`Saved: body fat ${fmt(bf,1)}%`:'Weigh-in saved');fm.blur&&document.activeElement.blur()}catch(err){fail(err)}}}
function go(n){const nd=n===0?today():addDays(B.day,n);if(nd>today())return;B.day=nd;watchMonths();document.activeElement?.blur();render()}
$('#bdPrev').onclick=()=>go(-1);$('#bdNext').onclick=()=>go(1);$('#bdLabel').onclick=()=>go(0);
}

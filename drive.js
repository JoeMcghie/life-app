/* Life System: Google Drive sync through a small Apps Script in the user's own Google account.
   Sends only what changed since the last sync and merges back what changed elsewhere (newest change wins).
   Syncs on open, on return to the app, every 5 minutes while open, about 10 s after a change,
   from the Sync button, and pushes changes when the app goes to the background. */
{
const L=window.L;
const {$,esc,S,toast}=L;
const db=()=>L.db;
const D={busy:false,again:false,last:0,timer:null,known:new Map(),err:''};
const dev=()=>S.device||{};
const on=()=>!!(dev().driveUrl&&dev().driveKey);
async function saveDev(p){const cur=(await db().doc('settings/device').get()).data()||{};const n={...cur,...p};await db().doc('settings/device').set(n);S.device=n}
function changed(){const since=dev().drivePushU||'';return db().since(since).filter(r=>r.path!=='settings/device'&&D.known.get(r.path)!==r.u)}
const okUrl=u=>/^https:\/\/script\.google(usercontent)?\.com\/macros\/s\/[A-Za-z0-9_\-]+\/exec$/.test(u);

/* ---------- bar button and status ---------- */
function setState(st,msg){const b=$('#syncBtn');if(!b)return;b.dataset.st=st;const lab={off:'Sync not set up',busy:'Syncing',ok:'Synced',err:'Sync problem',offline:'Offline'}[st]||'Sync';
  b.setAttribute('aria-label',lab+(msg?': '+msg:''));b.querySelector('span').textContent=st==='busy'?'Syncing':st==='err'?'Retry':st==='offline'?'Offline':'Sync';renderCard()}
function ago(iso){if(!iso)return 'never';const s=Math.round((Date.now()-Date.parse(iso))/1000);return s<60?'just now':s<3600?Math.round(s/60)+' min ago':s<86400?Math.round(s/3600)+' h ago':new Date(iso).toLocaleDateString('en-AU',{day:'numeric',month:'short'})}

/* ---------- sync ---------- */
async function sync(why){
  if(!db())return;if(!on()){setState('off');if(why==='button'){location.hash='data';setTimeout(()=>$('#drUrl')?.focus(),80)}return}
  if(D.busy){D.again=true;return}
  if(navigator.onLine===false){setState('offline');return}
  D.busy=true;D.last=Date.now();clearTimeout(D.timer);D.timer=null;setState('busy');
  try{const docs=changed();let maxU=dev().drivePushU||'';for(const r of docs)if(r.u>maxU)maxU=r.u;
    const res=await fetch(dev().driveUrl,{method:'POST',body:JSON.stringify({key:dev().driveKey,since:dev().driveSince||'',device:dev().id||'',docs}),redirect:'follow',cache:'no-store'});
    const text=await res.text();let j;try{j=JSON.parse(text)}catch{throw new Error(/<html/i.test(text)?'The script address did not answer as expected. Check it was deployed with access for Anyone.':'Drive sent something unexpected.')}
    if(!j.ok)throw new Error(j.error||'Drive did not accept the sync.');
    for(const r of docs)D.known.set(r.path,r.u);
    const list=(j.docs||[]).filter(x=>x&&x.path!=='settings/device');let got={added:0,updated:0};
    if(list.length){for(const r of list)D.known.set(r.path,r.u);got=await db().merge(list)}
    await saveDev({driveSince:j.now||dev().driveSince||'',drivePushU:maxU,driveLast:new Date().toISOString(),driveErr:''});D.err='';
    setState('ok');if(why==='button'||why==='setup')toast(got.added+got.updated?`Synced: ${got.added+got.updated} item${got.added+got.updated===1?'':'s'} from Drive`:docs.length?`Synced ${docs.length} change${docs.length===1?'':'s'} to Drive`:'Up to date with Drive')}
  catch(e){D.err=e&&e.message&&!/fetch|network|load/i.test(e.message)?e.message:"Couldn't reach Google Drive. It will try again.";setState(navigator.onLine===false?'offline':'err',D.err);if(why==='button'||why==='setup')toast(D.err)}
  finally{D.busy=false;if(D.again){D.again=false;setTimeout(()=>sync('again'),400)}else soon()}}
function pushOnHide(){if(!on()||D.busy)return;const docs=changed();if(!docs.length)return;const body=JSON.stringify({key:dev().driveKey,push:true,device:dev().id||'',docs});
  if(body.length>60000)return;try{if(navigator.sendBeacon)navigator.sendBeacon(dev().driveUrl,new Blob([body],{type:'text/plain;charset=UTF-8'}));else fetch(dev().driveUrl,{method:'POST',body,keepalive:true,mode:'no-cors'})}catch(e){}}
function soon(){if(!on()||D.timer||D.busy||D.err)return;if(!changed().length)return;D.timer=setTimeout(()=>{D.timer=null;sync('change')},10000)}

/* ---------- setup card on Goals and data ---------- */
function renderCard(){const c=$('#driveCard');if(!c||c.contains(document.activeElement))return;const d=dev();
  c.innerHTML=`<h2>Google Drive sync</h2><p class="small mute" style="margin:6px 0 10px">Keeps this ${/iPhone|iPad|Android/i.test(navigator.userAgent)?'phone':'device'} in step with a master copy in your Google Drive, through the Life System script in your Google account. It syncs when the app opens, every 5 minutes while it's open, after you save something, and when you leave the app.</p>
   <label>Script web app address<input id="drUrl" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="https://script.google.com/macros/s/…/exec" value="${esc(d.driveUrl||'')}"></label>
   <label style="margin-top:8px">Sync key<input id="drKey" autocomplete="off" autocapitalize="off" spellcheck="false" value="${esc(d.driveKey||'')}"></label>
   <div class="row" style="margin-top:10px"><button class="btn" id="drSave">${on()?'Save and sync':'Save and sync'}</button>${on()?'<button class="ghost danger" id="drOff">Stop on this device</button>':''}</div>
   <div class="small ${D.err?'':'mute'}" style="margin-top:8px;${D.err?'color:var(--warn)':''}">${on()?(D.err?esc(D.err):'Last synced '+esc(ago(d.driveLast))+'.'):'Not set up on this device yet.'}</div>`;
  $('#drSave').onclick=async()=>{const url=$('#drUrl').value.trim(),key=$('#drKey').value.trim();if(!okUrl(url)){toast('Paste the Web app address from the script. It ends in /exec.');return}if(key.length<16){toast('Paste the sync key the script showed.');return}
    const fresh=url!==d.driveUrl||key!==d.driveKey;await saveDev({driveUrl:url,driveKey:key,...(fresh?{driveSince:'',drivePushU:''}:{})});if(fresh)D.known.clear();document.activeElement?.blur();sync('setup')};
  const off=$('#drOff');if(off)off.onclick=()=>L.confirmBox('Stop Google Drive sync?','This device stops syncing with Drive. Your data stays on this device and in Drive.','Stop',async()=>{await saveDev({driveUrl:'',driveKey:'',driveSince:'',drivePushU:'',driveErr:''});D.err='';setState('off')})}

/* ---------- wiring ---------- */
$('#syncBtn').onclick=()=>sync('button');
L.hooks.start.push(()=>{setState(on()?'ok':'off');db().watch(()=>soon());setTimeout(()=>sync('open'),600)});
L.hooks.route.push(v=>{if(v==='data')renderCard()});
document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='hidden')pushOnHide();else if(Date.now()-D.last>20000)sync('return')});
addEventListener('pagehide',pushOnHide);
addEventListener('online',()=>sync('online'));
setInterval(()=>{if(document.visibilityState==='visible')sync('timer')},5*60*1000);
L.drive={sync};
}

/* Life System local store.
   Keeps every item on this device in IndexedDB, with an "updated" time stamp
   on each one and a marker for deleted items, so two copies can be merged
   later (the newer change wins). The API mirrors a small document store:
   db.doc('tasks/abc').set({...}), db.collection('tasks').where(...).onSnapshot(fn). */
(function(){
const DBNAME='lifesystem',STORE='docs';
const clone=o=>o==null?o:JSON.parse(JSON.stringify(o));
const parent=p=>p.split('/').slice(0,-1).join('/');
const okPath=(p,even)=>typeof p==='string'&&p.length<1000&&p.split('/').every(s=>/^[A-Za-z0-9_\-.~:@+]{1,200}$/.test(s)&&s!=='.'&&s!=='..')&&(p.split('/').length%2===0)===even;
let lastStamp='';
function stamp(){let s=new Date().toISOString();if(s<=lastStamp){const t=new Date(Date.parse(lastStamp)+1);s=t.toISOString()}lastStamp=s;return s}

function openIDB(){return new Promise((res,rej)=>{if(!self.indexedDB)return rej(new Error('no-indexeddb'));const r=indexedDB.open(DBNAME,1);
  r.onupgradeneeded=()=>{const db=r.result;if(!db.objectStoreNames.contains(STORE))db.createObjectStore(STORE,{keyPath:'path'})};
  r.onsuccess=()=>res(r.result);r.onerror=()=>rej(r.error);r.onblocked=()=>rej(new Error('blocked'))})}

async function open(){
  const idb=await openIDB();
  const recs=new Map();// path -> {path,data,u,del}
  await new Promise((res,rej)=>{const tx=idb.transaction(STORE,'readonly');const q=tx.objectStore(STORE).openCursor();
    q.onsuccess=()=>{const c=q.result;if(c){recs.set(c.value.path,c.value);c.continue()}else res()};q.onerror=()=>rej(q.error)});
  const listeners=new Set();let pending=false;
  function notify(){if(pending)return;pending=true;queueMicrotask(()=>{pending=false;for(const l of [...listeners])try{l()}catch(e){console.error(e)}})}
  let chain=Promise.resolve();
  function persist(list){const p=chain.then(()=>new Promise((res,rej)=>{const tx=idb.transaction(STORE,'readwrite');const st=tx.objectStore(STORE);for(const r of list)st.put(r);tx.oncomplete=()=>res();tx.onerror=()=>rej(tx.error);tx.onabort=()=>rej(tx.error||new Error('abort'))}));chain=p.catch(()=>{});return p}
  function put(path,data,del){const r={path,data:del?null:clone(data),u:stamp(),del:!!del};recs.set(path,r);notify();return persist([r])}
  const live=p=>{const r=recs.get(p);return r&&!r.del?r:null};
  const snapDoc=(path)=>{const r=live(path);const d=r?Object.freeze(clone(r.data)):undefined;return{id:path.split('/').pop(),exists:!!r,data:()=>d,updatedAt:r?.u,metadata:{fromCache:false,hasPendingWrites:false}}};

  function doc(path){if(!okPath(path,true))throw new TypeError('Bad item path: '+path);return{id:path.split('/').pop(),path,
    async get(){return snapDoc(path)},
    set(data){if(!data||typeof data!=='object'||Array.isArray(data))return Promise.reject({code:'invalid_argument'});return put(path,data)},
    update(data){const r=live(path);if(!r)return Promise.reject({code:'invalid_argument',message:'missing'});const n={...r.data};for(const [k,v] of Object.entries(data)){if(v&&v.__delete__)delete n[k];else n[k]=v}return put(path,n)},
    delete(){if(!recs.has(path))return Promise.resolve();return put(path,null,true)},
    onSnapshot(next,err){let last;const l=()=>{const r=recs.get(path);const key=r?r.u:'none';if(key!==last){last=key;next(snapDoc(path))}};listeners.add(l);setTimeout(l,0);return()=>listeners.delete(l)},
    collection(c){return collection(path+'/'+c)}}}

  function query(col,filters,ord,lim){
    const run=()=>{let ds=[];for(const r of recs.values())if(!r.del&&parent(r.path)===col)ds.push(r);
      ds=ds.filter(r=>filters.every(([f,op,v])=>{const x=r.data?.[f];switch(op){case'==':return x===v;case'!=':return x!==v;case'<':return x<v;case'<=':return x<=v;case'>':return x>v;case'>=':return x>=v;case'in':return v.includes(x);case'not-in':return !v.includes(x);case'array-contains':return Array.isArray(x)&&x.includes(v);default:return true}}));
      if(ord){const [f,dir]=ord;ds.sort((a,b)=>{const x=a.data?.[f],y=b.data?.[f];if(x===y)return 0;if(x==null)return 1;if(y==null)return -1;return (x<y?-1:1)*(dir==='desc'?-1:1)})}else ds.sort((a,b)=>a.path<b.path?-1:1);
      if(lim)ds=ds.slice(0,lim);const docs=ds.map(r=>snapDoc(r.path));return{docs,size:docs.length,empty:!docs.length,docChanges:()=>[],metadata:{fromCache:false}}};
    return{path:col,where(f,op,v){return query(col,[...filters,[f,op,v]],ord,lim)},orderBy(f,d='asc'){return query(col,filters,[f,d],lim)},limit(n){return query(col,filters,ord,n)},
      async get(){return run()},
      onSnapshot(next){let last;const l=()=>{const s=run();const key=s.docs.map(d=>d.id+'@'+recs.get(col+'/'+d.id).u).join('|');if(key!==last){last=key;next(s)}};listeners.add(l);setTimeout(l,0);return()=>listeners.delete(l)},
      doc(id){return doc(col+'/'+(id||newId()))},
      async add(data){const d=doc(col+'/'+newId());await d.set(data);return d}}}
  function collection(path){if(!okPath(path,false))throw new TypeError('Bad list path: '+path);return query(path,[],null,null)}

  /* many writes in one go (imports): [{path, data}] or [{path, del:true}] */
  function setMany(list){const out=[];for(const e of list){if(!okPath(e.path,true))throw new TypeError('Bad item path: '+e.path);if(e.del&&!recs.has(e.path))continue;const r={path:e.path,data:e.del?null:clone(e.data),u:stamp(),del:!!e.del};recs.set(e.path,r);out.push(r)}if(!out.length)return Promise.resolve();notify();return persist(out)}
  /* whole-store helpers for backup, restore and merge */
  function exportAll(){return [...recs.values()].map(clone)}
  async function merge(list){let added=0,updated=0,skipped=0;const out=[];
    for(const r of list){if(!r||!okPath(r.path,true))continue;const del=!!r.del;const data=del?null:r.data;if(!del&&(!data||typeof data!=='object'||Array.isArray(data)))continue;
      const u=typeof r.u==='string'&&!isNaN(Date.parse(r.u))?new Date(r.u).toISOString():null;if(!u)continue;
      const cur=recs.get(r.path);if(cur&&cur.u>=u){skipped++;continue}
      if(cur&&!cur.del)updated++;else if(!del)added++;const n={path:r.path,data:clone(data),u,del};recs.set(r.path,n);out.push(n)}
    if(out.length){await persist(out);notify()}return{added,updated,skipped,changed:out.length}}
  function since(u){const o=[];for(const r of recs.values())if(r.u>u)o.push(clone(r));return o}
  function watch(fn){listeners.add(fn);return()=>listeners.delete(fn)}
  return{doc,collection,exportAll,merge,setMany,since,watch,count:()=>[...recs.values()].filter(r=>!r.del).length};
}
function newId(){return Date.now().toString(36)+Math.random().toString(36).slice(2,8)}
self.LocalDB={open,newId};
})();

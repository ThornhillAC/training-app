/* Keeps everything on this device: documents and photos live in IndexedDB. */
window.LOCAL={urls:{},can:false,ok(){return'Saved on this iPad.'+(this.can?' Ready to use offline.':'')},standalone:navigator.standalone===true||matchMedia('(display-mode: standalone)').matches};
{
const rq=r=>new Promise((ok,no)=>{r.onsuccess=()=>ok(r.result);r.onerror=()=>no(r.error)});
const open=new Promise((ok,no)=>{const r=indexedDB.open('training-log',1);r.onupgradeneeded=()=>{r.result.createObjectStore('docs');r.result.createObjectStore('blobs')};r.onsuccess=()=>ok(r.result);r.onerror=()=>no(r.error)});
const tx=async(st,mode,fn)=>{const d=await open,t=d.transaction(st,mode),v=await fn(t.objectStore(st));if(mode==='readwrite')await new Promise((ok,no)=>{if(t.error)no(t.error);t.oncomplete=ok;t.onerror=t.onabort=()=>no(t.error)});return v};
const all=async st=>{const d=await open,s=d.transaction(st).objectStore(st),[k,v]=await Promise.all([rq(s.getAllKeys()),rq(s.getAll())]);return k.map((x,i)=>[x,v[i]])};
const mix=(a,b)=>{for(const k in b)b[k]&&typeof b[k]==='object'&&!Array.isArray(b[k])?mix(a[k]&&typeof a[k]==='object'?a[k]:(a[k]={}),b[k]):a[k]=b[k];return a};
const write=(p,fn)=>new Promise(async(ok,no)=>{try{const t=(await open).transaction('docs','readwrite'),s=t.objectStore('docs'),g=s.get(p);let bad;g.onsuccess=()=>{const v=fn(g.result);if(v===undefined)bad={code:'invalid_argument'};else s.put(v,p)};t.oncomplete=()=>bad?no(bad):ok();t.onerror=t.onabort=()=>no(t.error||{code:'unavailable'})}catch(e){no(e)}});
const show=(id,b)=>LOCAL.urls[id]=URL.createObjectURL(new Blob([b.data],{type:b.type}));
LOCAL.ready=all('blobs').then(r=>r.forEach(([id,b])=>show(id,b)));
const db={doc:p=>({get:async()=>{const v=await tx('docs','readonly',s=>rq(s.get(p)));return{exists:v!==undefined,data:()=>v}},set:d=>write(p,()=>d),update:d=>write(p,o=>o===undefined?undefined:mix(o,d))}),
 collection:c=>({limit:()=>({onSnapshot:(f,bad)=>{LOCAL.ready.then(()=>all('docs')).then(r=>f({docs:r.filter(x=>x[0].startsWith(c+'/')).map(x=>({id:x[0].slice(c.length+1),data:()=>x[1]})),metadata:{fromCache:false}})).catch(bad)}})})};
const assets={upload:async b=>{const id='p'+Date.now()+Math.random().toString(36).slice(2,7),v={data:await b.arrayBuffer(),type:b.type};await tx('blobs','readwrite',s=>rq(s.put(v,id)));show(id,v);return{id}},
 delete:async id=>{await tx('blobs','readwrite',s=>rq(s.delete(id)));URL.revokeObjectURL(LOCAL.urls[id]);delete LOCAL.urls[id]}};
const save=async({filename,data})=>{const f=new File([data],filename,{type:data.type});if(navigator.canShare?.({files:[f]}))return navigator.share({files:[f]});const a=document.createElement('a');a.href=URL.createObjectURL(f);a.download=filename;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),6e4)};
window.claude={use:async n=>({db,assets,downloads:{save}})[n]||null};
const b64=b=>new Promise((ok,no)=>{const r=new FileReader();r.onload=()=>ok(r.result.split(',')[1]);r.onerror=()=>no(r.error);r.readAsDataURL(new Blob([b]))});
LOCAL.backup=async()=>{const parts=['{"app":"training-log","v":1,"docs":',JSON.stringify(Object.fromEntries(await all('docs'))),',"photos":{'];let i=0;for(const[id,b]of await all('blobs'))parts.push((i++?',':'')+JSON.stringify(id)+':'+JSON.stringify({type:b.type,data:await b64(b.data)}));parts.push('}}');return new Blob(parts,{type:'application/json'})};
LOCAL.restore=async file=>{const j=JSON.parse(await file.text());if(j.app!=='training-log'||!j.docs)throw new Error('this is not a backup from this app');
 const ph=Object.entries(j.photos||{}).map(([id,p])=>[id,{type:p.type,data:Uint8Array.from(atob(p.data),c=>c.charCodeAt(0)).buffer}]);
 const t=(await open).transaction(['docs','blobs'],'readwrite'),d=t.objectStore('docs'),b=t.objectStore('blobs');d.clear();b.clear();Object.entries(j.docs).forEach(([k,v])=>d.put(v,k));ph.forEach(([k,v])=>b.put(v,k));
 await new Promise((ok,no)=>{t.oncomplete=ok;t.onerror=t.onabort=()=>no(t.error)})};
LOCAL.save=save;
navigator.storage?.persist?.().catch(()=>{});
if('serviceWorker'in navigator)LOCAL.offline=navigator.serviceWorker.register('sw.js').then(()=>navigator.serviceWorker.ready).then(()=>true).catch(()=>false);
}

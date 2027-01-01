/* Keeps everything on this device: documents and photos live in IndexedDB. */
let gw='me';try{gw=localStorage.getItem('gymwho')||'me'}catch{}
window.LOCAL={who:gw,meta:{list:[{id:'me',name:'Me'}]},plan:null,key:k=>gw==='me'?k:k+'-'+gw,name(){return this.meta.list.find(x=>x.id===this.who)?.name||'Me'},urls:{},can:false,ok(){return'Saved on this iPad.'+(this.can?' Ready to use offline.':'')},standalone:navigator.standalone===true||matchMedia('(display-mode: standalone)').matches};
{
const rq=r=>new Promise((ok,no)=>{r.onsuccess=()=>ok(r.result);r.onerror=()=>no(r.error)});
const open=new Promise((ok,no)=>{const r=indexedDB.open('training-log',1);r.onupgradeneeded=()=>{r.result.createObjectStore('docs');r.result.createObjectStore('blobs')};r.onsuccess=()=>ok(r.result);r.onerror=()=>no(r.error)});
const tx=async(st,mode,fn)=>{const d=await open,t=d.transaction(st,mode),v=await fn(t.objectStore(st));if(mode==='readwrite')await new Promise((ok,no)=>{if(t.error)no(t.error);t.oncomplete=ok;t.onerror=t.onabort=()=>no(t.error)});return v};
const all=async st=>{const d=await open,s=d.transaction(st).objectStore(st),[k,v]=await Promise.all([rq(s.getAllKeys()),rq(s.getAll())]);return k.map((x,i)=>[x,v[i]])};
const mix=(a,b)=>{for(const k in b)b[k]&&typeof b[k]==='object'&&!Array.isArray(b[k])?mix(a[k]&&typeof a[k]==='object'?a[k]:(a[k]={}),b[k]):a[k]=b[k];return a};
const write=(p,fn)=>new Promise(async(ok,no)=>{try{const t=(await open).transaction('docs','readwrite'),s=t.objectStore('docs'),g=s.get(p);let bad;g.onsuccess=()=>{const v=fn(g.result);if(v===undefined)bad={code:'invalid_argument'};else s.put(v,p)};t.oncomplete=()=>bad?no(bad):ok();t.onerror=t.onabort=()=>no(t.error||{code:'unavailable'})}catch(e){no(e)}});
const show=(id,b)=>LOCAL.urls[id]=URL.createObjectURL(new Blob([b.data],{type:b.type}));
LOCAL.ready=all('blobs').then(r=>r.forEach(([id,b])=>show(id,b)));
/* Other people's documents sit under their own prefix. The first person keeps the original paths. */
const pre=w=>w==='me'?'':'u~'+w+'/',mine=p=>pre(LOCAL.who)+p;
LOCAL.start=tx('docs','readonly',s=>rq(s.get('people/list'))).then(async m=>{if(m?.list?.length)LOCAL.meta=m;if(!LOCAL.meta.list.some(x=>x.id===LOCAL.who)){try{localStorage.setItem('gymwho','me')}catch{}location.reload();return new Promise(()=>{})}LOCAL.plan=await tx('docs','readonly',s=>rq(s.get(mine('plan/current'))))||null}).catch(()=>{});
const saveM=async m=>{await write('people/list',()=>m);LOCAL.meta=m};
LOCAL.open=w=>{try{localStorage.setItem('gymwho',w)}catch{}location.hash='today';location.reload()};
LOCAL.add=async name=>{const id=Date.now().toString(36)+Math.random().toString(36).slice(2,5);await saveM({...LOCAL.meta,list:[...LOCAL.meta.list,{id,name}]});return id};
const edit=(id,o)=>saveM({...LOCAL.meta,list:LOCAL.meta.list.map(x=>x.id===id?{...x,...o}:x)});
LOCAL.look=o=>edit(LOCAL.who,o);
LOCAL.rename=(id,name)=>edit(id,{name});
/* Before a plan changes, mark what the old one asked for: every day of past weeks with a log, and each logged day of this week. */
const weekNo=st=>st?Math.max(1,Math.floor((Date.now()-new Date(st+'T00:00').getTime())/6048e5)+1):1;
const stampOld=(docs,P,to)=>{const from=docs.get(P+'plan/current');if(!from)return[];let A,B;try{A=PLAN.load(from);B=PLAN.load(to)}catch{return[]}
 const setsIn=(C,id,w)=>{let i=0,e=C.phases[0].weeks;while(w>e&&i<C.phases.length-1)e+=C.phases[++i].weeks;const ev=C.easyEvery??5,n=C.EX[id].sets[i];return ev>0&&w%ev===0&&n?Math.max(1,Math.ceil(n*.6)):n},day=(C,d,w)=>({t:C.DAYS[d].t,s:C.DAYS[d].s,x:Object.fromEntries(C.DAYS[d].ex.map(x=>[x,setsIn(C,x,w)]))});
 const now=weekNo(docs.get(P+'settings/main')?.start||to.start),logged=s=>Object.values(s?.ex||{}).some(x=>Object.values(x).some(y=>y?.done)),key=(w,d)=>P+'sessions/w'+String(w).padStart(2,'0')+'d'+(d+1),weeks=new Set([...docs].filter(([k,s])=>k.startsWith(P+'sessions/')&&(logged(s)||s.sport||s.cardio?.min)).map(([,s])=>s.w)),out=[];
 for(const w of weeks)for(let d=0;d<7;d++){const s=docs.get(key(w,d));if(s?.pl||(w>=now&&!logged(s)))continue;const a=day(A,d,w);if(JSON.stringify(a)!==JSON.stringify(day(B,d,w)))out.push([key(w,d),{...(s||{w,d}),pl:a}])}return out};
LOCAL.setPlan=async(id,j)=>{const p=stampOld(new Map(await all('docs')),pre(id),j);for(const[k,v]of p)await write(k,()=>v);await write(pre(id)+'plan/current',()=>j);await edit(id,{plan:j.title})};
/* Adds or updates several people in one go: all of it saves, or none of it. */
LOCAL.addFamily=async(people,me)=>{const nums=o=>Object.fromEntries(['kg','cm','age'].filter(k=>typeof o?.[k]==='number').map(k=>[k,o[k]])),docs=new Map(await all('docs')),have=new Set(docs.keys()),list=LOCAL.meta.list.map(x=>({...x})),puts=[];
 if(me){if(me.name&&list[0].name==='Me')list[0].name=String(me.name).slice(0,16);if(!have.has('settings/main')&&Object.keys(nums(me)).length)puts.push(['settings/main',nums(me)])}
 people.forEach((x,i)=>{let p=x.to&&list.find(y=>y.id===x.to);if(!p){p={id:Date.now().toString(36)+i+Math.random().toString(36).slice(2,5)};list.push(p)}Object.assign(p,{name:x.name.slice(0,16),key:x.key,plan:x.plan.title});puts.push(...stampOld(docs,pre(p.id),x.plan),[pre(p.id)+'plan/current',x.plan]);const sk=pre(p.id)+'settings/main',cur=docs.get(sk),o=cur?{...cur}:nums(x.setup);
  /* a starting week from the file, only if this person has not set their own */
  const ls=Object.entries(cur?.lay||{}).filter(y=>y[1]).sort((a,b)=>b[0].slice(1)-a[0].slice(1)),was=ls[0]?.[1];
  if(/^[0-6]{7}:[0-4]{7}$/.test(x.week||'')&&(!was||(x.weekWas||[]).includes(was))){const n=weekNo(cur?.start||x.plan.start),od=(was||'0123456').slice(0,7),mv=[...od].filter((c,i)=>c!==x.week[i]),lg=mv.some(c=>have.has(pre(p.id)+'sessions/w'+String(n).padStart(2,'0')+'d'+(+c+1)));o.lay={...Object.fromEntries(ls.filter(y=>+y[0].slice(1)<n)),['w'+(lg?n+1:n)]:x.week,...(lg&&was&&ls[0][0]==='w'+n?{['w'+n]:was}:{})}}
  if(Object.keys(o).length)puts.push([sk,o])});
 const m={...LOCAL.meta,list},t=(await open).transaction('docs','readwrite'),s=t.objectStore('docs');puts.forEach(([k,v])=>s.put(v,k));s.put(m,'people/list');await new Promise((ok,no)=>{t.oncomplete=ok;t.onerror=t.onabort=()=>no(t.error)});LOCAL.meta=m};
LOCAL.setBak=d=>saveM({...LOCAL.meta,bak:d});
LOCAL.remove=async id=>{if(id==='me')return;const P=pre(id),d=(await all('docs')).filter(x=>x[0].startsWith(P)),ph=d.filter(x=>x[0].startsWith(P+'photos/')&&x[1].asset).map(x=>x[1].asset);
 const t=(await open).transaction(['docs','blobs'],'readwrite');d.forEach(x=>t.objectStore('docs').delete(x[0]));ph.forEach(x=>t.objectStore('blobs').delete(x));await new Promise((ok,no)=>{t.oncomplete=ok;t.onerror=t.onabort=()=>no(t.error)});try{localStorage.removeItem('gympend-'+id)}catch{}await saveM({...LOCAL.meta,list:LOCAL.meta.list.filter(x=>x.id!==id)})};
const db={doc:n=>{const p=mine(n);return({get:async()=>{const v=await tx('docs','readonly',s=>rq(s.get(p)));return{exists:v!==undefined,data:()=>v}},set:d=>write(p,()=>d),update:d=>write(p,o=>o===undefined?undefined:mix(o,d))})},
 collection:n=>({limit:()=>({onSnapshot:(f,bad)=>{LOCAL.ready.then(()=>all('docs')).then(r=>{const c=mine(n);f({docs:r.filter(x=>x[0].startsWith(c+'/')).map(x=>({id:x[0].slice(c.length+1),data:()=>x[1]})),metadata:{fromCache:false}})}).catch(bad)}})})};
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

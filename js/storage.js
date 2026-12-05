// storage subsystem. Dependencies are supplied by main.js through ctx.
export function init(ctx){
async function db(){return new Promise((ok,no)=>{const q=indexedDB.open('virtual-worlds',2);q.onupgradeneeded=()=>{const d=q.result;if(!d.objectStoreNames.contains('world'))d.createObjectStore('world');if(!d.objectStoreNames.contains('models'))d.createObjectStore('models',{keyPath:'id'});if(!d.objectStoreNames.contains('scenes'))d.createObjectStore('scenes',{keyPath:'id'});};q.onsuccess=()=>ok(q.result);q.onerror=()=>no(q.error);});}
async function save(data){const d=await db();await new Promise((ok,no)=>{const t=d.transaction('world','readwrite');t.objectStore('world').put(data,'latest');t.oncomplete=ok;t.onerror=()=>no(t.error);});d.close();}

function storeOp(store,mode,fn){return db().then(d=>new Promise((ok,no)=>{const t=d.transaction(store,mode),q=fn(t.objectStore(store));t.oncomplete=()=>{d.close();ok(q.result);};t.onabort=t.onerror=()=>{d.close();no(t.error||q.error);};}));}
const getRecord=(s,k)=>storeOp(s,'readonly',o=>o.get(k)),putRecord=(s,v)=>storeOp(s,'readwrite',o=>o.put(v)),allRecords=s=>storeOp(s,'readonly',o=>o.getAll());

Object.assign(ctx,{db,save,getRecord,putRecord,allRecords});
}

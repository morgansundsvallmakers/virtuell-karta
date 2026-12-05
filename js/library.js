// library subsystem. Dependencies are supplied by main.js through ctx.
export function init(ctx){
function refreshModels(){const old=ctx.$('modelList').value;ctx.$('modelList').replaceChildren();for(const m of ctx.models.values()){if(m.kind!=='object')continue;const o=document.createElement('option');o.value=m.id;o.textContent=m.name;ctx.$('modelList').append(o);}if(ctx.models.has(old))ctx.$('modelList').value=old;syncPortable();}
async function asset(data,name,kind){const m={id:ctx.uid(),name,kind,data};await ctx.putRecord('models',m);ctx.models.set(m.id,m);refreshModels();return m;}

function modelName(id){return (ctx.models.get(id)?.name||'föremål').replace(/\.glb$/i,'');}
function isPortable(m){return m?.portable===true||(m?.portable===undefined&&/kaffemugg|mug|kopp/i.test(m?.name||''));}
function syncPortable(){ctx.$('portable').checked=isPortable(ctx.models.get(ctx.$('modelList').value));}

const libraryReady=(async()=>{for(const m of await ctx.allRecords('models'))ctx.models.set(m.id,m);refreshModels();})().catch(e=>ctx.status('Modellbibliotek: '+e.message));

Object.assign(ctx,{refreshModels,asset,modelName,isPortable,syncPortable,libraryReady});
}

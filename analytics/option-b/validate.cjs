// Semantic checks for this example profile, not a full DBAPI implementation.
const assert=require('node:assert/strict')
const {compact}=require('../../tools/flags.cjs')
const object=v=>v!==null&&typeof v==='object'&&!Array.isArray(v)
function assemble(a,b,p='#'){
 if(object(a)&&object(b)){
  const out=structuredClone(a)
  for(const [k,v] of Object.entries(b)){
   assert(!['__proto__','constructor','prototype'].includes(k))
   out[k]=Object.hasOwn(a,k)?assemble(a[k],v,p+'/'+k):structuredClone(v)
  }
  return out
 }
 assert.deepEqual(a,b,'Conflicting declarations at '+p)
 return structuredClone(a)
}
function resolve(doc,p){
 assert(p.startsWith('#/'))
 return p.slice(2).split('/').reduce((o,k)=>{
   k=k.replaceAll('~1','/').replaceAll('~0','~')
   assert(Object.hasOwn(o,k),'Missing '+p)
   return o[k]
 },doc)
}
function validate(d){
 d=compact(d)
 assert.equal(d.dbapi,'0.2.0-proposal')
 assert(d.database.type&&d.database.version&&d.info.title&&d.info.version)
 const ids=new Set()
 for(const k of Object.keys(d))assert(['dbapi','info','database','components','tables','collections','keyPatterns','operations'].includes(k),k)
 for(const group of ['tables','collections','keyPatterns'])for(const e of Object.values(d[group]||{})){
  assert(e.id&&!ids.has(e.id));ids.add(e.id)
  assert(Array.isArray(e.actions)&&['open','closed'].includes(e.shape))
  for(const [key,p] of Object.entries(e.properties)){
   assert(p.nativeType&&p.type)
   assert(!Object.hasOwn(p,'presence'),key+' uses legacy presence')
   if(p.document){
    resolve(d,p.document.$ref)
    for(const c of p.document.validation.via)assert(e.constraints[c])
   }
  }
  for(const k of Object.values(e.keys)){
   assert(!(k.unique&&k.validation.mode!=='native'))
   for(const f of k.fields)assert(k.source==='system'?f==='_id':k.source==='parameters'?e.parameters[f]:e.properties[f])
  }
  for(const c of Object.values(e.constraints||{}))for(const f of c.fields||[])assert(e.properties[f])
  for(const ix of Object.values(e.indexes||{}))for(const k of ix.keys)assert(e.properties[k.field])
 }
 for(const op of Object.values(d.operations)){
  const schema=resolve(d,op.inputs.$ref)
  assert(op.command.language&&op.result.decode)
  if(op.result.schema)resolve(d,op.result.schema.$ref)
  for(const p of [...op.reads||[],...op.writes||[]])resolve(d,p)
  const used=new Set()
  function scan(v){
   if(typeof v==='string'){
    if(v.startsWith('$inputs.'))used.add(v.slice(8))
    for(const [,f] of v.matchAll(/\{(\w+)\}/g))used.add(f)
   }else if(v&&typeof v==='object'){
    if(v.key)scan(resolve(d,v.key).address.template)
    for(const x of Object.values(v))scan(x)
   }
  }
  scan(op.command)
  assert.deepEqual(used,new Set(schema.required))
 }
 return true
}
module.exports={assemble,validate,resolve}

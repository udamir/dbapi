// Validate the DBAPI envelope only. Vendor payloads belong to dialect adapters.
const assert=require('node:assert/strict')
const map=v=>v!==null&&typeof v==='object'&&!Array.isArray(v)
const meta=new Set(['id','name','namespace','catalog','description','comment','owner','dependsOn','actions','target'])
const maps=new Set('properties systemFields paths values constraints indexes keys triggers rules policies projections lifecycle objects parameters assignments'.split(' '))
const literal=new Set(['literal','schema','components','command','examples','settings','serialization','attributes'])
function expression(x,path,extension=false){
 assert(map(x)&&Object.hasOwn(x,'value')&&typeof x.language==='string'&&x.language.trim(),path+' requires language and value')
 for(const k of Object.keys(x))assert(['language','value'].includes(k)||(extension&&meta.has(k)),path+' unexpected '+k)
 if(!extension&&/sql$/i.test(x.language)){
   assert(typeof x.value==='string',path+' requires SQL text')
   const start=x.value.replace(/^(?:\s+|--[^\n]*(?:\n|$)|\/\*[\s\S]*?\*\/)+/,'')
   assert(!/^(?:CREATE|ALTER|DROP|TRUNCATE|RENAME|ATTACH|DETACH)\s/i.test(start),path+' expects vendor clauses only, not standalone DDL')
 }
 if(x.language.endsWith('+base64'))assert(typeof x.value==='string'&&Buffer.from(x.value,'base64').toString('base64')===x.value,path+' invalid base64')
}
function inspect(doc,{include,visit,lookup}={}){
 if(doc.dbapi!=='0.1.0')return
 assert(!Object.hasOwn(doc,'extension')&&!Object.hasOwn(doc,'objects')&&!Object.hasOwn(doc,'native')&&!Object.hasOwn(doc,'options'),'Expected grouped extensions on document')
 if(lookup){require('./profile.cjs').validate(doc,lookup);require('./validation.cjs').bindings(doc,lookup)}
 const seen=new Set()
 function walk(node,path,ext=false){
  if(!map(node))return
  if('objects' in node||'options' in node)throw Error(path+' use extension or grouped extensions')
  if(node.id!==undefined&&typeof node.id==='string'){
   assert(node.id.length&&!seen.has(node.id),'Duplicate or invalid declaration ID')
   seen.add(node.id)
  }
  if(ext){
   expression(node,path,true)
   if('dependsOn' in node){
    assert(Array.isArray(node.dependsOn),path+' invalid dependencies')
    for(const ref of node.dependsOn){
     assert(typeof ref==='string'&&/^[^#]*#\//.test(ref),path+' expected global pointer')
     if(lookup)lookup(ref)
    }
   }
  }
  assert(!('native' in node),path+' use extension for inline logic')
  if('extension' in node)expression(node.extension,path+'/extension')
  if('extensions' in node){
   assert(path==='#',path+' extensions must be at the document root')
   assert(map(node.extensions)&&Object.keys(node.extensions).length,path+' expected grouped extensions')
   for(const [kind,group] of Object.entries(node.extensions)){
    assert(kind.trim()&&map(group)&&Object.keys(group).length,path+' invalid extension group')
    for(const [key,entry] of Object.entries(group)){
     assert(key.trim()&&map(entry),path+' invalid extension')
     if(include&&typeof entry.include==='string'){
      assert.equal(Object.keys(entry).length,1,'An include cannot have siblings')
      group[key]=include(entry.include)
     }
     const address=path+'/extensions/'+escape(kind)+'/'+escape(key)
     const obj=group[key]
     if(obj.id!==undefined)assert(typeof obj.id==='string','Invalid extension ID')
     if(['securityLabels','statistics','rules','projections','columnMasks'].includes(kind))assert(obj.target,address+' requires target')
     if('target' in obj){
      assert(typeof obj.target==='string'&&/^[^#]*#\/.+/.test(obj.target)&&obj.target!==address,address+' expected global target')
      const parts=decodeURIComponent(obj.target.split('#/').pop()).split('/')
      const [root]=parts
      const start=root==='extensions'?3:root==='database'?1:2
      assert(!['info','components','dbapi'].includes(root)&&parts.length>=start&&(parts.length-start)%2===0&&parts.every(Boolean),address+' expected declaration target')
      for(let i=start;i<parts.length;i+=2)assert(maps.has(parts[i])||
        parts[i]==='foreignKeys'&&parts[i-2]==='properties'&&/^(0|[1-9]\d*)$/.test(parts[i+1]),
        address+' invalid target member')
      if(kind==='columnMasks')assert(root==='tables'&&parts[2]==='properties'&&parts.length===4,address+' expected column')
      if(['projections','rules','statistics'].includes(kind))assert(['tables','views','materializedViews','foreignTables'].includes(root)&&parts.length===2,address+' expected relation')
      if(kind==='securityLabels'&&['postgresql','supabase','timescaledb'].includes(doc.database?.type))assert(['tables','views','materializedViews','foreignTables','domains','types','enums','functions','procedures','aggregates','sequences','namespaces','roles','database','tablespaces','publications','subscriptions','eventTriggers','languages','largeObjects'].includes(root)&&(parts.length===start||parts.length===4&&parts[2]==='properties'),address+' unsupported label target')
      if(lookup){const x=lookup(obj.target);assert(map(x)&&x!==obj,address+' target must resolve to a declaration')}
     }
     walk(obj,address,true)
     visit?.({kind,key,obj,address})
    }
   }
  }
  if(ext)return
  for(const [k,v] of Object.entries(node)){
   if(['extension','extensions','value'].includes(k)||literal.has(k))continue
   const at=path+'/'+escape(k)
   if(Array.isArray(v))v.forEach((entry,i)=>walk(entry,at+'/'+i))
   else if(maps.has(k)&&map(v))members(v,at)
   else walk(v,at)
  }
 }
 function members(group,path){
  for(const [key,item] of Object.entries(group))walk(item,path+'/'+escape(key))
 }
 const escape=require('./constraints.cjs').escape
 for(const [group,v] of Object.entries(doc)){
  if(group==='extensions')walk({extensions:v},'#')
  else if(group==='database')walk(v,'#/database')
  else if(!['info','components','dbapi'].includes(group)&&map(v))members(v,'#/'+group)
 }
}
module.exports={inspect}

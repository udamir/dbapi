// Display conventions only. No vendor dispatch or database execution here.
export const human=key=>key.replace(/([a-z])([A-Z])/g,'$1 $2').replace(/[_-]/g,' ').replace(/^./,s=>s.toUpperCase())
export const printable=v=>typeof v==='string'?(v||'empty string'):JSON.stringify(v)
export function fact(label,v){
  if(Array.isArray(v)&&v.length)return {label,tuple:JSON.stringify(v)}
  return {label,value:printable(v)}
}
export function facets(out,object={},prefix='',omit=[]){
  for(const [key,v] of Object.entries(object)){
    if(omit.includes(key))continue
    const label=prefix+human(key)
    if(v&&typeof v==='object'&&!Array.isArray(v)&&Object.keys(v).length){
      facets(out,v,label+' · ')
    }else out.push(fact(label,v))
  }
}
const prefix='#/components/schemas/'
export function localSchema(schema){
  if(!schema||typeof schema!=='object')return schema
  if(Array.isArray(schema))return schema.map(localSchema)
  return Object.fromEntries(Object.entries(schema).map(([k,v])=>{
    if(k==='$ref'&&typeof v==='string'&&v.startsWith(prefix))return [k,'#/$defs/@schema-'+v.slice(prefix.length)]
    if(['default','examples','enum','const'].includes(k)||k.startsWith('x-'))return [k,v]
    return [k,localSchema(v)]
  }))
}
export function entries(doc){
  const entries={...doc.resources}
  for(const [id,r] of Object.entries(doc.resources)){
    if(!r.$ref)continue
    let shape=r
    const seen=new Set()
    while(shape.$ref){
      const target=shape.$ref.slice(prefix.length)
      const base=doc.components?.schemas?.[target]
      if(seen.has(target)||!base||typeof base!=='object'){
        shape={...shape,description:'Unresolved object schema '+shape.$ref}
        break
      }
      seen.add(target)
      const {$ref,...local}=shape
      shape={...base,...local,properties:{...base.properties,...local.properties},
        required:[...new Set([...(base.required??[]),...(local.required??[])])]}
    }
    entries[id]={...shape,dbComponent:r.$ref.slice(prefix.length)}
  }
  for(const [id,schema] of Object.entries(doc.components?.schemas??{})){
    entries['@schema-'+id]={kind:'schema',name:id,dbPayload:schema}
  }
  for(const [id,op] of Object.entries(doc.operations??{})){
    entries['@operation-'+id]={kind:'operation',name:id,dependsOn:op.dependsOn,
      properties:{inputs:op.inputs,result:op.result.schema},
      options:{language:op.command.language,statement:op.command.statement,parameters:op.command.parameters,cardinality:op.result.cardinality}}
  }
  const {resources,components,operations,version,dbapi,database,title,...settings}=doc
  if(Object.keys(settings).length)entries['@database']={kind:'database',name:doc.name??database,options:settings}
  return entries
}
export function typeLabel(p){
  if(typeof p==='boolean')return p?'any':'never'
  const native=p['x-db-native']
  if(native)return native
  const logical=p['x-db-type']??p.format
  if(p['x-db-precision']!=null)return (logical??'decimal')+'('+[p['x-db-precision'],p['x-db-scale']].filter(v=>v!=null).join(', ')+')'
  return p['x-db-type']||[p.type].flat().filter(t=>t&&t!=='null').join(' | ')||
    p.$ref?.split('/').at(-1)||(p.properties?'object':p.type==='null'?'null':'any')
}

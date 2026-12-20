import {generateExample} from 'api-doc-viewer'
import {entries,localSchema,facets,fact,human,typeLabel} from './normalize.mjs'
const physical=(o,id)=>o?.['x-db-name']??o?.name??id

const nullable=p=>p.type?.includes('null')||p['x-db-facets']?.nullable
const ref=id=>({$ref:'#/$defs/'+id})
const describe=parts=>parts.filter(Boolean).join(' · ')

// Strip only a complete literal's delimiters, never quotes inside expressions.
function displayDefault(p,database){
  const sql=p['x-db-default']?.text
  if(sql==null){
    if(typeof p.default==='string')return p.default||'empty string'
    return Object.hasOwn(p,'default')?JSON.stringify(p.default):undefined
  }
  const value=database==='postgresql'?withoutCast(sql):String(sql).trim()
  const literal=value.match(/^'((?:[^']|'')*)'$/)
  return literal ? literal[1].replaceAll("''","'")||'empty string' : value
}

function withoutCast(sql){
  // Match only a trailing type, preserving quoted values such as 'a::b'.
  const text=String(sql).trim()
  const suffix=/(?:::\s*(?:(?:"(?:[^"]|"")*"|[\w$]+)\.)*(?:"(?:[^"]|"")*"|[\w$]+)(?:\s+(?:varying|precision))?(?:\s*\([\d, ]+\))?(?:\s+(?:with|without) time zone)?(?:\[\])*)+$/i
  const value=text.replace(suffix,'')
  const cast=value.match(/^cast\s*\(([\s\S]+)\s+as\s+([^()']+(?:\([\d, ]+\))?)\)$/i)
  return cast?cast[1].trim():value
}

// The viewer reads a graph of definitions. A relationship occupies its original
// column's row. Scalar storage stays in DBAPI and the database impact comparison.
export function project(doc,layouts=new Map()){
  const $defs={}
  const counts=new Map()
  const resources=entries(doc)
  for(const [key,r] of Object.entries(resources)){
    const kind=r.kind==='type'&&r.options?.enum?'ENUM':r.kind.replace(/([a-z])([A-Z])/g,'$1 $2').replace(/[_-]/g,' ').toUpperCase()
    counts.set(kind,(counts.get(kind)??0)+1)
    if('dbPayload' in r){
      const payload=localSchema(r.dbPayload)
      $defs[key]={...(typeof payload==='boolean'?{description:payload?'Any value':'No values allowed'}:payload),dbKind:kind,dbTitle:r.name}
      continue
    }
    if(kind==='ENUM'&&Object.keys(r.options).length===1&&Object.keys(r).every(k=>['name','kind','options'].includes(k))){
      $defs[key]={dbKind:kind,dbTitle:physical(r,key),type:'string',enum:r.options?.enum}
      continue
    }
    const col=k=>physical(r.properties?.[k],k)
    const properties={},rules=[],links=new Map(),notes=new Map()
    for(const k of ['namespace','enforcement','order','additionalProperties']){
      if(r[k]!==undefined)rules.push(fact(human(k),r[k]))
    }
    if(r.dbComponent)rules.push(fact('Schema',r.dbComponent))
    if(r.primaryKey?.length>1)rules.push(fact('Primary key',r.primaryKey.map(col)))
    if(r.definition)rules.push(fact(r.definition.language,r.definition.text))
    facets(rules,r.options)
    facets(rules,r.extensions,'Extension · ')
    const append=(map,k,v)=>map.set(k,[...(map.get(k)??[]),v])
    for(const [name,c] of Object.entries(r.constraints??{})){
      const extra=[]
      facets(extra,c.options,name+' · ',['sql',...(c.kind==='index'?['unique']:[])])
      facets(extra,c.extensions,name+' · ')
      for(const field of ['enforcement','description','name'])if(c[field]!==undefined)extra.push(fact(name+' · '+field,c[field]))
      rules.push(...extra)
      if(c.target){
        const t=resources[c.target.resource]
        if(!t||c.fields.length!==c.target.fields.length||c.target.fields.some(id=>!Object.hasOwn(t.properties??{},id))){
          rules.push(fact('Unresolved '+name,c.target))
          continue
        }
        if(c.fields.length>1)rules.push(fact(human(c.kind),c.fields.map((id,i)=>col(id)+' → '+physical(t,c.target.resource)+'.'+physical(t.properties[c.target.fields[i]],c.target.fields[i]))))
        c.fields.forEach((k,i)=>{
          const field=c.target.fields[i]
          append(links,k,{id:c.target.resource,field:physical(t.properties[field],field),constraint:c})
        })
      }else if(c.kind==='unique'&&c.fields?.length===1)append(notes,c.fields[0],'Unique')
      else {
        const language=c.expression?.language
        const sql=c.options?.sql??(!language||/^sql$/i.test(language)?c.expression?.text:undefined)
        if(language&&!/^sql$/i.test(language))rules.push(fact(name+' · Language',language))
        const label=c.kind==='index'?(c.options?.unique?'Unique index':'Index'):
          c.kind==='check'?'Check':'Unique'
        const expression=c.expression?.text?.replace(/^CHECK\s+/i,'')
        const layout=layouts.get(c.kind==='check'?'check:'+sql:sql)??{fields:expression?[expression]:c.fields?.map(col)??[]}
        rules.push({label,...layout,dbId:name,...(sql?{sql,name}:{})})
      }
    }
    for(const [k,p] of Object.entries(r.properties??{})){
      const {type,format,maxLength,items,description}=p
      const facts=[...(notes.get(k)??[]),description]
      const details=[]
      const detail=(label,value)=>{
        if(value!==undefined)details.push({label,value:String(value)})
      }
      const expressionDetail=(label,sql,fallback)=>{
        const layout=layouts.get(label.toLowerCase()+':'+sql)
        const value=layout?.fields[0]??fallback
        if(value!==undefined)details.push({label,value:String(value),
          ...(layout&&value!==sql?{sql,name:col(k)+' '+label}:{})})
      }
      facets(details,p['x-db-facets'],'',['identity','generated','nullable'])
      if(p['x-db-serialization'])detail('Serialization',p['x-db-serialization'])
      if(p.contentEncoding)detail('Encoding',p.contentEncoding)
      if(p['x-db-type']&&p['x-db-native'])detail('Logical type',p['x-db-type'])
      for(const [id,v] of Object.entries(p))if(id.startsWith('x-')&&!['x-db-type','x-db-native','x-db-serialization','x-db-name','x-db-facets','x-db-precision','x-db-scale','x-db-default'].includes(id))details.push(fact(id,v))
      const generated=p['x-db-facets']?.generated
      expressionDetail('Generated',generated,generated)
      detail('Identity',p['x-db-facets']?.identity)
      expressionDetail('Default',p['x-db-default']?.text,displayDefault(p,doc.database))
      if(p['x-db-native']&&p['x-db-precision']!=null&&!p['x-db-native'].includes('(')){
        detail('Precision',p['x-db-precision'])
        detail('Scale',p['x-db-scale'])
      }
      const targets=links.get(k)
      if(targets||doc.resources[p['x-db-native']]?.kind==='type'){
        facets(details,p,'',['description','type','format','default','contentEncoding',...Object.keys(p).filter(id=>id.startsWith('x-'))])
      }
      let value
      if(targets){
        value=targets.length===1?ref(targets[0].id):{anyOf:targets.map(t=>ref(t.id))}
        for(const {constraint:c} of targets){
          detail('Delete',c.onDelete)
          detail('Update',c.onUpdate)
        }
      }else if(doc.resources[p['x-db-native']]?.kind==='type'){
        value=ref(p['x-db-native'])
      }else{
        value=Object.fromEntries(Object.entries(localSchema(p)).filter(([id])=>!id.startsWith('x-')&&id!=='default'&&id!=='contentEncoding'))
        if(maxLength&&p['x-db-native']?.endsWith('('+maxLength+')'))delete value.maxLength
      }
      const native=typeLabel(p)
      if(col(k)!==k)value.dbName=col(k)
      if(p.format==='decimal'&&p['x-db-precision']!=null)delete value.format
      value.dbColumnType=native
      if(format&&format!==native&&!native.startsWith(format+'('))value.dbColumnFormat=format
      if(r.primaryKey?.includes(k))value.dbPrimaryKey=true
      if(targets)value.dbColumnLinks=targets.map(({id,field})=>physical(doc.resources[id],id)+'.'+field)
      if(targets)value.dbLinkKinds=targets.map(t=>t.constraint.kind==='relation'?'Relation':'FK')
      if(nullable(p)){
        value.dbNullable=true
        if(r.kind!=='table')details.push(fact('Presence',r.required?.includes(k)?'required':'optional'))
      }
      if(details.length)value.dbColumnDetails=details
      const text=describe(facts)
      if(text)value.description=text
      properties[k]=value
    }
    const related=(role,id)=>{
      if(!resources[id]){rules.push(fact('Unresolved '+role,id));return}
      properties['@'+role]={...ref(id),dbName:role,dbColumnType:physical(resources[id],id),dbRelated:true}
    }
    if(r.endpoints){
      related('From',r.endpoints.from)
      related('To',r.endpoints.to)
    }
    for(const id of r.dependsOn??[])related('Depends on '+id,id)
    const required=(r.required??[]).filter(k=>{
      const p=r.properties?.[k]
      if(r.kind!=='table')return true
      return p!==undefined&&!nullable(p)&&!p['x-db-facets']?.generated&&!p['x-db-facets']?.identity&&!p['x-db-default']&&!Object.hasOwn(p,'default')
    })
    const example=Object.fromEntries(Object.entries(r.properties??{}).map(([k,p])=>[col(k),typeof p==='boolean'?null:p.format==='int64'?'1':p['x-db-type']==='vector'?Array.from({length:Math.min(4096,p.minItems??p['x-db-facets']?.dimensions??0)},()=>0):generateExample(p)]))
    $defs[key]={dbKind:kind,dbTitle:physical(r,key),type:'object',properties,required,...(r.description?{description:r.description}:{}),...(Object.keys(example).length?{examples:[example]}:{}),...(rules.length?{dbRules:rules}:{})}
  }
  return {$schema:'https://json-schema.org/draft/2020-12/schema',title:doc.title,
    description:(doc.database==='postgresql'?'PostgreSQL':doc.database)+' · '+[...counts].map(([kind,n])=>n+' '+kind.toLowerCase()+(n===1?'':'s')).join(' · '),type:'object',$defs}
}

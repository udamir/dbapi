// DBAPI 0.1.0 -> api-doc-viewer definitions. Only the build reads files.
import {fileURLToPath} from 'node:url'
import {join,basename} from 'node:path'
import {readdirSync,existsSync} from 'node:fs'
import types from '../tools/vendor-types.cjs'
import refs from '../tools/references.cjs'
import flags from '../tools/flags.cjs'
import {expand,compact} from '../tools/compact.mjs'
import {createRequire} from 'node:module'
const YAML=createRequire(import.meta.url)('yaml')

const examples=fileURLToPath(new URL('../examples/',import.meta.url))
const entries=o=>Object.entries(o??{})
const words=s=>s.replace(/([a-z])([A-Z])/g,'$1 $2').replaceAll('_',' ').replace(/^./,x=>x.toUpperCase())
const token=s=>encodeURIComponent(s).replaceAll('_','%5F').replaceAll('.','%2E').replaceAll('%','_')
const singular=g=>({indexes:'index',defaultPrivileges:'defaultPrivilege',policies:'policy',schemas:'schema'}[g]??g.replace(/s$/,''))
const label=(v,key)=>v?.name??key
const str=v=>typeof v==='string'?v||'empty string':JSON.stringify(v)
const omit=(o,keys)=>Object.fromEntries(entries(o).filter(([k])=>!keys.includes(k)))
const fact=(label,value)=>Array.isArray(value)&&value.length?{label,tuple:JSON.stringify(value)}:{label,value:str(value)}
function more(rows,obj,prefix=''){
  for(const [k,v] of entries(obj)){
    const title=prefix+words(k)
    if(v&&typeof v==='object'&&!Array.isArray(v)&&Object.keys(v).length&&!k.startsWith('$'))more(rows,v,title+' · ')
    else if(!Array.isArray(v)||v.length)rows.push(fact(title,v))
  }
}
function order(map,list){
  if(!list)return entries(map)
  if(list.length!==entries(map).length||new Set(list).size!==list.length||list.some(k=>!Object.hasOwn(map,k)))throw Error('Invalid declaration order '+list)
  return list.map(k=>[k,map[k]])
}
function primaryKey(table){
  const pk=table.constraints?.primaryKey
  if(!pk)return entries(table.properties).filter(([,v])=>v.primaryKey).map(([k])=>k)
  const rule=Array.isArray(pk)||Array.isArray(pk.fields)?pk:Object.values(pk)[0]
  return rule.fields??rule
}
const expr=v=>v&&typeof v==='object'&&Object.hasOwn(v,'language')&&Object.hasOwn(v,'expression')
  ?v.language+' · '+str(v.expression):str(v)
export function projectDbApi(document,lookup){
  document=flags.compact(expand(compact(expand(document))))
  // Match local targets against the same normalized object graph as the fields.
  const external=lookup
  let origin=''
  lookup=p=>p.startsWith('#')&&!origin?refs.resolve(document,p):external?external(p.startsWith('#')?origin+p:p):refs.resolve(document,p)
  if(document.dbapi!=='0.1.0'||!document.database?.type)throw Error('Expected DBAPI 0.1.0 with database')
  const defs=Object.create(null),targets=new Map(),names=new Map(),all=[]
  for(const [g,map] of entries(omit(document,['dbapi','info','database','components','extensions'])).concat([['schemas',document.components?.schemas]])){
    for(const [k,obj] of entries(map)){
      const id=g+'.'+(g!=='schemas'&&obj.id?'id-'+token(obj.id):'key-'+token(k))
      if(Object.hasOwn(defs,id))throw Error('Duplicate identity '+id)
      const kind=words(singular(g)).toUpperCase()
      const meta={dbKind:kind,dbTitle:g==='schemas'?k:label(obj,k)}
      defs[id]=meta
      if(typeof obj==='object')targets.set(obj,id)
      all.push({id,g,k,obj,meta})
      for(const fieldGroup of ['properties','parameters','systemFields','paths','values'])
        for(const [key,f] of entries(obj[fieldGroup]))names.set(f,label(f,key))
    }
  }
  for(const [kind,map] of entries(document.extensions))for(const [key,obj] of entries(map)){
    const address='#/extensions/'+refs.escape(kind)+'/'+refs.escape(key)
    const id='extensions.'+(obj.id?'id-'+token(obj.id):'key-'+token(address))
    if(Object.hasOwn(defs,id))throw Error('Duplicate identity '+id)
    const meta={dbKind:words(singular(kind)).toUpperCase(),dbTitle:label(obj,key)}
    defs[id]=meta
    targets.set(obj,id)
    all.push({id,g:'extensions',k:key,obj,meta,address})
  }
  const ref=o=>({$ref:'#/$defs/'+targets.get(o)})
  function typeTarget(p){
    const target=lookup(p)
    if(!targets.has(target)){
      const [file,fragment]=p.split('#')
      const g=fragment.split('/')[1]
      const k=decodeURIComponent(fragment.split('/')[2]).replaceAll('~1','/').replaceAll('~0','~')
      const id='external.'+token((file||origin)+'#'+fragment)
      const meta={dbKind:words(singular(g)).toUpperCase(),dbTitle:label(target,k)}
      defs[id]=meta
      targets.set(target,id)
      all.push({id,g,k,obj:target,meta,file:file||origin})
    }
    return target
  }
  function link(p){
    const target=lookup(p)
    if(!targets.has(target))throw Error('Missing entity '+p)
    return ref(target)
  }
  function display(p){
    const o=lookup(p)
    return names.get(o)??defs[targets.get(o)]?.dbTitle??o?.name??decodeURIComponent(p.split('/').at(-1)).replaceAll('~1','/').replaceAll('~0','~')
  }
  const compactValue=v=>{
    if(Array.isArray(v))return v.map(compactValue).join(', ')
    if(v&&typeof v==='object'&&Object.hasOwn(v,'language')&&Object.hasOwn(v,'expression'))return JSON.stringify(v)
    if(v&&typeof v==='object')return entries(v).map(([k,x])=>(['field','expression'].includes(k)?'':words(k)+' ')+(k.startsWith('$')?expr(x):compactValue(x))).join(' · ')
    if(typeof v==='string'&&v.startsWith('#/')&&!v.startsWith('#/runtime/'))return display(v)
    return str(v)
  }
  function attributes(o){
    return entries(o).map(([k,v])=>k==='validation'?compactValue(v):words(k)+' '+(k.startsWith('$')?expr(v):compactValue(v)))
  }
  function schema(v){
    if(typeof v==='boolean')return {description:v?'Any value':'No values allowed'}
    if(Array.isArray(v))return v.map(x=>typeof x==='object'&&x?schema(x):x)
    return Object.fromEntries(entries(v).map(([k,x])=>{
      if(k==='$ref'&&typeof x==='string'&&x.startsWith('#/components/schemas/'))return [k,link(x).$ref]
      if(['default','examples','enum','const'].includes(k))return [k,x]
      return [k,x&&typeof x==='object'?schema(x):x]
    }))
  }
  const payload=p=>{
    const v=typeof p==='string'?lookup(p):p
    return targets.has(v)?ref(v):schema(v)
  }
  for(const {id,g,k,obj:r,meta,file,address} of all){
    origin=file??''
    if(g==='schemas'){defs[id]={...schema(r),...meta};continue}
    const properties=Object.create(null),required=[],rules=[],pk=new Set(),fk=new Map()
    const out=defs[id]={...meta,type:'object',properties,required,dbRules:rules}
    if(r.description)out.description=r.description
    if(r.id)rules.push(fact('ID',r.id))
    const add=(key,value)=>{if(Object.hasOwn(properties,key))throw Error('Duplicate field '+key);properties[key]=value}
    if(g==='extensions'){
      const lang=r.$definition?.language??document.database.language??document.database.type
      rules.push(fact('Pointer',address),fact('Language',lang),fact('Definition',expr(r.$definition)))
      if(r.target){
        if(targets.has(lookup(r.target)))relation('Target',r.target)
        else rules.push(fact('Target',r.target))
      }
      more(rules,omit(r,['$definition','target','id','name','dependsOn','description']))
      for(const p of r.dependsOn??[]){
        const target=lookup(p)
        if(targets.has(target))relation('Depends on',p)
        else rules.push(fact('Depends on',p))
      }
      continue
    }
    if(g==='enums')rules.push(fact('Values',r.enum))
    function relation(role,p){
      const target=link(p),title=display(p)
      add('@'+role+'.'+targets.get(lookup(p)),{...target,dbRelated:true,dbName:role,dbColumnType:title})
    }
    const localRules=new Map()
    const detail=(key,rule)=>{
      if(!localRules.has(key))localRules.set(key,[])
      localRules.get(key).push(rule)
    }
    const local=key=>label(r.properties?.[key],key)
    const keys=r.constraints?.primaryKey
    if(keys){
      for(const field of primaryKey(r))pk.add(field)
      if(Array.isArray(keys)||Array.isArray(keys.fields))rules.push(fact('Primary key',primaryKey(r).map(local)))
      else for(const [name,key] of entries(keys))rules.push(fact('Primary key '+name,(key.fields??key).map(local)))
      if(!Array.isArray(keys))for(const [name,key] of Array.isArray(keys.fields)?[['',keys]]:entries(keys))
        if(!Array.isArray(key))more(rules,omit(key,['fields']),'Primary key '+name+' · ')
    }
    for(const [name,key] of entries(r.constraints?.unique)){
      rules.push(fact('Unique '+name,(key.fields??key).map(local)))
      if(!Array.isArray(key))more(rules,omit(key,['fields']),name+' · ')
    }
    function check(v,title){
      const rule=fact(title,[expr(v.$check),...attributes(omit(v,['fields','$check']))])
      if(v.fields?.length===1)detail(v.fields[0],rule)
      else rules.push(rule)
    }
    for(const [name,c] of entries(r.constraints?.checks))check(c,'Check '+name)
    for(const c of r.checks??[])check(c,'Check')
    more(rules,omit(r.constraints,['checks','primaryKey','unique']))
    for(const [key,prop] of entries(r.properties))for(const [name,value] of entries(prop.foreignKeys)){
      const c=typeof value==='string'?{references:value}:value
      const refsList=c.references
      let pairs
      if(Array.isArray(refsList))pairs=refsList.flatMap(entries)
      else if(/#\/[^/]+\/[^/]+$/.test(refsList)){
        const fields=c.fields??[key],columns=primaryKey(typeTarget(refsList))
        if(columns.length!==fields.length)throw Error('Missing matching primary key '+refsList)
        pairs=fields.map((field,i)=>[field,refsList+'/properties/'+refs.escape(columns[i])])
      }else pairs=[[key,refsList]]
      for(const [field,p] of pairs){
        const self=!p.includes('#/')
        const target=self?'#/'+g+'/'+refs.escape(k):p.slice(0,p.lastIndexOf('/properties/'))
        typeTarget(target)
        if(!fk.has(field))fk.set(field,[])
        fk.get(field).push({target,field:self?local(p):display(p)})
      }
      detail(key,fact('Foreign Key',[name,...attributes(omit(c,['references','fields','onDelete','onUpdate']))]))
      if(pairs.length>1)detail(key,fact('Mapping',pairs.map(([f,p])=>local(f)+' → '+(p.includes('#/')?display(p):local(p)))))
      for(const action of ['onDelete','onUpdate'])if(c[action])detail(key,fact(action.slice(2),c[action]))
    }
    for(const [name,index] of entries(r.indexes)){
      const native=index.$keys
      const keys=native!==undefined?(Array.isArray(native)?native:native.expression).map(str):(index.keys??[]).map(term=>{
        if(typeof term==='string')return local(term)
        const {field,path,direction,nulls,...rest}=term
        const base=path?[local(path.field),...path.segments].join('.')+(path.result?' → '+path.result:''):local(field)
        return [base,direction?.toUpperCase(),nulls&&'NULLS '+nulls.toUpperCase(),Object.keys(rest).length?compactValue(rest):''].filter(Boolean).join(' ')
      })
      rules.push({label:(index.unique?'Unique index ':'Index ')+name+(index.method?' · '+index.method:''),...(keys.length?{tuple:JSON.stringify(keys)}:{value:index.method??name}),
        ...(index.include?{include:index.include.map(local)}:{}),...(index.$where!==undefined?{where:expr(index.$where)}:{})})
      if(native!==undefined)rules.push(fact(name+' · Native keys',native.language??document.database.language??document.database.type))
      more(rules,omit(index,['keys','$keys','include','$where','unique','method']),name+' · ')
    }
    function field(f,key,direct=false){
      const links=direct?fk.get(key)??[]:[],details=[]
      const typePointer=types.checkType(f,lookup)
      const named=typePointer&&typeTarget(typePointer)
      const value={dbName:label(f,key),dbColumnType:typePointer?display(typePointer):f.type??'undeclared'}
      if(named?.namespace)details.push(fact('Type namespace',named.namespace))
      if(f.schema){
        const shape=typeof f.schema==='string'?lookup(f.schema):f.schema
        value.dbColumnType=shape.type?.toString()??(typeof f.schema==='string'?display(f.schema):'any')
      }
      if(f.description)value.description=f.description
      if(f.serialization?.format)value.dbColumnFormat=f.serialization.format
      if((direct&&pk.has(key))||f.primaryKey)value.dbPrimaryKey=true
      if(f.nullable){
        if(f.required)details.push(fact('Nullable',true))
        else value.dbNullable=true
      }
      if(Object.hasOwn(f,'default'))details.push(fact('Default',JSON.stringify(f.default)))
      if(f.$default!==undefined)details.push(fact('Default expression',expr(f.$default)))
      if(f.defaultSequence)details.push(fact('Default sequence',display(f.defaultSequence)))
      if(f.primaryKey&&typeof f.primaryKey==='object')more(details,f.primaryKey,'Primary key · ')
      if(f.unique)for(const item of [].concat(f.unique))details.push(fact('Unique',item===true?'yes':attributes(item)))
      for(const c of f.checks??[])details.push(fact('Check',[expr(c.$check),...attributes(omit(c,['$check']))]))
      if(f.generation){
        const gen=f.generation
        details.push(fact(words(gen.kind),gen.$compute!==undefined?expr(gen.$compute):gen.mode??gen.kind))
        const settings=attributes(omit(gen,['kind','$compute',...(gen.$compute?[]:['mode'])]))
        if(settings.length)details.push(fact('Settings',settings))
      }
      const refs=[...new Set(links.map(x=>x.target))].map(link)
      if(links.length){
        value.dbColumnLinks=links.map(x=>display(x.target)+'.'+x.field)
      }
      if(typePointer){
        refs.push(link(typePointer))
        const type=named
        if(type.enum)details.push(fact('Values',type.enum))
      }
      if(f.document?.schema)refs.push(payload(f.document.schema))
      if(f.schema)refs.push(payload(f.schema))
      if(refs.length===1)Object.assign(value,refs[0])
      else if(refs.length)value.anyOf=refs
      else if(['object','array','integer','number','string','boolean'].includes(f.type))value.type=f.type
      if(f.properties){
        value.properties=Object.fromEntries(entries(f.properties).map(([key,v])=>[key,field(v,key)]))
        value.required=entries(f.properties).filter(([,v])=>v.required).map(([k])=>k)
      }
      if(f.items)value.items=field(f.items,'item')
      more(details,omit(f,['name','type','required','nullable','default','$default','defaultSequence','checks','unique','primaryKey','generation','serialization','properties','items','description','schema','document','foreignKeys']))
      if(f.document?.validation)details.push(fact('Document validation',compactValue(f.document.validation)))
      more(details,omit(f.document,['schema','validation']),'Document · ')
      more(details,omit(f.serialization,['format']),'Serialization · ')
      if(direct)details.push(...(localRules.get(key)??[]))
      if(details.length)value.dbColumnDetails=details
      return value
    }
    function fields(map,orderList,scope=''){
      for(const [key,f] of order(map,orderList,lookup)){
        const keyId=scope+(f.id?'@id.'+token(f.id):token(key))
        const v=field(f,key,map===r.properties)
        if(scope)v.dbName=scope.slice(0,-1)+' · '+v.dbName
        add(keyId,v)
        if(f.required)required.push(keyId)
      }
    }
    fields(r.properties,r.propertyOrder)
    fields(r.systemFields,null,'System.')
    fields(r.paths,null,'Path.')
    const handled=['properties','propertyOrder','systemFields','paths','checks','indexes','constraints','description','id','name']
    if(g==='enums')handled.push('enum')
    if(g==='operations'){
      handled.push('command','result')
      const {parameters,...command}=r.command
      more(rules,command)
      const bindings=Object.fromEntries(entries(parameters).map(([key,v])=>{
        const f=typeof v==='string'?(v.includes('#/')?{schema:v}:{type:v}):v
        return [key,{...f,required:!f.optional&&!Object.hasOwn(f,'default')}]
      }))
      fields(bindings)
      if(r.result?.schema)add('@result',{...payload(r.result.schema),dbRelated:true,dbName:'Result',dbColumnType:r.result.cardinality})
      more(rules,omit(r.result,['schema']),'Result · ')
    }
    if(['functions','procedures'].includes(g)&&r.parameters){
      fields(r.parameters,r.parameterOrder,'Parameter.')
      handled.push('parameters','parameterOrder')
    }
    if(g==='keyPatterns'){fields(r.parameters,null,'Parameter.');handled.push('parameters')}
    for(const role of ['dependsOn','reads','writes']){
      if(!Array.isArray(r[role]))continue
      handled.push(role)
      for(const p of r[role]){
        if(!p.includes('#/')&&Object.hasOwn(r.properties??{},p))rules.push(fact(words(role),local(p)))
        else if(p.includes('#/')&&targets.has(lookup(p)))relation(words(role),p)
        else rules.push(fact(words(role),p))
      }
    }
    if(r.lifecycleOrder){
      handled.push('lifecycle','lifecycleOrder')
      for(const [name,v] of order(r.lifecycle,r.lifecycleOrder,lookup))rules.push(fact(name,attributes(v)))
    }
    if(r.layout){
      handled.push('layout')
      for(const [key,v] of entries(r.layout))rules.push(fact(words(key),key.startsWith('$')?expr(v):Array.isArray(v)?v.map(compactValue):compactValue(v)))
    }
    if(r.partitioning){
      handled.push('partitioning')
      rules.push(fact('Partition',attributes(r.partitioning)))
    }
    if(['domains','sequences','types'].includes(g)&&typeof r.type==='string'){
      const pointer=types.checkType(r,lookup)
      if(pointer){typeTarget(pointer);relation('Type',pointer)}
      else rules.push(fact('Type',r.type))
      handled.push('type')
    }
    const scoped=(v,subject)=>{
      if(!v?.scope)return
      rules.push(fact(subject+' scope',v.scope))
      for(const p of v.via??[])if(targets.has(lookup(p)))relation(subject+' validator',p)
    }
    scoped(r.document?.validation,'Document')
    for(const [field,item] of entries(r.properties))scoped(item.document?.validation,field)
    for(const [key,c] of entries(r.constraints))scoped(c.validation,key)
    more(rules,omit(r,handled))
  }
  const databaseRules=[]
  more(databaseRules,document.database)
  defs['@database']={dbTitle:document.database.name??document.database.type,dbKind:'DATABASE',type:'object',properties:{},dbRules:databaseRules}
  return {title:document.info?.title??document.database.name??document.database.type,description:[document.database.type,document.database.version,document.info?.description].filter(Boolean).join(' · '),type:'object',$defs:defs}
}

// Illustrative examples only. Keep the exact provider spelling on the field.
function sample(type){
  const t=type.trim().replace(/^(?:Nullable|LowCardinality)\((.*)\)$/i,'$1')
  if(/^(?:bigint|smallint|tinyint|u?int(?:eger|\d+)?)\b/i.test(t))return 1
  if(/^(?:numeric|decimal|number|double|float\d*|real)\b/i.test(t))return 1.25
  if(/^(?:DateTime|timestamp)/i.test(t))return '2026-01-01T00:00:00Z'
  if(/^date$/i.test(t))return '2026-01-01'
  if(/^time$/i.test(t))return '00:00:00'
  if(/^uuid$/i.test(t))return '00000000-0000-4000-8000-000000000001'
  if(/^array\(/i.test(t)||t.endsWith('[]'))return []
  if(/^(?:char|n?varchar2?|character varying|text|string|keyword|S|bytes)\b/i.test(t))return 'string'
  if(/^bool(?:ean)?$/i.test(t))return false
}
export function profiles(files=[],generateExample){
  const groups={}
  function read(file,preview=false){
    const {document:expanded,composed,lookup}=refs.load(file)
    const document=preview?structuredClone(expanded):expanded
    if(preview){
      document.info.version='2.2.0-preview'
      const orders=document.tables.orders
      orders.properties.total.type='numeric(16,2)'
      orders.properties.note.name='comment'
      orders.properties.currency={type:'character varying(3)',default:'USD'}
      orders.propertyOrder.push('currency')
      orders.indexes.recent_paid.include.push('currency')
    }
    const raw=flags.compact(expand(compact(document)))
    const projection=projectDbApi(raw,lookup)
    if(generateExample)for(const entity of Object.values(projection.$defs)){
      if(!entity.dbRules)continue
      const example={}
      for(const [key,f] of entries(entity.properties)){
        if(f.dbRelated)continue
        const shape=f.$ref?projection.$defs[f.$ref.slice('#/$defs/'.length)]:f
        const choices=shape?.dbKind==='ENUM'?shape.dbRules.find(r=>r.label==='Values'):undefined
        const type=f.dbColumnType
        const value=choices?.tuple?JSON.parse(choices.tuple)[0]:
          sample(type)??generateExample(f.dbColumnLinks?{type:'string'}:shape??f)
        Object.defineProperty(example,f.dbName??key,{value,enumerable:true})
      }
      if(Object.keys(example).length)entity.examples=[example]
    }
    const version=document.info?.version??basename(file)
    const first=Object.keys(projection.$defs).find(key=>/^(tables|keyPatterns|collections)\./.test(key))
    const entry=projection.$defs['tables.id-sales-orders']?'tables.id-sales-orders':first
    return {entry,doc:{version,projection,raw},yaml:YAML.stringify(preview?compact(document):composed),expandedYaml:YAML.stringify(document),source:basename(file),comment:document.info?.title??document.database.name??document.database.type,author:'DBAPI'}
  }
  if(files.length){
    groups.custom=files.map(file=>({...read(file),family:'Local documents',label:'Local history'}))
    if(new Set(groups.custom.map(row=>row.doc.version)).size!==files.length)throw Error('Use distinct info.version values')
    return groups
  }
  const labels={postgresql:'PostgreSQL',clickhouse:'ClickHouse',bigquery:'BigQuery',dynamodb:'DynamoDB',mariadb:'MariaDB',mongodb:'MongoDB',mysql:'MySQL',sqlite:'SQLite',sqlserver:'SQL Server',split:'SQLite · split files'}
  const sources=readdirSync(examples,{recursive:true}).filter(path=>/\.dbapi\.(yaml|yml|json)$/.test(path)||path==='split/dbapi.yaml')
  for(const path of sources.sort()){
    const [name,...parts]=path.split('/')
    const variant=name==='split'?'orders':parts.join('-').split('.dbapi.')[0]
    const id=variant==='schema'?name:name+'-'+variant
    if(Object.hasOwn(groups,id))throw Error('Duplicate gallery ID '+id)
    const row=read(join(examples,path))
    const label=(labels[name]??words(name))+' · '+variant
    groups[id]=[{...row,family:variant==='orders'?'Orders workflows':'Detailed schemas',label}]
  }
  for(const name of ['postgresql','clickhouse']){
    const dir=join(examples,'../poc/flyway/results',name)
    if(!['v1','head'].every(v=>existsSync(join(dir,v+'.dbapi.yaml'))))continue
    groups[name+'-flyway']=['v1','head'].map(v=>({...read(join(dir,v+'.dbapi.yaml')),family:'Flyway history',label:(name==='postgresql'?'PostgreSQL':'ClickHouse')+' · Flyway'}))
  }
  const demo={family:'Illustrative history',label:'PostgreSQL · change demo'}
  groups.review=[{...groups.postgresql[0],...demo},{...read(join(examples,'postgresql/schema.dbapi.yaml'),true),...demo,comment:'Simulated change · widen total, rename note, add currency and extend covering index'}]
  for(const name of ['postgresql','clickhouse']){
    const dir=join(examples,'../poc/liquibase/reverse/versions')
    const label=name==='postgresql'?'PostgreSQL':'ClickHouse'
    groups[name+'-liquibase']=['v1','v2'].map(v=>({...read(join(dir,name+'.'+v+'.yaml')),family:'Liquibase history',label:label+' · Liquibase'}))
    groups[name+'-catalog']=[{...read(join(examples,'../poc/liquibase/generated',name+'.dbapi.yaml')),family:'Liquibase catalogs',label:label+' · Catalog'}]
  }
  const writers=join(examples,'../poc/operations/examples')
  for(const file of readdirSync(writers).sort().filter(f=>f.endsWith('.dbapi.yaml'))){
    const row=read(join(writers,file)),name=row.doc.raw.database.type
    groups[name+'-writers']=[{...row,family:'Operation migrations',label:(labels[name]??words(name))+' · Writers'}]
  }
  return groups
}

const fs = require('node:fs')
const {execFileSync} = require('node:child_process')
const YAML = require('yaml')
const {escape,resolve} = require('../../tools/references.cjs')
const {attachForeignKey}=require('../../tools/foreign-keys.mjs')
const {compact} = require('../../tools/flags.cjs')
const {createHash} = require('node:crypto')
const ptr = (...path) => '#/'+path.map(escape).join('/')
const field = (table,name) => ptr('tables',table,'properties',name)
const map = () => Object.create(null)
const native = () => ({mode:'native'})
function put(parent, group, name, value) {
  const members = parent[group] ??= map()
  if (Object.hasOwn(members,name)) throw Error('Duplicate '+group+' '+name)
  members[name] = value
}
function logical(type) {
  if (/^Array\(|\[\]$/.test(type)) return 'array'
  if (/^(bigint|smallint|integer|U?Int\d+)$/i.test(type)) return 'integer'
  if (/^(numeric|decimal|float|double|real)/i.test(type)) return 'number'
  if (/^(text|character|varchar|String|Date|timestamp|uuid|LowCardinality\(String\))/i.test(type)) return 'string'
  if (/^bool/i.test(type)) return 'boolean'
}
function convert(provider,catalog,namespace='sales') {
  const pg = provider==='postgresql'
  const doc = {info:{title:'Sales catalog • '+provider,version:'1.0.0'},
    database:{type:provider,version:catalog.version,name:pg?'postgres':namespace,defaultNamespace:namespace}}
  const issues = []
  function gap(code,path,message){issues.push({code,path,message})}
  gap('CONTRACT','#','No stable IDs, wire serialization, enabled actions or operation contracts inferred.')
  const groups = map()
  for (const e of catalog.enums||[]) {
    const values = ((doc.enums??=map())[e.name]??={name:e.name,values:map(),options:{order:[]}})
    values.values[e.label]={value:e.label}
    values.options.order.push(e.label)
  }
  for (const o of catalog.objects) {
    if (!pg && o.name.startsWith('.inner_id.')) continue
    const group = pg ? ({v:'views',m:'materializedViews'})[o.kind] :
      ({View:'views',MaterializedView:'materializedViews'})[o.engine]
    groups[o.name]=group||'tables'
    const entity={name:o.name,shape:'closed',properties:map(),actions:[]}
    put(doc,groups[o.name],o.name,entity)
    const path=ptr(groups[o.name],o.name)
    if (group) {
      entity.query=o.query||o.as_select
      gap('VIEW',path,pg?'Catalog nullability is conservative. Dependencies cover local relations only.':'Only simple '+namespace+' FROM/JOIN names are inferred. Verify refresh and target semantics.')
    }
    if (pg && ['p','f'].includes(o.kind)) gap('TABLE_KIND',path,'Partition or foreign table configuration needs additional extraction.')
    if (!pg) {
      require('../../tools/clickhouse.cjs').storage(entity,o,group)
      if (o.sorting_key) {
        const names=o.sorting_key.split(/,\s*/)
        if (names.every(n=>/^[a-zA-Z_]\w*$/.test(n))) {
          const fields=names.map(n=>field(o.name,n))
          put(entity,'keys','sorting',{purpose:'layout',fields,validation:{mode:'none'}})
        }
      }
      if (!group) {
        gap('ENGINE',path,'Verify engine defaults. Layout does not establish uniqueness.')
        // Only accept one terminal, simple comparison.
        const check=o.create_table_query.match(/, CONSTRAINT (\w+) CHECK (\w+ (?:>=|=|<=|>|<) -?\d+)\) ENGINE/)
        if (check) put(entity,'constraints',check[1],{kind:'check',expression:check[2],validation:native()})
        if ((o.create_table_query.match(/\bCONSTRAINT\b/g)||[]).length>Number(!!check))
          gap('CHECK',path,'Unmapped CHECK omitted. Review catalog evidence.')
      }
    }
  }
  for (const c of catalog.columns) {
    const group=groups[c.owner]
    if (!group) continue
    const path=ptr(group,c.owner,'properties',c.name)
    const t=c.type.replace(/^Nullable\((.*)\)$/,'$1')
    const p={nativeType:c.type,nullable:pg?!c.mandatory:t!==c.type}
    if (c.enum_type && Object.hasOwn(doc.enums||{},c.typename)) {
      p.type='string'; p.typeRef=ptr('enums',c.typename)
    } else if (t==='jsonb' && c.mandatory && catalog.constraints.some(k=>
      k.owner===c.owner && k.validated && k.expression==="(jsonb_typeof("+c.name+") = 'object'::text)")) {
      p.type='object'
      gap('JSON_SCHEMA',path,'Validated top-level object only. Nested keys and document schema are unknown.')
    } else if (logical(t)) p.type=logical(t)
    else gap('TYPE',path,'Native type only. Supply logical shape and validation for '+t+'.')
    if (p.type==='array') gap('ELEMENT',path,'Element type retained only in nativeType.')
    if (c.identity_kind) p.options={identity:c.identity_kind==='a'?'always':'byDefault'}
    if (c.generated || ['MATERIALIZED','ALIAS'].includes(c.default_kind)) {
      p.options={generation:c.default_kind||'stored',expression:c.expression||c.default_expression}
    } else if (c.expression||c.default_kind==='DEFAULT') p.default={expression:c.expression||c.default_expression}
    if (c.compression_codec) (p.options??={}).codec=c.compression_codec
    put(doc[group][c.owner],'properties',c.name,p)
  }
  for (const k of catalog.constraints||[]) {
    const owner=doc.tables[k.owner], fields=(k.fields||[]).map(n=>field(k.owner,n))
    if (k.kind==='f') {
      if (!k.target) throw Error('Foreign key outside '+namespace+': '+k.definition)
      const modes={a:'NO ACTION',r:'RESTRICT',c:'CASCADE',n:'SET NULL',d:'SET DEFAULT'}
      const options={
        name:k.name,
        validation:{mode:'native',state:k.validated?'validated':'unvalidated'},
        onDelete:modes[k.delete_action],
        onUpdate:modes[k.update_action],
        match:({s:'simple',f:'full',p:'partial'})[k.match_type]
      }
      if(k.deferrable_flag)Object.assign(options,{deferrable:true,initially:k.deferred?'deferred':'immediate'})
      if(k.delete_fields)options.deleteFields=k.delete_fields.map(n=>field(k.owner,n))
      attachForeignKey(owner,fields,k.targets.map(n=>field(k.target,n)),options)
      continue
    }
    const kind=({p:'primaryKey',u:'unique',c:'check'})[k.kind]
    if (!kind) {gap('CONSTRAINT',ptr('tables',k.owner),k.definition); continue}
    const c={kind,fields,validation:native(),deferrable:k.deferrable_flag,options:{validated:k.validated}}
    if (k.expression) c.expression=k.expression
    if (k.covered) c.include=k.covered.map(n=>field(k.owner,n))
    if (k.kind==='p') put(owner,'keys',k.name,{purpose:'identity',fields:[...fields],unique:true,validation:native()})
    put(owner,'constraints',k.name,c)
  }
  for (const i of catalog.indexes) {
    const owner=doc[groups[i.owner]][i.owner]
    const path=ptr(groups[i.owner],i.owner,'indexes',i.name)
    if (!pg) {
      put(owner,'indexes',i.name,{method:i.type_full,keys:[{expression:i.expr}],options:{granularity:i.granularity}})
      gap('SKIP',path,'Data skipping index. No uniqueness or point lookup guarantee.')
      continue
    }
    const keys=i.keys.map(k=>({...k.field?{field:field(i.owner,k.field)}:{expression:k.expression},options:{opclass:k.opclass}}))
    const index={method:i.method,keys,unique:i.is_unique}
    if(i.predicate) index.where=i.predicate
    if(i.predicate||i.keys.some(k=>!k.field)) gap('EXPRESSION',path,'Predicate and expression retained as SQL. JSON paths are not proven properties.')
    put(owner,'indexes',i.name,index)
  }
  for (const group of ['views','materializedViews']) for (const v of Object.values(doc[group]||{})) {
    const deps=pg?catalog.dependencies.filter(d=>d.owner===v.name).map(d=>d.target):
      [...v.query.matchAll(new RegExp('\\b(?:FROM|JOIN)\\s+'+namespace+'\\.(\\w+)','gi'))].map(m=>m[1])
    v.dependsOn=[...new Set(deps.filter(n=>groups[n]).map(n=>ptr(groups[n],n)))]
  }
  return {doc:compact(doc),issues}
}
async function run(db) {
  const base='generated/'+db
  const sql=fs.readFileSync(base+'.sql','utf8')
  const changesets=[...sql.matchAll(/^-- Changeset (.+)$/gm)].map(m=>m[1])
  if(!changesets.length) throw Error('Empty changeset plan')
  const cat=db==='postgresql'?await require('./postgres.cjs')(sql):
    JSON.parse(execFileSync(process.env.PYTHON||'python3',['clickhouse.py'],{input:sql,encoding:'utf8'}))
  const {doc,issues,coverage}=current(db,cat)
  if (!doc.tables) throw Error('No tables in sales')
  const text=YAML.stringify(doc,{lineWidth:110})
  const roundtrip=YAML.parse(text)
  let pointers=0
  function visit(v) {
    if(typeof v==='string' && v.startsWith('#/')) {resolve(roundtrip,v);pointers++}
    else if(v && typeof v==='object') Object.values(v).forEach(visit)
  }
  visit(roundtrip)
  for(const i of issues) resolve(roundtrip,i.path)
  const report={provider:db,version:cat.version,coverage,changesets,
    sqlSha256:createHash('sha256').update(sql).digest('hex'),pointers,issues}
  fs.writeFileSync(base+'.dbapi.yaml',text)
  fs.writeFileSync(base+'.report.json',JSON.stringify(report,null,2)+'\n')
  console.log(db,cat.version,changesets.length,'changesets,',pointers,'references,',issues.length,'review items')
}
if(require.main===module) {
  process.chdir(__dirname)
  ;(async()=>{for(const db of ['postgresql','clickhouse']) await run(db)})()
    .catch(e=>{console.error(e.message);process.exitCode=1})
}
function current(db,catalog){
 const {doc,issues}=convert(db,catalog)
 return {coverage:{status:'partial',scope:doc.database.defaultNamespace,visibility:'catalogReader'},doc:require('../../tools/catalog01.cjs').publish(doc),issues:issues.filter(i=>i.code!=='ELEMENT')}
}
module.exports={convert:current,projectCatalog:convert}

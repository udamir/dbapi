// Only local fixtures. SQLite and PGlite use disposable in-memory databases.
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const {spawnSync} = require('node:child_process')
const YAML = require('yaml')
const Ajv = require('ajv/dist/2020')
const {PGlite} = require('@electric-sql/pglite')
const {generatedOperations,normalizePostgres,renames}=require('../postgres-normalize.cjs')
const read=file=>fs.readFileSync(path.join(__dirname,file),'utf8')
const validate=new Ajv({strict:true,allowUnionTypes:true}).compile(require('../declarations.schema.json'))
const cases=YAML.parse(read('cases.yaml'))
const matrix=read('matrix.md')
assert.deepEqual(cases.map(c=>c.name),require('../inventory.json').databases.map(d=>d.name))
const results={fits:{},cases:[],probes:[],behavior:{}}
function document(provider,context) {
  return {dbapi:'0.1.0',info:{title:'Compatibility probe',version:'1.0.0'},
    database:{type:provider,name:'demo'},...structuredClone(context)}
}
function build(c,value) {
  const d=document(c.provider,c.context)
  const keys=c.path.slice(2).split('/')
  const last=keys.pop()
  const owner=keys.reduce((obj,key)=>obj[key]??={},d)
  owner[last]=structuredClone(value)
  return d
}
for(const c of cases) {
  const a=build(c,c.before), b=build(c,c.after)
  assert.notDeepEqual(a,b)
  assert(matrix.includes('['+c.name+']('))
  assert.equal(c.fit,c.path.startsWith('#/extensions/')?'Extension':
    c.path.includes('/options/')||c.path.endsWith('/pattern')?'Profile':'Core',c.name)
  results.fits[c.fit]=(results.fits[c.fit]||0)+1
  const baseline=validate(a), candidate=validate(b)
  assert(baseline && candidate,c.name+JSON.stringify(validate.errors))
  results.cases.push({provider:c.provider,path:c.path,baseline,candidate})
}
// Tests pin the existing schema, including permissive behavior. Changing the schema
// requires reviewing these expectations rather than simply regenerating results.
function probe(id,provider,fragment,expected) {
  const accepted=validate(document(provider,fragment))
  assert.equal(accepted,expected,id)
  results.probes.push({id,accepted,diagnostics:accepted?[]:validate.errors.map(e=>e.instancePath+' '+e.keyword)})
}
probe('empty-collection','postgresql',{tables:{}},true)
probe('empty-operation','mongodb',{collections:{C:{}},operations:{find:{}}},true)
probe('misspelled-field','postgresql',{tables:{T:{properties:{id:{type:'integer',nullabel:false}}}}},true)
probe('dangling-foreign-key','mysql',{tables:{T:{constraints:{fk:{kind:'foreignKey',fields:['ghost'],references:{table:'Missing',fields:['id']}}}}}},true)
probe('invalid-dimension','milvus',{collections:{T:{properties:{v:{type:'vector',options:{dimension:-1}}}}}},true)
probe('unproved-unique-index','clickhouse',{tables:{T:{options:{engine:'MergeTree'},indexes:{ix:{unique:true,keys:[{field:'k'}]}}}}},true)
probe('conflicting-validator','mongodb',{collections:{C:{enforcement:'native',options:{validationAction:'warn'}}}},true)
probe('same-stable-id','postgresql',{tables:{A:{id:'shared'},B:{id:'shared'}}},true)
probe('unregistered-extension','neo4j',{extensions:{neo4j:{invented:{Thing:{}}}}},true)
probe('top-level-search-index','elasticsearch',{indexes:{Products:{}}},false)
probe('non-crud-action','qdrant',{collections:{C:{actions:['search']}}},false)
probe('path-only-index','mongodb',{collections:{C:{indexes:{I:{keys:[{path:['address','city']}]}}}}},false)
probe('type-ref-only','postgresql',{tables:{T:{properties:{s:{typeRef:'Status'}}}},types:{Status:{kind:'enum',values:['open']}}},false)
probe('native-without-evidence','postgresql',{tables:{T:{properties:{p:{type:'object',document:{$ref:'#/components/schemas/P',enforcement:'native'}}}}}},false)
probe('multi-segment-namespace','couchbase',{collections:{C:{namespace:['bucket','scope']}}},false)
const pg=YAML.parse(read('../postgres.dbapi.yaml'))
const bad=structuredClone(pg)
bad.tables.Other={id:pg.tables.Orders.id}
assert.throws(()=>normalizePostgres(bad),/Duplicate stable ID/)
const composite=structuredClone(pg)
composite.tables.Orders.properties.tenant={type:'string'}
composite.tables.Orders.constraints.primary.fields=['tenant','id']
assert(validate(composite))
assert.throws(()=>generatedOperations(composite),/Unsupported action/)
assert.deepEqual(renames({Cancelled:{type:'string'}},{Shipped:{type:'string'}}),[['Cancelled','Shipped']])
results.behavior.review={duplicateId:'rejected by PG normalizer',compositeRead:'accepted by schema, rejected by generator',sameShapeReplacement:'inferred rename'}
function sqlite(sql) {
  const res=spawnSync('sqlite3',['-batch','-bail',':memory:'],{input:sql,encoding:'utf8'})
  if (res.error) throw res.error
  return res
}
async function run(){
  const ddl='CREATE TABLE parent(id INTEGER PRIMARY KEY); CREATE TABLE child(pid INTEGER REFERENCES parent(id));'
  const orphan='INSERT INTO child VALUES (99);'
  const off=sqlite('PRAGMA foreign_keys=OFF;'+ddl+orphan+'SELECT count(*) FROM child;')
  const on=sqlite('PRAGMA foreign_keys=ON;'+ddl+orphan)
  assert.equal(off.status,0)
  assert.equal(off.stdout.trim(),'1')
  assert.notEqual(on.status,0)
  assert.match(on.stderr,/FOREIGN KEY constraint failed/)
  const nullable=sqlite('CREATE TABLE t(k TEXT PRIMARY KEY); INSERT INTO t VALUES (NULL),(NULL); SELECT count(*) FROM t;')
  assert.equal(nullable.stdout.trim(),'2')
  results.behavior.sqlite={version:sqlite('SELECT sqlite_version();').stdout.trim(),orphanOff:'accepted',orphanOn:'rejected',ordinaryRowidTableNullTextPrimaryKeys:2}
  const db=new PGlite()
  try{
    await db.exec(ddl+'CREATE TABLE t(k TEXT PRIMARY KEY);')
    await assert.rejects(db.exec(orphan),{code:'23503'})
    await assert.rejects(db.exec('INSERT INTO t VALUES (NULL)'),{code:'23502'})
    results.behavior.postgresql={version:(await db.query('SHOW server_version')).rows[0].server_version,orphan:'23503',nullTextPrimaryKey:'23502'}
  }finally{await db.close()}
  console.log(JSON.stringify(results,null,2))
}
run().catch(e=>{console.error(e);process.exitCode=1})

const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict')
const {load}=require('../../tools/references.cjs')
const {generate}=require('../../tools/migrate-operations.cjs')
const {compose}=require('../../tools/discovery.cjs')
const db=path.join(__dirname,'../..')
const read=file=>load(path.join(db,file)).document
const alter=(d,fn)=>{const a=structuredClone(d);fn(a);return a}
const registry=new Map(),output=path.join(__dirname,'generated')
fs.mkdirSync(output,{recursive:true})
const generateFile=(file,text)=>{
 const p=path.join(output,file+'.cjs')
 if(process.argv.includes('--build'))fs.writeFileSync(p,text)
 assert.equal(fs.readFileSync(p,'utf8'),text)
 return require(p)
}
let validation=0,sparse=0,restored=0,opCount=0
for(const f of fs.readdirSync(path.join(__dirname,'examples')).sort()){
 const d=read('poc/operations/examples/'+f),type=d.database.type
 const apply=generateFile(type,generate(d))
 const installed=apply(registry)
 assert.equal(apply(registry),installed)
 const send=(n,args)=>installed.execute(n,args,x=>x)
 if(d.operations.save){
  const nested=!!d.tables
  const doc=total=>({document:nested?{payload:{total}}:{pk:'p1',total}})
  const ok=doc(1)
  assert.deepEqual(send('save',ok).document,ok.document)
  for(const n of [null,-1,'1',undefined])assert.throws(()=>installed.execute('save',doc(n),()=>assert.fail('write dispatched')),/Validation failed/)
  if(type==='dynamodb'){
   assert.throws(()=>send('save',{document:{total:1}}),/Identity/)
   validation++
  }
  validation++
  const v=copy=>nested?copy.tables.measurements.properties.payload.document.validation:copy.collections.orders.document.validation
  assert.throws(()=>generate(alter(d,x=>v(x).scope='database')),/database scope/)
  assert.throws(()=>generate(alter(d,x=>v(x).scope='invalid')),/invalid scope/)
  assert.throws(()=>generate(alter(d,x=>v(x).via=['#/components/schemas/Record'])),/validator reference/)
  assert.throws(()=>generate(alter(d,x=>x.extensions.validators.Totals.target='#/operations/save')),/wrong validator owner/)
  assert.throws(()=>generate(alter(d,x=>delete x.operations.save)),/no explicit writer/)
  const next=alter(d,x=>{x.info.version='2.0';x.extensions.validators.Totals.$definition.properties.total.minimum=2})
  const upgrade=generateFile(type+'-v2',generate(next,d))
  assert.throws(()=>upgrade(new Map()),/prior/)
  const updated=upgrade(registry)
  assert.throws(()=>send('save',ok),/Stale/)
  assert.throws(()=>updated.execute('save',ok,x=>x),/Validation failed/)
  assert.deepEqual(updated.execute('save',doc(2),x=>x).document,doc(2).document)
  assert.equal(upgrade(registry),updated)
 }
 const request=(n,args)=>registry.get(JSON.stringify([type,d.database.name])).execute(n,args,x=>x)
 if(type==='cassandra'){
  const patch=request('patch',{'1':{id:3}}),clear=request('clear',{'1':{id:3}})
  assert.equal(patch.statement,'INSERT INTO samples JSON ? DEFAULT UNSET')
  assert.equal(clear.statement,'INSERT INTO samples JSON ? DEFAULT UNSET')
  assert.deepEqual(patch.params,['{"id":3}'])
  assert.deepEqual(clear.params,['{"id":3,"value":null}'])
  assert.throws(()=>request('patch',{'1':{id:3,value:null}}))
  sparse++
 }
 if(type==='hbase'){
  const put=request('update',{row:'a',value:''}),del=request('delete',{row:'a'})
  assert.equal(put.method,'Put.addColumn');assert.equal(put.value.length,0)
  assert.equal(del.method,'Delete.addColumns');assert.equal(del.qualifier.toString(),'value')
  assert(!('value' in del));assert.throws(()=>request('update',{row:'a'}))
  sparse++
 }
 if(type==='influxdb3'){
  assert.equal(request('append',{time:1,reading:{base:3,value:0}}).line,'samples base=3i,value=0i 1')
  assert.equal(request('append',{time:1,reading:{base:3}}).line,'samples base=3i 1')
  assert.throws(()=>request('append',{time:1,reading:{base:3,value:null}}))
  sparse++
 }
}
for(const name of fs.readdirSync(path.join(db,'examples'))){
 const f='examples/'+name+'/orders.dbapi.yaml'
 if(!fs.existsSync(path.join(db,f)))continue
 const approved=read(f),inventory=structuredClone(approved)
 delete inventory.operations;delete inventory.components
 inventory.info.version='unpublished'
 const entity=Object.values(inventory.tables||inventory.collections||inventory.keyPatterns)[0]
 delete entity.id;delete entity.actions
 for(const p of Object.values(entity.properties)){delete p.document;delete p.serialization}
 const result=compose(inventory,approved)
 assert.deepEqual(result.document,approved)
 assert(!Object.hasOwn(result.document,'coverage'))
 assert.throws(()=>compose(inventory,alter(approved,x=>x.operations.findOrder.reads=['#/tables/Absent'])),/Unresolved/)
 opCount+=Object.keys(result.document.operations).length;restored++
 delete entity.properties[Object.keys(entity.properties)[0]]
 assert.throws(()=>compose(inventory,approved),/Review required/)
}
assert.deepEqual([validation,sparse,restored,opCount],[6,3,13,26])
console.log({validation,sparse,restored,opCount})
// Explicit input is required for facts outside the physical catalog.
{
 const approved=read('examples/redis/search.dbapi.yaml')
 const raw=alter(approved,d=>{delete d.keyPatterns;delete d.extensions})
 assert.throws(()=>compose(raw,approved),/Review/)
 const refs=['#/keyPatterns/Orders','#/keyPatterns/Invoices','#/extensions/searchIndexes/billing']
 const restored=compose(raw,approved,undefined,refs)
 assert.deepEqual(restored.document,approved)
 assert.deepEqual(restored.verify,refs)
 assert.throws(()=>compose(raw,approved,undefined,['#/database/name']),/physical fact/)
}
{
 const a=read('examples/dynamodb/orders.dbapi.yaml')
 a.collections.orders.additionalProperties=true
 const live=alter(a,d=>delete d.collections.orders.properties.buyer)
 const path='#/collections/orders/properties/buyer'
 assert.deepEqual(compose(live,a,undefined,[path]).document,a)
 delete a.collections.orders.additionalProperties;delete live.collections.orders.additionalProperties
 assert.throws(()=>compose(live,a,undefined,[path]),/physical fact/)
}
{
 const a=read('examples/postgresql/orders.dbapi.yaml')
 a.functions={One:{name:'one',$body:'SELECT 1'}}
 const live=alter(a,d=>delete d.functions.One.$body)
 assert.deepEqual(compose(live,a,undefined,['#/functions/One/$body']).document,a)
 const bad=alter(a,d=>d.operations.findOrder.command.statement='SELECT order_id FROM sales.unknown WHERE order_id = $1')
 assert.throws(()=>compose(bad,bad),/undeclared read target/)
 assert.throws(()=>compose(a,alter(a,d=>d.database.name='other')),/identity/)

 const disabled=alter(a,d=>d.tables.orders.actions=[])
 assert.throws(()=>compose(disabled,alter(a,d=>d.tables.orders.actions=['delete'])),/Review/)
}
for(const provider of ['postgresql','clickhouse']){
 const observed=read('poc/flyway/results/'+provider+'/head.dbapi.yaml')
 const approved=alter(observed,x=>{
   x.info={title:'Sales',version:'next'}
   x.tables.orders.id='sales.orders'
   x.operations={list:{reads:['#/tables/orders'],command:{language:'sql',statement:'SELECT id FROM sales.orders'},result:{cardinality:'many',decode:'rows'}}}
 })
 assert.deepEqual(compose(observed,approved).document,approved)
}
console.log('Verified supplied declarations, SQL references and both Flyway inventory joins')
let inputs=0
for(const f of fs.readdirSync(path.join(__dirname,'examples')).sort()){
 const approved=read('poc/operations/examples/'+f)
 const observed=structuredClone(approved)
 delete observed.operations;delete observed.components;delete observed.extensions
 const selected=[]
 if(observed.collections){
  delete observed.collections.orders.document
  if(approved.database.type==='dynamodb'){
   assert.equal(approved.collections.orders.document.validation.via.length,2)
   inputs++
  }
  inputs++
 }
 if(observed.tables?.measurements){delete observed.tables.measurements.properties.payload.document;inputs++}
 if(observed.tables?.samples){
  delete observed.tables.samples.properties.value.nullable
  selected.push('#/tables/samples/properties/value/nullable')
  const explicit=alter(observed,x=>x.tables.samples.properties.value.nullable=false)
  assert.throws(()=>compose(explicit,approved,undefined,selected),/physical fact/)
  inputs++
 }
 const recovered=compose(observed,approved,undefined,selected)
 assert.deepEqual(recovered.document,approved)
 assert(recovered.verify.length)
 assert.equal(generate(recovered.document),generate(approved))
}
assert.equal(inputs,9)
console.log('Reconstructed all nine scoped routes from reviewed fixture inputs')

// Check composition with each physical projection held fixed. No remote
// discovery is implied by removing the reviewed API from a local document.
let profiles=0
for(const provider of fs.readdirSync(path.join(db,'examples'))){
 const f='examples/'+provider+'/schema.dbapi.yaml'
 if(!fs.existsSync(path.join(db,f)))continue
 const approved=read(f)
 const observed=alter(approved,x=>{delete x.operations;delete x.components})
 assert.deepEqual(compose(observed,approved).document,approved,provider)
 profiles++
}
assert.equal(profiles,require('../../analytics/inventory.json').databases.length)
console.log('Recomposed '+profiles+' profile declarations')
{
 const pg=read('examples/postgresql/orders.dbapi.yaml')
 const command=pg.operations.findOrder.command
 command.parameters={$1:'text'}
 assert.deepEqual(compose(pg,pg).document,pg)
 command.parameters.$1={type:'text',optional:true}
 assert.throws(()=>compose(pg,pg),/cannot omit/)
 command.parameters.$1.default=''
 assert.deepEqual(compose(pg,pg).document,pg)
 command.parameters.$1.slot='$1'
 assert.throws(()=>compose(pg,pg),/binding/)
 const redis=read('examples/redis/orders.dbapi.yaml')
 redis.operations.findOrder.command.argv[1].parameters.order_id='#/runtime/operations/findOrder/parameters/missing'
 assert.throws(()=>compose(redis,redis),/Unresolved/)
 const sqlite=read('examples/sqlite/orders.dbapi.yaml')
 delete sqlite.operations.saveOrder.command.parameters['2']
 assert.throws(()=>compose(sqlite,sqlite),/positional parameters/)
}

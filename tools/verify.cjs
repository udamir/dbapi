const assert=require('node:assert/strict')
const fs=require('node:fs'),path=require('node:path'),Y=require('yaml')
const Ajv=require('ajv/dist/2020')
const {resolve,escape,load}=require('./references.cjs')
const {compact}=require('./flags.cjs')
function bind(x,ctx){
 if(typeof x==='string'&&(x.startsWith('#')||x.startsWith('/'))){
   assert(/^#\/runtime\/(operations\/[^/]+\/parameters|workflows\/[^/]+\/(inputs|variables|steps\/[^/]+\/outputs))(\/|$)/.test(x),'Expected a global runtime pointer: '+x)
   return resolve(ctx,x)
 }
 if(Array.isArray(x))return x.map(v=>bind(v,ctx))
 if(x&&typeof x==='object'){
   if(Object.keys(x).length===1&&Object.hasOwn(x,'literal'))return x.literal
   return Object.fromEntries(Object.entries(x).map(([k,v])=>[k,bind(v,ctx)]))
 }
 return x
}
const example={runtime:{
 operations:{findOrder:{parameters:{'a/b~c':[null,42]}},saveOrder:{parameters:{'a/b~c':[null,99]}}},
 workflows:{checkout:{steps:{write:{outputs:{id:'o7'}}},variables:{tenant:'shop'}}}
}}
const base='#/runtime/operations/findOrder/parameters/'
assert.equal(bind(base+'a~1b~0c/1',example),42)
assert.equal(bind(base+'a~1b~0c/0',example),null)
assert.equal(bind('#/runtime/operations/saveOrder/parameters/a~1b~0c/1',example),99)
assert.equal(bind('#/runtime/workflows/checkout/steps/write/outputs/id',example),'o7')
assert.equal(bind('#/runtime/workflows/checkout/variables/tenant',example),'shop')
assert.equal(bind({literal:'/orders/current'},example),'/orders/current')
assert.equal(resolve(example,'#'),example)
assert.equal(resolve({'a #ß/%':1},'#/'+escape('a #ß/%')),1)
for(const p of ['/runtime/operations/findOrder/parameters/a~1b~0c/0','#/bad%','#/inputs','$inputs.x',base+'a~2',base+'a~1b~0c/01',base+'missing','/constructor'])assert.throws(()=>resolve(example,p))
for(const p of ['#/inputs/order_id','#/parameters/order_id','/parameters/order_id','#/runtime/operations/findOrder/inputs/order_id','/inputs/order_id','/steps/write/outputs/id','/variables/tenant','#/runtime/inputs/order_id'])
 assert.throws(()=>bind(p,example),/global runtime pointer/)
function requestSchema(ctx,parameters,lookup=ref=>resolve(ctx,ref)){
  assert(parameters&&typeof parameters==='object'&&!Array.isArray(parameters))
  const required=[]
  const properties=Object.fromEntries(Object.entries(parameters).map(([name,p])=>{
    const param=typeof p==='string'?{schema:p}:p
    assert(/^(?:[^#]+)?#\/components\/schemas\//.test(param.schema),'Expected global schema pointer')
    assert(!['required','position','slot'].some(k=>Object.hasOwn(param,k)),'Unexpected binding key')
    if(!param.optional&&!Object.hasOwn(param,'default'))required.push(name)
    return [name,lookup(param.schema)]
  }))
  return {type:'object',additionalProperties:false,required,properties}
}
// The examples use simple statements with one distinct occurrence per slot.
function sqlArgs(c,values){
  const entries=Object.entries(c.parameters)
  const positions=new Set()
  const args=[]
  for(const [name] of entries){
    const anonymous=/^[1-9]\d*$/.test(name)
    assert(anonymous?Number(name)<=c.statement.split('?').length-1:c.statement.includes(name),'Unknown driver slot')
    const index=anonymous?Number(name)-1:/^[$:][1-9]\d*$/.test(name)?Number(name.slice(1))-1:
      entries.map(([key])=>c.statement.indexOf(key)).sort((a,b)=>a-b).indexOf(c.statement.indexOf(name))
    assert(Number.isInteger(index)&&index>=0&&index<entries.length&&!positions.has(index),'Invalid SQL position')
    positions.add(index)
    args[index]=values[name]
  }
  return args
}
assert.throws(()=>requestSchema(example,{x:{schema:'order_id',required:true}}),/global schema/)
const ctxForFlags={components:{schemas:{Name:{type:'string'}}}}
const param={schema:'#/components/schemas/Name'}
const required=requestSchema(ctxForFlags,{name:param.schema})
assert.deepEqual(required,requestSchema(ctxForFlags,{name:param}))
assert(!new Ajv().compile(required)({}))
for(const options of [{optional:true},{default:''}]){
 const optional=requestSchema(ctxForFlags,{name:{...param,...options}})
 assert(new Ajv().compile(optional)({}))
 assert(!new Ajv().compile(optional)({name:null}))
}
for(const key of ['required','slot','position'])assert.throws(()=>requestSchema(ctxForFlags,{name:{...param,[key]:false}}),/Unexpected binding key/)
const flagsFixture={
 tables:{T:{properties:{label:{nullable:false,required:false,default:false}},
   indexes:{Primary:{keys:['label'],unique:false}},$ext:{nativeSwitch:false}}},
 components:{schemas:{Closed:{type:'object',additionalProperties:false}}},
 operations:{save:{command:{body:{flag:false},parameters:{label:{type:'text',optional:false}}}}}
}
const clean=compact(flagsFixture)
assert.deepEqual(clean.tables.T.properties.label,{default:false})
assert.deepEqual(clean.tables.T.indexes.Primary,{keys:['label']})
assert.deepEqual(clean.operations.save.command.parameters.label,{type:'text'})
assert.equal(clean.tables.T.$ext.nativeSwitch,false)
assert.equal(clean.components.schemas.Closed.additionalProperties,false)
assert.equal(clean.operations.save.command.body.flag,false)
assert.deepEqual(compact(clean),clean)
// Checks for the shipped 0.1.0 fixtures. Do not interpret text in native payloads.
const {checkType}=require('./vendor-types.cjs')
for(const invalid of [{type:'text',nativeType:'text'},{typeRef:'#/enums/X'},{type:'#/tables/A'},{type:''},{}])
 assert.throws(()=>checkType(invalid,()=>({}),true))
assert.equal(checkType({type:'./library.yaml#/domains/Email'},p=>{assert.equal(p,'./library.yaml#/domains/Email');return {type:'text'}}),'./library.yaml#/domains/Email')
function checkSchema(d,lookup){
 assert.equal(d.dbapi,'0.1.0')
 require('./native.cjs').inspect(d,{lookup})
 assert.equal(typeof d.database.version,'string')
 assert.deepEqual(compact(d),d)
 function links(value){
   if(typeof value==='string' && value.startsWith('#/'))lookup(value)
   else if(value && typeof value==='object'){
     for(const [k,v] of Object.entries(value))if(!/^\$/.test(k)&&!['default','extensions'].includes(k))links(v)
   }
 }
 for(const [group,entities] of Object.entries(d)){
   if(['operations','components','extensions'].includes(group))continue
   links(entities)
   if(['tables','collections','keyPatterns','views','materializedViews'].includes(group)){
     for(const e of Object.values(entities))for(const f of Object.values(e.properties||{}))
       checkType(f,lookup,group==='tables')
   }
   if(!['tables','materializedViews'].includes(group))continue
   for(const [key,e] of Object.entries(entities)){
     const fields=Object.keys(e.properties)
     assert.deepEqual([...e.propertyOrder].sort(),fields.sort())
     assert(!e.options?.orderBy && !e.options?.rowSecurity)
     const primary=e.constraints?.primaryKey??{}
     for(const pk of Array.isArray(primary)?[primary]:Object.values(primary))
       for(const p of pk.fields??pk)assert.equal(!!e.properties[p].nullable,false)
     for(const p of Object.values(e.properties)){
       for(const fk of Object.values(p.foreignKeys??{})){
         const target=typeof fk==='string'?fk:fk.references
         if(typeof target==='string')assert(target.includes('#/')?lookup(target):e.properties[target])
       }
     }
   }
 }
}
async function main(){
 const root=path.join(__dirname,'../examples')
 const spec=fs.readFileSync(path.join(root,'../SPEC.md'),'utf8')
 const {expand,compact:short}=require('./compact.mjs')
 const profiles=fs.readdirSync(root,{recursive:true}).filter(f=>f.endsWith('schema.dbapi.yaml'))
 assert.equal(profiles.length,require('../analytics/inventory.json').databases.length)
 for(const file of profiles){
   const raw=Y.parse(fs.readFileSync(path.join(root,file),'utf8'))
   const expanded=expand(raw)
   assert.deepEqual(expand(expanded),expanded,file)
   assert.deepEqual(short(expanded),raw,file)
   assert.deepEqual(load(path.join(root,file)).document,expanded,file)
 }
 console.log(profiles.length+' compact profile round trips passed')
 for(const id of ['postgresql','clickhouse']){
   const file=path.join(root,id,'schema.dbapi.yaml')
   assert(spec.includes(fs.readFileSync(file,'utf8')))
   const {document,lookup}=load(file)
   checkSchema(document,lookup)
   assert.equal(document.database.type,id)
   if(id==='postgresql'){
     assert.equal(lookup('#/tables/orders/properties/id/generation/cache'),50)
     assert.equal(lookup('#/tables/orders/properties/customer_id/foreignKeys/customer_fk').references,'#/tables/customers/properties/id')
     assert.equal(document.tables.orders.properties[lookup('#/tables/orders/indexes/recent_paid/include/0')].type,'numeric(12,2)')
   }else{
     assert.deepEqual(document.tables.events.lifecycleOrder.map(p=>document.tables.events.lifecycle[p].action),['move','delete'])
     assert.equal(document.materializedViews.totals.materialization.refresh,'onInsert')
   }
 }
 console.log('PostgreSQL and ClickHouse schema checks passed')
 const names=fs.readdirSync(root,{withFileTypes:true}).filter(e=>e.isDirectory()&&fs.existsSync(path.join(root,e.name,'orders.dbapi.yaml'))&&!e.name.startsWith('.')).map(e=>e.name).sort()
 assert.equal(names.length,13)
 for(const [id,useSplit] of [...names.map(n=>[n,false]),['sqlite',true]]){
  const read=f=>fs.readFileSync(path.join(root,id,f),'utf8')
  const raw=read('orders.dbapi.yaml')
  assert(!/\$(?:ref|inputs|steps|variables)\b/.test(raw))
  const w=Y.parse(read('workflow.yaml'))
  const {document:d,lookup}=load(useSplit?path.join(__dirname,'../examples/split/dbapi.yaml'):path.join(root,id,w.source))
  if(useSplit){
    const original=require('./compact.mjs').expand(Y.parse(raw))
    const expanded=structuredClone(d)
    for(const [name,op] of Object.entries(expanded.operations)){
      const old=original.operations[name].command.parameters['1']
      assert.deepEqual(lookup(op.command.parameters['1']),resolve(original,old))
      op.command.parameters['1']=old
    }
    assert.deepEqual(expanded,original)
    assert.throws(()=>lookup('./shared.yaml#/missing'),/Unresolved/)
    assert.throws(()=>lookup('../README.md'),/Outside workspace/)
    assert.throws(()=>lookup('https://example.com/db.yaml#/x'),/relative file/)
  }
  assert(!Object.hasOwn(d,'runtime'))
  checkSchema(d,lookup)
  const ctx={...d,runtime:{operations:Object.create(null)}}
  const entity=lookup(d.operations.saveOrder.writes[0])
  if(d.tables){
    const ddl=read('setup.sql')
    const ordered=entity.propertyOrder
    const actual=[...ddl.matchAll(/^  (\w+)\s+/gm)].map(m=>m[1]).filter(k=>k!=='CONSTRAINT'&&k!=='PRIMARY')
    assert.deepEqual(ordered,id==='oracle'?actual.map(k=>k.toUpperCase()):actual)
    if(id==='clickhouse'){
      assert.equal(entity.layout.orderBy[0].field,'order_id')
      assert.equal(entity.layout.primaryKey[0].field,'order_id')
      assert(!entity.constraints.primaryKey)
    }else if(id==='bigquery')assert(entity.properties.order_id.primaryKey)
    else assert.deepEqual(Object.values(entity.constraints.primaryKey),[[id==='oracle'?'ORDER_ID':'order_id']])
    if(id==='supabase')assert.equal(entity.rowSecurity.mode,'enabled')
  }else{
    const setup=Y.parse(read('setup.yaml'))
    if(id==='mongodb'){
      assert.deepEqual(entity.$ext.validator,setup.commands[0].validator)
      assert(entity.indexes.by_id.unique)
    }
    if(id==='dynamodb'){
      assert.deepEqual({action:"CreateTable",TableName:entity.name??d.operations.saveOrder.writes[0].split('/').at(-1),...entity.$ext},setup)
      assert.deepEqual(Object.keys(entity.properties).filter(k=>entity.properties[k].type),setup.AttributeDefinitions.map(d=>d.AttributeName))
      assert.equal(entity.properties[entity.partitioning.terms[0].field],entity.properties.order_id)
    }
    if(id==='elasticsearch')assert.deepEqual({...entity.$ext.mappings,properties:Object.fromEntries(Object.entries(entity.properties).map(([k,{type}])=>[k,{type}]))},setup.body.mappings)
    if(id==='redis')assert(entity.parameters.order_id.required)
  }
  for(const p of Object.values(entity.properties))if(p.document){
    lookup(p.document.schema)
    for(const k of p.document.validation.via)lookup(k)
  }
  for(const ix of Object.values(entity.indexes||{}))for(const k of ix.keys??[])assert(entity.properties[k.field??k])
  const ajv=new Ajv({strict:true})
  const calls=[]
  for(const step of w.steps){
   const op=lookup(step.call),c=op.command
   assert(/^#\/operations\/[^/]+$/.test(step.call))
   const owner=decodeURIComponent(step.call.slice('#/operations/'.length)).replaceAll('~1','/').replaceAll('~0','~')
   assert(!Object.hasOwn(op,'inputs'))
   for(const p of op.reads||op.writes)assert.equal(lookup(p),entity)
   const accepts=ajv.compile(requestSchema(ctx,c.parameters,lookup))
   assert(accepts(step.input))
   assert(!accepts({...step.input,unexpected:'x'}))
   for(const key of Object.keys(c.parameters)){
     const omitted={...step.input}
     delete omitted[key]
     assert(!accepts(omitted))
     assert(!accepts({...step.input,[key]:null}))
   }
   if(op.writes)assert(!accepts(w.rejectBeforeWrite))
   ctx.runtime.operations[owner]={parameters:step.input}
   if(!c.statement){
     const prefix='#/runtime'+step.call.slice(1)+'/parameters/'
     const refs=new Set()
     for(const [,ptr] of JSON.stringify(c).matchAll(/"(#\/runtime\/[^"]*)"/g)){
       assert(ptr.startsWith(prefix),ptr)
       refs.add(ptr.slice(prefix.length))
     }
     assert.deepEqual(refs,new Set(Object.keys(c.parameters)))
   }
   if(op.result.schema)for(const row of step.expectRows)assert(ajv.compile(lookup(op.result.schema))(row))
   const params=c.statement?sqlArgs(c,step.input):[]
   if(c.statement){
     const reversed=Object.fromEntries(Object.entries(c.parameters).reverse())
     assert.deepEqual(sqlArgs({...c,parameters:reversed},step.input),params)
     assert.deepEqual(params,op.writes?['o7','b2','paid']:['o7'])
   }
   if(c.argv){
    const key=c.argv[1]
    assert.equal(lookup(key.key),entity)
    assert.equal(bind(key.parameters,ctx).order_id,'o7')
    if(op.writes)assert.deepEqual(bind(c.argv.slice(2),ctx),['buyer','b2','state','paid'])
   }
   if(c.pathParameters)assert.equal(bind(c.pathParameters,ctx).order_id,'o7')
   if(c.body)assert.deepEqual(bind(c.body,ctx),step.input)
   if(c.command)assert.deepEqual(bind(c.command.documents?.[0]||c.command.filter,ctx),step.input)
   if(c.Item||c.Key)assert.deepEqual(bind(c.Item||c.Key,ctx),Object.fromEntries(Object.entries(step.input).map(([k,v])=>[k,{S:v}])))
   calls.push([c.statement,params])
  }
  if(['sqlite','postgresql','supabase'].includes(id)){
   const sqlite=id==='sqlite'
   const db=sqlite?new (require('node:sqlite').DatabaseSync)(':memory:'):new (require('@electric-sql/pglite').PGlite)()
   try{
    await db.exec(read('setup.sql'))
    let rows
    for(const [sql,params] of calls)rows=sqlite?db.prepare(sql).all(...params).map(v=>({...v})):(await db.query(sql,params)).rows
    assert.deepEqual(rows,w.steps[1].expectRows)
   }finally{await db.close()}
   console.log(id,useSplit?'split SQL workflow passed':'SQL workflow passed')
  }
 }
 console.log(names.length,'pointer and binding checks passed')
}
main().catch(e=>{console.error(e);process.exitCode=1})

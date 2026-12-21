const assert=require('node:assert/strict')
const fs=require('node:fs'),path=require('node:path'),Y=require('yaml')
const Ajv=require('ajv/dist/2020')
const {resolve,escape,load,normalizeConstraints}=require('./references.cjs')
const {flag,compact}=require('./flags.cjs')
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
    assert(/^(?:[^#]+)?#\/components\/schemas\//.test(p.schema),'Expected global schema pointer')
    if(flag(p,'required'))required.push(name)
    return [name,lookup(p.schema)]
  }))
  return {type:'object',additionalProperties:false,required,properties}
}
// The examples use simple statements with one distinct occurrence per slot.
function sqlArgs(c,values){
  const entries=Object.entries(c.parameters)
  const positions=new Set()
  const args=[]
  for(const [name,{slot,position}] of entries){
    assert(slot&&c.statement.includes(slot),'Unknown driver slot')
    const index=slot==='?'?(position??(entries.length===1?1:0))-1:
      /^\$[1-9][0-9]*$/.test(slot)||/^:[1-9][0-9]*$/.test(slot)?Number(slot.slice(1))-1:
      entries.map(([,p])=>c.statement.indexOf(p.slot)).sort((a,b)=>a-b).indexOf(c.statement.indexOf(slot))
    assert(Number.isInteger(index)&&index>=0&&index<entries.length&&!positions.has(index),'Invalid SQL position')
    positions.add(index)
    args[index]=values[name]
  }
  return args
}
assert.throws(()=>requestSchema(example,{x:{schema:'order_id',required:true}}),/global schema/)
const ctxForFlags={components:{schemas:{Name:{type:'string'}}}}
const param={schema:'#/components/schemas/Name'}
const optional=requestSchema(ctxForFlags,{name:param})
assert.deepEqual(optional,requestSchema(ctxForFlags,{name:{...param,required:false}}))
assert(new Ajv().compile(optional)({}))
assert(!new Ajv().compile(optional)({name:null}))
assert.throws(()=>requestSchema(ctxForFlags,{name:{...param,required:'false'}}),/boolean required/)
assert.throws(()=>requestSchema(ctxForFlags,{name:{...param,required:null}}),/boolean required/)
const flagsFixture={
 tables:{T:{properties:{label:{nullable:false,required:false,default:{literal:false}}},
   keys:{Primary:{unique:false}},options:{nativeSwitch:false}}},
 components:{schemas:{Closed:{type:'object',additionalProperties:false}}},
 operations:{save:{command:{body:{flag:false},parameters:{label:{required:false}}}}}
}
const clean=compact(flagsFixture)
assert.deepEqual(clean.tables.T.properties.label,{default:{literal:false}})
assert.deepEqual(clean.tables.T.keys.Primary,{})
assert.deepEqual(clean.operations.save.command.parameters.label,{})
assert.equal(clean.tables.T.options.nativeSwitch,false)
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
     for(const [k,v] of Object.entries(value))if(!['extension','options','literal','extensions'].includes(k))links(v)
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
     const fields=Object.keys(e.properties).map(n=>'#/'+group+'/'+escape(key)+'/properties/'+escape(n))
     assert.deepEqual([...e.propertyOrder].sort(),fields.sort())
     assert(!e.options?.orderBy && !e.options?.rowSecurity)
     for(const c of Object.values(e.constraints||{})){
       if(c.kind==='primaryKey')for(const p of c.fields)assert(!lookup(p).nullable)
     }
     for(const c of require('./foreign-keys.mjs').foreignKeys(e,'#/'+group+'/'+escape(key))){
       const parent=lookup(c.target)
       for(const ref of c.targets)assert(Object.values(parent.properties).includes(lookup(ref)))
     }
   }
 }
}
async function main(){
 const root=path.join(__dirname,'../examples')
 const spec=fs.readFileSync(path.join(root,'../SPEC.md'),'utf8')
 for(const id of ['postgresql','clickhouse']){
   const file=path.join(root,id,'schema.dbapi.yaml')
   assert(spec.includes(fs.readFileSync(file,'utf8')))
   const {document,lookup}=load(file)
   checkSchema(document,lookup)
   assert.equal(document.database.type,id)
   if(id==='postgresql'){
     assert.equal(lookup('#/tables/Orders/properties/id/generation/cache'),50)
     assert.equal(lookup('#/tables/Orders/properties/customer_id/foreignKeys/customer_fk').references,'#/tables/Customers/properties/id')
     assert.equal(lookup(lookup('#/tables/Orders/indexes/recent_paid/include/0')).type,'numeric(12,2)')
   }else{
     assert.deepEqual(document.tables.Events.lifecycleOrder.map(p=>lookup(p).action),['move','delete'])
     assert.equal(document.materializedViews.Totals.materialization.refresh,'onInsert')
   }
 }
 console.log('PostgreSQL and ClickHouse schema checks passed')
 const names=fs.readdirSync(root,{withFileTypes:true}).filter(e=>e.isDirectory()&&e.name!=='split'&&!e.name.startsWith('.')).map(e=>e.name).sort()
 assert.equal(names.length,13)
 for(const [id,useSplit] of [...names.map(n=>[n,false]),['sqlite',true]]){
  const read=f=>fs.readFileSync(path.join(root,id,f),'utf8')
  const raw=read('orders.dbapi.yaml')
  assert(!/\$(?:ref|inputs|steps|variables)\b/.test(raw))
  const w=Y.parse(read('workflow.yaml'))
  const {document:d,lookup}=load(useSplit?path.join(__dirname,'../examples/split/dbapi.yaml'):path.join(root,id,w.source))
  if(useSplit){
    const original=normalizeConstraints(Y.parse(raw))
    const expanded=structuredClone(d)
    for(const [name,op] of Object.entries(expanded.operations)){
      const param=op.command.parameters.order_id
      const old=original.operations[name].command.parameters.order_id
      assert.deepEqual(lookup(param.schema),resolve(original,old.schema))
      param.schema=old.schema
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
    const ordered=entity.propertyOrder.map(p=>p.split('/').pop())
    const actual=[...ddl.matchAll(/^  (\w+)\s+/gm)].map(m=>m[1]).filter(k=>k!=='CONSTRAINT'&&k!=='PRIMARY')
    assert.deepEqual(ordered,actual)
    if(id==='clickhouse'){
      assert.equal(entity.layout.orderBy[0].field,entity.keys.ById.fields[0])
      assert(!entity.keys.ById.unique)
    }else assert.equal(lookup(entity.keys.ById.validation.via[0]),entity.constraints.Primary)
    if(id==='supabase')assert.equal(entity.rowSecurity.mode,'enabled')
    if(id==='bigquery')assert.equal(entity.constraints.Primary.validation.enforcement,'disabled')
  }else{
    const setup=Y.parse(read('setup.yaml'))
    if(id==='mongodb'){
      assert.deepEqual(entity.constraints.Validator.extension.value,setup.commands[0].validator)
      assert.equal(lookup(entity.keys.ById.validation.via[0]),entity.indexes.ById)
    }
    if(id==='dynamodb'){
      assert.deepEqual(entity.extension.value,setup)
      assert.deepEqual(Object.keys(entity.properties).filter(k=>entity.properties[k].type),setup.AttributeDefinitions.map(d=>d.AttributeName))
      assert.equal(lookup(entity.partitioning.terms[0].field),entity.properties.order_id)
    }
    if(id==='elasticsearch')assert.deepEqual(entity.extension.value,setup.body)
    if(id==='redis')assert(entity.parameters.order_id.required)
  }
  for(const p of Object.values(entity.properties))if(p.document){
    lookup(p.document.schema)
    for(const k of p.document.validation.via)lookup(k)
  }
  for(const k of [...Object.values(entity.keys),...Object.values(entity.constraints||{})])
    for(const p of [...k.fields||[],...k.partition||[]])lookup(p)
  for(const ix of Object.values(entity.indexes||{}))for(const k of ix.keys)lookup(k.field)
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

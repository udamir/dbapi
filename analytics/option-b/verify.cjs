const fs=require('node:fs'),path=require('node:path'),Y=require('yaml'),assert=require('node:assert/strict')
const Ajv=require('ajv/dist/2020')
const {DatabaseSync}=require('node:sqlite')
const {PGlite}=require('@electric-sql/pglite')
const {assemble,validate,resolve}=require('./validate.cjs')
const {flag,compact}=require('../../tools/flags.cjs')
async function run(){
 const root=path.join(__dirname,'examples')
 const names=fs.readdirSync(root).filter(n=>!n.startsWith('.')).sort()
 assert.equal(names.length,13)
 for(const id of names){
  const read=f=>fs.readFileSync(path.join(root,id,f),'utf8')
  const yaml=f=>Y.parse(read(f+'.yaml'))
  const doc=yaml('orders.dbapi'),contract=yaml('contract'),native=yaml('native')
  assert.deepEqual(doc,assemble(native,contract))
  assert.equal(doc.database.type,id)
  validate(doc)
  assert.deepEqual(compact(doc),doc)
  const group=doc.tables?'tables':doc.collections?'collections':'keyPatterns'
  const props=doc[group].Orders.properties
  for(const [field,p] of Object.entries(props)){
   const optional=id==='redis'||id==='elasticsearch'||(id==='dynamodb'&&field!=='order_id')
   assert.equal(flag(p,'required'),!doc.tables&&!optional,id+' '+field+' requirement')
   assert.equal(flag(p,'nullable'),optional&&id!=='redis',id+' '+field+' nullability')
  }
  const broken=structuredClone(doc)
  const buyer=broken[group].Orders.properties.buyer
  buyer.presence={missing:'allow'}
  assert.throws(()=>validate(broken),/legacy presence/)
  delete buyer.presence
  buyer.nullable='false'
  assert.throws(()=>validate(broken),/boolean nullable/)
  buyer.nullable=false
  buyer.required=false
  validate(broken)
  const omitted=structuredClone(broken)
  delete omitted[group].Orders.properties.buyer.required
  delete omitted[group].Orders.properties.buyer.nullable
  assert.deepEqual(compact(broken),compact(omitted))
  buyer.required=null
  assert.throws(()=>validate(broken),/boolean required/)
  const key=Object.keys(native).find(k=>k!=='database')
  if(key){
   const bad=structuredClone(contract)
   bad[key].Orders.name='wrong_order_name'
   assert.throws(()=>assemble(native,bad),/Conflicting declarations/)
  }
  const orphan=structuredClone(doc)
  orphan.operations.findOrder.reads=['#/tables/Missing']
  assert.throws(()=>validate(orphan),/Missing/)
  const workflow=yaml('workflow')
  const ajv=new Ajv({strict:true})
  const [save,find]=workflow.steps
  for(const s of workflow.steps){
   const op=doc.operations[s.call]
   const accepts=ajv.compile(resolve(doc,op.inputs.$ref))
   assert(accepts(s.input))
   if(s===save){
    assert(!accepts(workflow.rejectBeforeWrite))
    for(const field of Object.keys(s.input)){
     const omitted={...s.input}
     delete omitted[field]
     assert(!accepts(omitted))
     assert(!accepts({...s.input,[field]:null}))
    }
   }
   if(s.expectRows)for(const row of s.expectRows)assert(ajv.compile(resolve(doc,op.result.schema.$ref))(row))
  }
  if(!doc.tables)assert(yaml('setup'))
  else assert(read('setup.sql').includes('CREATE TABLE'))
  if(!['postgresql','sqlite','supabase'].includes(id)){console.log(id,'document checks passed');continue}
  const sqlite=id==='sqlite'
  const db=sqlite?new DatabaseSync(':memory:'):new PGlite()
  try{
   await db.exec(read('setup.sql'))
   const query=async(s,params=[])=>sqlite?db.prepare(s).all(...params).map(r=>({...r})):(await db.query(s,params)).rows
   const call=async({call,input})=>{
    const cmd=doc.operations[call].command
    return query(cmd.statement,cmd.parameters.map(p=>input[p.value.slice(8)]))
   }
   const fields=sqlite?await query("PRAGMA table_info(orders)"):await query("SELECT column_name as name FROM information_schema.columns WHERE table_schema='sales' AND table_name='orders' ORDER BY ordinal_position")
   assert.deepEqual(fields.map(f=>f.name),Object.keys(doc.tables.Orders.properties))
   assert.deepEqual(await call(find),[])
   await call(save)
   assert.deepEqual(await call(find),find.expectRows)
   await assert.rejects(call(save),/unique|duplicate/i)
   await assert.rejects(call({call:save.call,input:{...workflow.rejectBeforeWrite,order_id:'bad'}}),/check constraint/i)
   if(!sqlite){
    assert.deepEqual(await query('SELECT payload FROM sales.orders'),[{payload:props.payload.default.literal}])
    await assert.rejects(query('UPDATE sales.orders SET payload=NULL'),{code:'23502'})
    await assert.rejects(query("UPDATE sales.orders SET payload='{}'"),/payload_check/)
   }
   if(id==='supabase'){
    await db.exec('CREATE ROLE fixture_reader; GRANT USAGE ON SCHEMA sales TO fixture_reader; GRANT SELECT ON sales.orders TO fixture_reader; SET ROLE fixture_reader;')
    assert.deepEqual(await call(find),[])
   }
   console.log(id,sqlite?'SQLite':'PGlite','workflow and negative tests passed')
  }finally{await db.close()}
 }
}
run().catch(e=>{console.error(e);process.exitCode=1})

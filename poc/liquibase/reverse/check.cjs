const assert=require('node:assert/strict')
const {execFileSync}=require('node:child_process')
const Y=require('yaml')
const {PGlite}=require('@electric-sql/pglite')
const {escape}=require('../../../tools/references.cjs')
const {convert}=require('../convert.cjs')
const {plan}=require('./generate.cjs')
const {providers,read,write,catalog,inputs}=require('./fixtures.cjs')

function diff(a,b,path='#'){
  if (a===b)return []
  if (!a||!b||typeof a!=='object'||typeof b!=='object'||Array.isArray(a)!==Array.isArray(b))
    return [{path,expected:a,observed:b}]
  return [...new Set([...Object.keys(a),...Object.keys(b)])].flatMap(k=>diff(a[k],b[k],path+'/'+escape(k)))
}
function normalized(raw){
  const ids=raw.objects.map(o=>o.name).filter(n=>/^\.inner_id\.[a-f\d-]{36}$/.test(n))
  assert(ids.length<=1,'Cannot associate multiple generated storage tables')
  if(!ids.length)return raw
  // Preserve the inner table, its types, settings and all other SQL text.
  const result=structuredClone(raw)
  for(const row of result.objects)if(row.name===ids[0]){
    row.name='.inner_id.<generated>'
    row.create_table_query=row.create_table_query.replace(ids[0],row.name)
  }
  for(const row of [...result.columns,...result.indexes])if(row.owner===ids[0])row.owner='.inner_id.<generated>'
  return result
}
async function data(db,base,upgrade) {
  if(db==='clickhouse'){
    const result=JSON.parse(execFileSync(process.env.PYTHON||'python3',['rows.py'],{input:JSON.stringify([base,upgrade])}))
    assert.deepEqual(result,{before:{memo:'before',obsolete:42},oldRow:{note:'before',payload:'{}'},paidCount:2,sourceSum:30,viewSum:20,afterFixtureBackfill:30})
    return result
  }
  const client=new PGlite()
  try{
    await client.exec(base)
    await client.exec(`INSERT INTO sales.customers(id) VALUES(7);
      INSERT INTO sales.orders(customer_id,status,total,memo,payload)
      VALUES(7,'paid',10,'before','{"buyer":{"id":"b1"}}')`)
    await client.exec(upgrade)
    await client.exec("INSERT INTO sales.orders(customer_id,status,total,note) VALUES(7,'paid',20,'after')")
    const result=(await client.query(`SELECT note, payload #>> '{buyer,id}' AS buyer,
      (SELECT sum(total)::int FROM sales.paid) AS total FROM sales.orders WHERE id=1`)).rows[0]
    assert.deepEqual(result,{note:'before',buyer:'b1',total:30})
    return result
  }finally{await client.close()}
}
function guardTests(db,a,b){
  const {expand}=require('../../../tools/compact.mjs')
  assert.deepEqual(plan(a,expand(a)).changes,[])
  assert.deepEqual(plan(expand(b),b).blockers,[])
  a=expand(a)
  b=expand(b)
  const changed=structuredClone(a)
  changed.tables.orders.properties.memo.nullable=true
  changed.tables.orders.properties.id.nullable=false
  assert.deepEqual(plan(a,changed).changes,[])
  assert.deepEqual(plan(a,changed).blockers,[])
  const unsupported={}
  assert.deepEqual(plan(b,b).changes,[])
  assert.deepEqual(plan(b,b).blockers,[])
  function rejected(name,original,modified){
    const r=plan(original,modified)
    assert.equal(r.changelog,null,name)
    assert(r.blockers.length)
    unsupported[name]=r.blockers
  }
  if(db==='clickhouse')rejected('unapproved drop',a,b)
  for(const [name,alter] of Object.entries({
    'duplicate ID':d=>{d.tables.orders.properties.memo.id='same';d.tables.orders.properties.id.id='same'},
    'reordered columns':d=>d.tables.orders.propertyOrder.reverse(),
    'alter type':d=>d.tables.orders.properties.id.type='text',
    'ambiguous rename':d=>{
      const c=d.tables.orders.properties
      c.copy={...c.memo}; c.second={...c.memo}; delete c.memo
    },
    'access contract':d=>d.tables.orders.actions=['read'],
    'removed table':d=>delete d.tables.orders,
    'new required column without default':d=>d.tables.orders.properties.extra={type:'String'},
    'constraint removal':d=>delete d.tables.orders.constraints
  })){
    const c=structuredClone(a)
    alter(c)
    rejected(name,a,c)
  }
  const from=structuredClone(a)
  from.tables.orders.properties.memo.id='order-comment'
  const to=structuredClone(from)
  to.tables.orders.properties.other=to.tables.orders.properties.memo
  delete to.tables.orders.properties.memo
  to.tables.orders.propertyOrder=to.tables.orders.propertyOrder.map(k=>k==='memo'?'other':k)
  assert.equal(plan(from,to).changes[0].basis,'stable ID')
  return unsupported
}
async function check(db){
  const {base,target}=inputs(db)
  const v1=Y.parse(read('versions/'+db+'.v1.yaml')),v2=Y.parse(read('versions/'+db+'.v2.yaml'))
  const upgrade=read('generated/'+db+'.sql')
  const ids=Y.parse(read('migrations/'+db+'.yaml')).databaseChangeLog.map(x=>x.changeSet.id)
  assert.deepEqual([...upgrade.matchAll(/^-- Changeset .*?::(.*?)::dbapi$/gm)].map(m=>m[1]),ids)
  const expected=await catalog(db,target), actual=await catalog(db,base+upgrade)
  const project=c=>convert(db,c).doc
  const reconstructed=project(actual)
  const report={changesets:ids.length,
    rawDifferencePaths:diff(expected,actual).map(x=>x.path),
    
    baselineTargetDrift:diff(v2,project(expected)),
    catalogDrift:diff(normalized(expected),normalized(actual)),
    dbapiDrift:diff(v2,reconstructed),
    rejected:guardTests(db,v1,v2)}
  write('generated/'+db+'.reconstructed.yaml',Y.stringify(reconstructed,{lineWidth:0}))
  // Fault injection: remove a real rendered changeset and re-introspect.
  const parts=upgrade.split(/(?=^-- Changeset )/m)
  const missing=db==='postgresql'?1:parts.length-1
  parts.splice(missing,1)
  const damaged=project(await catalog(db,base+parts.join('')))
  report.omissionControl=diff(v2,damaged).map(d=>d.path)
  assert.deepEqual(report.omissionControl,[db==='postgresql'?'#/tables/orders/indexes/buyer_idx':'#/materializedViews'])
  report.rows=await data(db,base,upgrade)
  report.dataGaps=db==='clickhouse'?[
    {path:'#/materializedViews/totals',missingHistoricalAmount:report.rows.sourceSum-report.rows.viewSum,
      resolution:'Tested an explicit, one-time fixture backfill. Excluded from generated changes.'},
    {path:'#/tables/orders/properties/obsolete',lostValue:report.rows.before.obsolete,
      resolution:'Approved fixture drop. Restoring the column cannot recover the value.'}
  ]:[]
  report.originalRows=await data(db,base,target.slice(base.length))
  assert.deepEqual(report.rows,report.originalRows)
  write('generated/'+db+'.check.json',report)
  for(const key of ['baselineTargetDrift','catalogDrift','dbapiDrift'])assert.deepEqual(report[key],[],key)
  console.log(db,ids.length,'changesets, no drift. Omission detected:',report.omissionControl,report.rows)
}
;(async()=>{for(const db of providers)await check(db)})().catch(e=>{console.error(e.stack);process.exitCode=1})

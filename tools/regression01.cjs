const assert=require('node:assert/strict')
const {PGlite}=require('@electric-sql/pglite')
const {validateFile,validateDocument:verify}=require('../lib/validate.cjs')
const {generate}=require('../poc/flyway/generate.cjs')
const {discover}=require('../poc/flyway/discover.cjs')
const {plan}=require('../poc/liquibase/reverse/generate.cjs')
const {expand,compact}=require('./compact.mjs')
const read=file=>expand(validateFile(require('node:path').join(__dirname,'..',file)))
const pg=read('poc/flyway/results/postgresql/head.dbapi.yaml')
const ch=read('poc/flyway/results/clickhouse/head.dbapi.yaml')
const test=(doc,modify)=>{const copy=structuredClone(doc);modify(copy);return copy}
const temporal=read('examples/sqlserver/temporal.dbapi.yaml')
const temporalTable=d=>Object.values(d.tables).find(t=>t.temporal)
verify(read("examples/redis/search.dbapi.yaml"))
assert.throws(()=>verify(test(temporal,d=>{const period=temporalTable(d).temporal.period;period[0]=period[1]})))
assert.throws(()=>verify(test(temporal,d=>{const name=Object.keys(d.tables).find(n=>d.tables[n].temporal);temporalTable(d).temporal.history='#/tables/'+name})))
assert.throws(()=>verify(test(pg,d=>d.extensions={securityLabels:{X:{language:'sql',expression:'x',target:'#/tables/orders/properties'}}})))
const sqlite={dbapi:'0.1.0',database:{type:'sqlite'},tables:{T:{properties:{a:{type:'TEXT',nullable:true,primaryKey:true}}}}}
verify(sqlite)
for(const value of ['STRICT','WITHOUT ROWID'])assert.throws(()=>verify(test(sqlite,d=>d.tables.T.$ext=value)))
assert.throws(()=>verify(test(sqlite,d=>d.tables.T.properties.a.type='INTEGER')))
assert.throws(()=>generate(test(pg,d=>d.tables.orders.constraints.primaryKey.orders_pkey={fields:['id'],$ext:'NOT VALID'})))
assert.throws(()=>generate(test(ch,d=>d.tables.orders.$ext={language:'invalid',expression:'SETTINGS x=1'})))
assert.match(generate(test(ch,d=>d.tables.orders.properties.note.type='LowCardinality(Nullable(String))')).files['V1__schema.sql'],/LowCardinality/)
assert.throws(()=>generate(test(ch,d=>d.tables.orders.properties.note.type='Array(Nullable(String))')))
const versions=['v1','v2'].map(v=>read('poc/liquibase/reverse/versions/clickhouse.'+v+'.yaml'))
const approvals=['#/tables/orders/properties/obsolete','#/tables/orders/properties/memo->#/tables/orders/properties/note']
const verified=['#/tables/orders/properties']
assert(plan(...versions,approvals,verified).changelog)
assert.equal(plan(...versions,approvals).changelog,null)
assert.equal(plan(...versions,approvals,['#/tables/other/properties']).changelog,null)
assert.equal(plan(...versions,[approvals[0]],verified).changelog,null)
assert.equal(plan(...versions,[approvals[1]],verified).changelog,null)
async function run(){
 const db=new PGlite()
 try{
  const fresh=d=>generate(d).files['V1__schema.sql']
  const source=compact(pg)
  assert.deepEqual(generate(source),generate(pg))
  assert.deepEqual(plan(pg,source).changes,[])
  const nativeIndex=test(source,d=>d.tables.orders.indexes.by_combo={
    $keys:{language:'sql',expression:['customer_id', 'lower(currency)', 'id DESC NULLS LAST']},
    include:['total']
  })
  const expected=/customer_id, lower\(currency\), id DESC NULLS LAST\) INCLUDE \(total\)/
  assert.match(fresh(nativeIndex),expected)
  assert.match(plan(source,nativeIndex).changes[0].sql,expected)
  assert.throws(()=>generate(test(nativeIndex,d=>d.tables.orders.indexes.by_combo.keys=['id'])))
  assert.throws(()=>generate(test(nativeIndex,d=>d.tables.orders.indexes.by_combo.$keys.language='clickhouse')))
  const layout={}
  require('./clickhouse.cjs').storage(layout,{
    name:'orders',engine:'MergeTree',sorting_key:"customer_id, coalesce(total, 0), id",
    primary_key:"customer_id",partition_key:"toStartOfInterval(created, INTERVAL 1 DAY)"
  })
  const projection=require('./format.mjs').modernize({database:{type:'clickhouse'},tables:{orders:layout}})
  const t=projection.tables.orders
  assert.deepEqual(t.layout.$orderBy,['customer_id','coalesce(total, 0)','id'])
  assert.deepEqual(t.layout.primaryKey,['customer_id'])
  assert.deepEqual(t.partitioning.$terms,['toStartOfInterval(created, INTERVAL 1 DAY)'])
  const custom=test(ch,d=>Object.assign(d.tables.orders,t))
  assert.match(fresh(custom),/PARTITION BY toStartOfInterval\(created, INTERVAL 1 DAY\) PRIMARY KEY \(customer_id\) ORDER BY \(customer_id, coalesce\(total, 0\), id\)/)
  const noIndex=test(pg,d=>delete d.tables.orders.indexes.recent_paid)
  const addedIndex=plan(noIndex,pg)
  assert(addedIndex.changelog)
  assert.match(addedIndex.changes[0].sql,/customer_id, id desc NULLS last\) INCLUDE \(total\) WHERE/)
  const append=test(pg,d=>{
    const orders=d.tables.orders
    orders.properties.flag={type:'boolean',default:false}
    orders.properties.label={type:'text',default:"O'Brien"}
    orders.propertyOrder.push('label','flag')
  })
  const appended=plan(pg,append)
  assert(appended.changelog)
  assert.match(appended.changes[0].sql,/label text DEFAULT 'O''Brien'/)
  assert.match(appended.changes[1].sql,/flag boolean DEFAULT false/)
  const anonymous=test(pg,d=>{
   const t=d.tables.customers
   t.properties.id.primaryKey=true
   delete t.constraints
   d.tables.orders.properties.customer_id.foreignKeys={customers:'#/tables/customers'}
  })
  verify(anonymous)
  const ddl=fresh(anonymous)
  assert.doesNotMatch(ddl,/CONSTRAINT anonymous_|CONSTRAINT customers_pkey/)
  assert.match(ddl,/ADD FOREIGN KEY \(customer_id\) REFERENCES sales\.customers MATCH/)
  await db.exec(ddl)
  await db.exec('DROP SCHEMA sales CASCADE')
  await db.exec(fresh(pg))
  await db.exec('DROP SCHEMA sales CASCADE')
  const pending=test(pg,d=>d.tables.orders.constraints.checks.orders_total_check.$ext='NOT VALID')
  const pendingSql=fresh(pending)
  assert.match(pendingSql,/ADD CONSTRAINT orders_total_check CHECK .* NOT VALID/)
  await db.exec(pendingSql)
  const pendingState=await db.query("SELECT convalidated FROM pg_constraint WHERE conname='orders_total_check'")
  assert.deepEqual(pendingState.rows,[{convalidated:false}])
  const captured=await discover('postgresql',async q=>(await db.query(q)).rows,1)
  assert.equal(captured.doc.tables.orders.constraints.checks.orders_total_check.$ext,'NOT VALID')
  await db.exec('DROP SCHEMA sales CASCADE')
  const d=test(pg,d=>{
   const t=d.tables.orders
   t.constraints.primaryKey={real_pk:{fields:['id'],include:['total']}}
   t.properties.note.name='remark'
   t.properties.note.default="O'Brien"
  })
  await db.exec(fresh(d))
  const rows=async q=>(await db.query(q)).rows
  assert.match((await rows("select pg_get_constraintdef(oid) ddl from pg_constraint where conname='real_pk'"))[0].ddl,/INCLUDE \(total\)/)
  assert.match((await rows("select column_default d from information_schema.columns where table_schema='sales' and column_name='remark'"))[0].d,/O''Brien/)
  await db.exec(`DROP SCHEMA sales CASCADE; CREATE SCHEMA sales;
    CREATE TABLE sales.customers(tenant int,id int,x int,CONSTRAINT customer_x UNIQUE NULLS NOT DISTINCT (x),CONSTRAINT customer_pk PRIMARY KEY(tenant,id) INCLUDE(x));
    CREATE TABLE sales.orders(customer_id int,tenant int NOT NULL,CONSTRAINT fk FOREIGN KEY(tenant,customer_id) REFERENCES sales.customers ON DELETE SET NULL(customer_id))`)
  const before=await discover('postgresql',rows,1)
  const order=before.doc.tables.orders
  assert.equal(order.constraints,undefined)
  const fk=order.properties.tenant.foreignKeys.fk
  assert(!Object.hasOwn(fk,'name'))
  assert.deepEqual(fk.references,[{tenant:'#/tables/customers/properties/tenant'},{customer_id:'#/tables/customers/properties/id'}])
  assert.equal(order.properties.customer_id.foreignKeys,undefined)
  const implicit=test(before.doc,d=>{
    const ref=d.tables.orders.properties.tenant.foreignKeys.fk
    ref.references='#/tables/customers'
    ref.fields=['tenant','customer_id']
  })
  verify(implicit)
  assert.match(fresh(implicit),/REFERENCES sales\.customers MATCH/)
  const changed=test(before.doc,d=>d.tables.orders.properties.tenant.foreignKeys.fk.onUpdate='CASCADE')
  assert.throws(()=>generate(changed,before.doc),/Foreign key alteration/)
  assert.equal(plan(before.doc,changed).changelog,null)
  assert.deepEqual(fk.deleteFields,['customer_id'])
  assert.equal(before.doc.tables.customers.constraints.unique.customer_x.nullsNotDistinct,true)
  assert.deepEqual(before.doc.tables.customers.constraints.primaryKey.customer_pk.include,['x'])
  await db.exec('DROP SCHEMA sales CASCADE')
  await db.exec(fresh(before.doc))
  assert.deepEqual((await discover('postgresql',rows,1)).doc,before.doc)
  await db.exec('INSERT INTO sales.customers VALUES(2,7,9);INSERT INTO sales.orders VALUES(7,2);DELETE FROM sales.customers')
  assert.deepEqual(await rows('select * from sales.orders'),[{tenant:2,customer_id:null}])
  await db.exec(`DROP SCHEMA sales CASCADE; CREATE SCHEMA sales;
    CREATE TABLE sales."customer/list" ("id~key" int PRIMARY KEY);
    CREATE TABLE sales.orders ("customer/id" int CONSTRAINT "customer/list" REFERENCES sales."customer/list"("id~key"))`)
  const escaped=await discover('postgresql',rows,1)
  const escapedKeys=escaped.doc.tables.orders.properties['customer/id'].foreignKeys
  assert.equal(escapedKeys['customer/list'].name,'customer/list')
  assert.equal(escapedKeys['customer/list'].references,'#/tables/customer~1list/properties/id~0key')
  await db.exec('DROP SCHEMA sales CASCADE')
  const unnamed=test(escaped.doc,d=>delete d.tables.orders.properties['customer/id'].foreignKeys['customer/list'].name)
  assert.match(fresh(unnamed),/ADD FOREIGN KEY \("customer\/id"\)/)
  const multiple=test(unnamed,d=>{
   const keys=d.tables.orders.properties['customer/id'].foreignKeys
   keys.also_customer={references:keys['customer/list'].references,onDelete:'RESTRICT'}
  })
  const reordered=test(multiple,d=>{
   const p=d.tables.orders.properties['customer/id']
   p.foreignKeys=Object.fromEntries(Object.entries(p.foreignKeys).reverse())
  })
  assert.deepEqual(generate(reordered,multiple).files,{})
  assert.deepEqual(plan(multiple,reordered).blockers,[])
  assert.deepEqual(plan(multiple,reordered).changes,[])
  await db.exec(fresh(escaped.doc))
  assert.deepEqual((await discover('postgresql',rows,1)).doc,escaped.doc)
  console.log('0.1 checks passed including selective deletion, key coverage and catalog replay')
 }finally{await db.close()}
}
run().catch(e=>{console.error(e);process.exitCode=1})

const assert=require('node:assert/strict')
const {PGlite}=require('@electric-sql/pglite')
const {load,resolve,normalizeConstraints}=require('./references.cjs')
const {inspect}=require('./native.cjs')
const {generate}=require('../poc/flyway/generate.cjs')
const {discover}=require('../poc/flyway/discover.cjs')
const {plan}=require('../poc/liquibase/reverse/generate.cjs')
const read=file=>load(require('node:path').join(__dirname,'..',file)).document
const pg=read('examples/postgresql/schema.dbapi.yaml')
const ch=read('examples/clickhouse/schema.dbapi.yaml')
const test=(doc,modify)=>{const copy=structuredClone(doc);modify(copy);return copy}
const verify=d=>inspect(d,{lookup:p=>resolve(d,p)})
const T='#/tables/Orders/properties/'
const temporal=test(pg,d=>d.tables.Orders.temporal={mode:'systemVersioned',period:[T+'id',T+'customer_id'],history:'#/tables/Customers'})
verify(temporal)
verify(read("examples/sqlserver/temporal.dbapi.yaml"))
verify(read("examples/redis/search.dbapi.yaml"))
assert.throws(()=>verify(test(temporal,d=>d.tables.Orders.temporal.period[0]=T+'customer_id')))
assert.throws(()=>verify(test(temporal,d=>d.tables.Orders.temporal.history='#/tables/Orders')))
assert.throws(()=>verify(test(pg,d=>d.extensions={securityLabels:{X:{language:'sql',value:'x',target:'#/tables/Orders/properties'}}})))
const sqlite={dbapi:'0.1.0',database:{type:'sqlite'},tables:{T:{properties:{a:{type:'TEXT',nullable:true,constraints:{pk:{kind:'primaryKey'}}}}}}}
normalizeConstraints(sqlite)
for(const value of ['STRICT','WITHOUT ROWID'])assert.throws(()=>normalizeConstraints(test(sqlite,d=>d.tables.T.extension={language:'sql',value})))
assert.throws(()=>normalizeConstraints(test(sqlite,d=>d.tables.T.properties.a.type='INTEGER')))
assert.throws(()=>generate(test(pg,d=>d.tables.Orders.constraints.orders_pk.validation.state='pending')))
assert.throws(()=>generate(test(ch,d=>d.tables.Events.extension.language='invalid')))
assert.match(generate(test(ch,d=>d.tables.Events.properties.comment.type='LowCardinality(Nullable(String))')).files['V1__schema.sql'],/LowCardinality/)
assert.throws(()=>generate(test(ch,d=>d.tables.Events.properties.comment.type='Array(Nullable(String))')))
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
  await db.exec(fresh(pg))
  await db.exec('DROP SCHEMA sales CASCADE')
  const d=test(pg,d=>{
   const t=d.tables.Orders
   t.constraints.orders_pk.name='real_pk'
   t.constraints.orders_pk.include=[T+'total']
   t.properties.note.name='remark'
   t.properties.note.default={literal:"O'Brien"}
  })
  await db.exec(fresh(d))
  const rows=async q=>(await db.query(q)).rows
  assert.match((await rows("select pg_get_constraintdef(oid) ddl from pg_constraint where conname='real_pk'"))[0].ddl,/INCLUDE \(total\)/)
  assert.match((await rows("select column_default d from information_schema.columns where table_schema='sales' and column_name='remark'"))[0].d,/O''Brien/)
  await db.exec(`DROP SCHEMA sales CASCADE; CREATE SCHEMA sales;
    CREATE TABLE sales.customers(tenant int,id int,x int,CONSTRAINT customer_pk PRIMARY KEY(tenant,id) INCLUDE(x));
    CREATE TABLE sales.orders(customer_id int,tenant int NOT NULL,CONSTRAINT fk FOREIGN KEY(tenant,customer_id) REFERENCES sales.customers ON DELETE SET NULL(customer_id))`)
  const before=await discover('postgresql',rows,1)
  const order=before.doc.tables.orders
  assert.equal(order.constraints,undefined)
  const fk=order.properties.tenant.foreignKeys.fk
  assert(!Object.hasOwn(fk,'name'))
  assert.equal(fk.references,'#/tables/customers/properties/tenant')
  assert.equal(order.properties.customer_id.foreignKeys.fk.references,'#/tables/customers/properties/id')
  assert.deepEqual(fk.fieldOrder,['#/tables/orders/properties/tenant','#/tables/orders/properties/customer_id'])
  const changed=test(before.doc,d=>d.tables.orders.properties.tenant.foreignKeys.fk.onUpdate='CASCADE')
  assert.throws(()=>generate(changed,before.doc),/Foreign key alteration/)
  assert.equal(plan(before.doc,changed).changelog,null)
  assert.deepEqual(fk.deleteFields,['#/tables/orders/properties/customer_id'])
  assert.deepEqual(before.doc.tables.customers.constraints.customer_pk.include,['#/tables/customers/properties/x'])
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

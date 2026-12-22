const assert = require('node:assert/strict')
const fs = require('node:fs')
const {execFileSync} = require('node:child_process')
const {PGlite} = require('@electric-sql/pglite')
const Y = require('yaml')
const {convert} = require('./convert.cjs')
process.chdir(__dirname)
const read = file=>fs.readFileSync('generated/'+file,'utf8')
function verify(provider,expected) {
  const report=JSON.parse(read(provider+'.report.json'))
  assert.deepEqual(report.changesets,expected)
  const sql=read(provider+'.sql')
  assert.equal(report.sqlSha256,require('node:crypto').createHash('sha256').update(sql).digest('hex'))
  assert.doesNotMatch(sql,/sales\.debug/)
  const d=Y.parse(read(provider+'.dbapi.yaml'))
  assert.equal(d.dbapi,'0.1.0')
  assert(!('info' in d || 'coverage' in d || 'name' in d.database))
  const t=d.tables.orders
  assert.deepEqual(t.actions,[])
  assert.equal(t.properties.note.nullable,true)
  assert(!t.properties.memo && !t.properties.obsolete)
  assert.deepEqual(d.views.paid.dependsOn,['#/tables/orders'])
  assert(report.issues.length && report.coverage.status==='partial')
  return d
}
async function test(){
  const pg=verify('postgresql',['pg.yaml::pg-base::demo','pg.yaml::pg-evolve::demo','pg.sql::pg-orders::demo','pg.sql::pg-review::demo'])
  const ch=verify('clickhouse',['ch.sql::ch-base::demo','ch.sql::ch-evolve::demo','ch.sql::ch-read::demo'])
  assert.deepEqual(Object.keys(pg.tables.customers.properties),['id','email'])
  const p=pg.tables.orders,c=ch.tables.orders
  assert.deepEqual(pg.enums.status,['draft','paid','cancelled'])
  assert.equal(p.properties.payload.type,'jsonb')
  assert.equal(p.properties.payload.document,undefined)
  assert.equal(p.properties.status.type,'#/enums/status')
  assert.equal(p.properties.id.generation.mode,'always')
  assert.deepEqual(p.constraints.primaryKey.orders_pkey,['id'])
  assert.equal(p.properties.status.default,'draft')
  assert.equal(p.properties.payload.$default,"'{}'::jsonb")
  const fk=p.properties.customer_id.foreignKeys.orders_customer_id_fkey
  assert.equal(fk.references,'#/tables/customers/properties/id')
  assert(!Object.hasOwn(fk,'name'))
  assert.equal(fk.onDelete,'CASCADE')
  assert.equal(p.constraints.orders_customer_id_fkey,undefined)
  assert.deepEqual(Object.keys(p.indexes),['buyer_idx','payload_idx'])
  assert.match(p.indexes.buyer_idx.$keys[0],/buyer,id/)
  assert.match(p.indexes.buyer_idx.$where,/paid/)
  assert.equal(p.indexes.payload_idx.$keys[0],'payload jsonb_path_ops')
  assert.deepEqual(Object.keys(ch.tables),['orders'])
  assert(!p.keys && !c.keys)
  assert.deepEqual(c.layout.orderBy,['customer_id','id'])
  assert.deepEqual(c.indexes.by_customer.keys,['customer_id'])
  assert.equal(c.partitioning.$terms[0],'toYYYYMM(created)')
  assert.equal(c.lifecycle.expiry.$at,'created + toIntervalDay(365)')
  assert.match(c.$ext,/^SETTINGS index_granularity = 4096/)
  assert.equal(p.indexes.buyer_idx.$ext,undefined)
  assert.equal(p.indexes.buyer_idx.keys,undefined)
  const mv=ch.materializedViews.totals
  assert.match(mv.$ext,/^SETTINGS /)
  assert.equal(mv.storage.$ext,'ENGINE = SummingMergeTree')
  assert.equal(mv.storage.layout.orderBy[0],'customer_id')
  assert.equal(c.indexes.by_customer.$ext,'GRANULARITY 4')
  assert.equal(c.constraints.checks.positive.$check,'total >= 0')
  assert.equal(c.properties.tax.generation.$compute,'total * 0.2')
  assert.equal(c.properties.tax.generation.mode,'stored')
  assert.deepEqual(ch.materializedViews.totals.dependsOn,['#/tables/orders'])
  const unknown=convert('clickhouse',{objects:[{name:'t',engine:'Memory',create_table_query:'CONSTRAINT ok CHECK (x + y > 1)'}],
    columns:[{owner:'t',name:'x',type:'Tuple(String, UInt8)'}],indexes:[]})
  for(const code of ['CHECK','TYPE']) assert(unknown.issues.some(i=>i.code===code))
  const db=new PGlite()
  try {
    await db.exec(read('postgresql.sql'))
    await db.exec("INSERT INTO sales.customers(id) VALUES(7); INSERT INTO sales.orders(customer_id,total) VALUES(7,10)")
    assert.equal((await db.query("SELECT count(*)::int AS n FROM sales.orders WHERE status='draft' AND note IS NULL AND tax=2 AND payload='{}'")).rows[0].n,1)
    for (const [sql,code] of [
      ['INSERT INTO sales.customers(id) VALUES(7)','23505'],
      ['INSERT INTO sales.orders(customer_id,total) VALUES(8,10)','23503'],
      ["UPDATE sales.orders SET payload='[]'",'23514'],
      ["UPDATE sales.orders SET payload=NULL",'23502'],
      ["UPDATE sales.orders SET total=-1",'23514'],
      ["UPDATE sales.orders SET status='missing'",'22P02']
    ]) await assert.rejects(db.exec(sql),e=>e.code===code)
    await db.exec("UPDATE sales.orders SET payload='{\"buyer\":false}',status='paid'")
    assert.equal((await db.query('SELECT * FROM sales.paid')).rows.length,1)
    await db.exec('DELETE FROM sales.customers')
    assert.equal((await db.query('SELECT * FROM sales.orders')).rows.length,0)
    console.log('PostgreSQL PK, FK, cascade, JSONB, NULL, default, generated, enum, CHECK and view passed')
  } finally {await db.close()}
  execFileSync(process.env.PYTHON||'python3',['probe.py'],{stdio:'inherit'})
}
test().catch(e=>{console.error(e.message);process.exitCode=1})

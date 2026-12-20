// NODE_PATH can point at an isolated installation of ajv, yaml and @electric-sql/pglite.
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const YAML = require('yaml')
const Ajv = require('ajv/dist/2020')
const { PGlite } = require('@electric-sql/pglite')
const read = file => fs.readFileSync(path.join(__dirname, file), 'utf8')
const ajv = new Ajv({strict: true, allowUnionTypes: true})
const validate = ajv.compile(require('./declarations.schema.json'))
const draft = YAML.parse(read('postgres.dbapi.yaml'))
for (const doc of [draft, ...['postgresql','mongodb','redis','clickhouse'].map(
  name => YAML.parse(read('legacy-examples/' + name + '.dbapi.yaml')))]) {
  assert(validate(doc), JSON.stringify(validate.errors))
}
const field = draft.tables.Orders.properties.payload
const negative = structuredClone(draft)
delete negative.tables.Orders.properties.payload.document.via
assert(!validate(negative))
const schemas = draft.components.schemas
const check = ajv.compile(schemas[field.document.$ref.split('/').pop()])
const checkResult = ajv.compile(draft.operations.byBuyer.result.schema)
const base = {currency:'EUR', buyer:{id:'b1'}}
const cases = [
  [base,true], [{...base, memo:null},true], [{...base, currency:'USD', memo:'ok', extra:1},true],
  [{...base,buyer:{id:'β',extra:true}},true],
  [null,false], [[],false], [1,false], ['x',false], [{},false],
  [{buyer:base.buyer},false], [{currency:'EUR'},false],
  ...[null,1,'CAD','eur'].map(currency=>[{...base,currency},false]),
  ...[{},null,[],{id:null},{id:''},{id:1}].map(buyer=>[{...base,buyer},false]),
  [{...base,memo:1},false]
]
async function run() {
  const db = new PGlite()
  try {
    console.log((await db.query('SHOW server_version')).rows)
    const sql = read('postgres.sql')
    await db.exec(sql)
    const squash = s=>s.replace(/\s+/g,'').replace(/;$/,'')
    for (const expression of [draft.tables.Orders.constraints.PayloadCheck.expression,
      draft.views.Receipts.query, require('./postgres-normalize.cjs').expression(draft.tables.Orders.indexes.BuyerIndex.keys[0])]) {
      assert(squash(sql).includes(squash(expression)))
    }
    const insert = value => db.query('INSERT INTO sales.orders(payload) VALUES ($1::jsonb)', [value])
    for (const [value, expected] of cases) {
      assert.equal(check(value),expected,JSON.stringify(value))
      if (expected) await insert(JSON.stringify(value))
      else await assert.rejects(insert(JSON.stringify(value)), {code:'23514',constraint:'valid_payload'})
    }
    await assert.rejects(insert(null), {code:'23502'})
    const {rows} = await db.query(draft.operations.byBuyer.command.statement,['b1'])
    assert.equal(rows.length,3)
    assert(rows.every(row=>checkResult(row) && row.state==='new' && row.buyer_id==='b1'))
    assert.deepEqual(rows.map(row=>row.currency).sort(),['EUR','EUR','USD'])
    const inspected = (await db.query(read('inspect.sql'), ['sales'])).rows
    assert.deepEqual(inspected.find(r=>r.kind==='enum').details,['new','paid'])
    assert(inspected.some(r=>r.name==='valid_payload' && r.details.validated))
    assert(inspected.some(r=>r.kind==='view' && r.name==='receipts'))
    assert(inspected.some(r=>r.name==='currency' && r.details.generated==='s'))
    assert.equal(inspected.filter(r=>r.kind==='index' && !r.details.constraintOwner).length,2)
    const indexes = await db.query("SELECT indexdef FROM pg_indexes WHERE schemaname='sales'")
    assert(indexes.rows.some(r=>r.indexdef.includes('jsonb_path_ops')))
    assert(indexes.rows.some(r=>r.indexdef.includes('orders_buyer')))
    console.log('Passed 5 documents, negative schema test,', cases.length, 'JSON cases, SQL NULL, view query and index checks')
  } finally { await db.close() }
}
run().catch(error=>{console.error(error);process.exitCode=1})

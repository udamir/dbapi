// Trusted sales fixture only. No arbitrary migration discovery or production connection.
const fs = require('node:fs')
const path = require('node:path')
const assert = require('node:assert/strict')
const { createHash } = require('node:crypto')
const { PGlite } = require('@electric-sql/pglite')
const YAML = require('yaml')
const Ajv = require('ajv/dist/2020')
const { normalizePostgres } = require('../postgres-normalize.cjs')
const read = file => fs.readFileSync(path.join(__dirname, file), 'utf8')
const plan = require('./example/plan.json')
const files = ['V1__orders.sql', 'V2__indexes.sql', 'R__receipts.sql', 'contract.yaml']
function load(entries) {
  assert.deepEqual(entries.map(x => x.file), files, 'Incomplete or unordered fixture')
  return entries.map(({file, sha256}) => {
    const body = read('example/' + file)
    assert.equal(createHash('sha256').update(body).digest('hex'), sha256, file)
    return body
  })
}
async function inspect(db) {
  return (await db.query(read('../inspect.sql'), ['sales'])).rows
}
async function build() {
  const inputs = load(plan)
  const {orderContract, ...doc} = YAML.parse(inputs.pop())
  const db = new PGlite()
  try {
    for (const body of inputs) await db.exec(body)
    const query = async sql => (await db.query(sql)).rows
    const [{server}] = await query("SELECT current_setting('server_version') AS server")
    assert.equal(server.split('.')[0],doc.database.version)
    assert.equal(doc.database.defaultNamespace,'sales')
    const rows = await inspect(db)
    const get = (kind,owner) => rows.filter(r => r.kind === kind && r.owner_name === owner)
    const one = (kind,owner,name) => {
      const row = get(kind,owner).find(r=>r.name===name)
      assert(row, 'Missing ' + name)
      return row.details
    }
    const values = one('enum','sales','state')
    doc.types = {OrderState:{name:'state',kind:'enum',values}}
    const properties = {}
    const logical = {bigint:'integer',text:'string','sales.state':'string',jsonb:'object'}
    for (const {name,details:d} of get('column','orders').sort((a,b)=>a.details.position-b.details.position)) {
      const nativeType = d.nativeType
      assert(Object.hasOwn(logical,nativeType))
      const p = properties[name] = {type:logical[nativeType],nativeType}
      if(!d.notNull)p.nullable=true
      if (nativeType==='sales.state') p.typeRef='OrderState'
      if (d.identity) p.identity=d.identity==='a'?'always':'byDefault'
      if (d.generated) p.generated={expression:d.expression,storage:'stored'}
      else if (d.expression) p.default={expression:d.expression}
    }
    assert.deepEqual(Object.keys(properties),['id','state','payload','currency'])
    properties.id.serialization=orderContract.serialization
    properties.payload.document=orderContract.document
    const pk = one('constraint','orders','orders_pkey')
    assert.equal(pk.definition,'PRIMARY KEY (id)')
    assert(one('constraint','orders','valid_payload').validated)
    const [{expression}] = await query(`SELECT pg_get_expr(conbin,conrelid) AS expression
      FROM pg_constraint WHERE conrelid='sales.orders'::regclass AND conname='valid_payload'`)
    const constraints = {
      primary:{kind:'primaryKey',fields:['id']},
      PayloadCheck:{name:'valid_payload',kind:'check',enforcement:'native',expression}
    }
    const indexes = {}
    const keys = await query(`SELECT c.relname AS name, a.amname AS method, o.opcname AS opclass,
      pg_get_indexdef(c.oid,1,true) AS term, i.indkey[0]=0 AS computed
      FROM pg_index i JOIN pg_class c ON c.oid=i.indexrelid JOIN pg_am a ON a.oid=c.relam
      JOIN pg_opclass o ON o.oid=i.indclass[0]
      WHERE i.indrelid='sales.orders'::regclass AND NOT i.indisprimary
      AND i.indnatts=1 AND i.indisvalid ORDER BY 1`)
    assert.deepEqual(keys.map(k=>k.name),['orders_buyer','orders_payload_gin'])
    for (const {name,method,opclass,term,computed} of keys) {
      const key = computed ? {expression:term} : {field:term,options:{opclass}}
      indexes[computed?'BuyerIndex':'PayloadIndex']={name,method,keys:[key]}
    }
    doc.tables={Orders:{name:'orders',id:orderContract.id,actions:orderContract.actions,
      properties,constraints,indexes,dependsOn:['#/types/OrderState']}}
    doc.views={Receipts:{name:'receipts',query:one('view','sales','receipts').query,dependsOn:['#/tables/Orders']}}
    const ajv = new Ajv({strict:true,allowUnionTypes:true})
    const validate = ajv.compile(require('../declarations.schema.json'))
    assert(validate(doc),JSON.stringify(validate.errors))
    const nodes = normalizePostgres(doc)
    assert.deepEqual(Object.values(nodes).flatMap(n=>n.unresolved),[])
    const validatePayload = ajv.compile(doc.components.schemas.OrderPayload)
    const payload={currency:'EUR',buyer:{id:'b1'}}
    const {createOrder,byBuyer}=doc.operations
    assert(validatePayload(payload))
    const inserted = await db.query(createOrder.command.statement,[JSON.stringify(payload)])
    assert(ajv.compile(createOrder.result.schema)(inserted.rows[0]))
    const result = await db.query(byBuyer.command.statement,[payload.buyer.id])
    assert.equal(result.rows.length,1)
    assert(ajv.compile(byBuyer.result.schema)(result.rows[0]))
    assert.equal(result.rows[0].id,inserted.rows[0].id)
    const bad={currency:'EUR',buyer:{}}
    assert(!validatePayload(bad))
    await assert.rejects(db.query(createOrder.command.statement,[JSON.stringify(bad)]),{code:'23514'})
    return {doc,rows,server}
  } finally { await db.close() }
}
async function main() {
  const {doc,rows,server} = await build()
  if (process.argv.includes('--verify')) {
    assert.throws(()=>load(plan.slice(0,-1)))
    assert.throws(()=>load([...plan].reverse()))
    assert.throws(()=>load(plan.map(x=>({...x,sha256:'bad'}))))
    const baseline = new PGlite()
    try {
      await baseline.exec(read('../postgres.sql'))
      // DROP COLUMN leaves a physical attnum gap. Compare visible order.
      function visible(list) {
        const copy=structuredClone(list)
        for (const owner of ['orders','receipts']) copy.filter(r=>r.kind==='column' && r.owner_name===owner)
          .sort((a,b)=>a.details.position-b.details.position).forEach((r,i)=>r.details.position=i+1)
        return copy
      }
      assert.deepEqual(visible(rows),visible(await inspect(baseline)))
      assert.deepEqual(doc,(await build()).doc)
    } finally { await baseline.close() }
  }
  fs.writeFileSync(path.join(__dirname,'rebuilt.dbapi.yaml'),YAML.stringify(doc))
  fs.writeFileSync(path.join(__dirname,'evidence.json'),JSON.stringify({server,plan,rows},null,2)+'\n')
  console.log(server,rows.length,'catalog rows. Build and checks passed.')
}
main().catch(e=>{console.error(e);process.exitCode=1})

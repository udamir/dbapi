// Execute only the reviewed, bundled declarations against disposable servers.
const path = require('node:path')
const assert = require('node:assert/strict')
const Ajv = require('ajv/dist/2020')
const {isolated} = require('../poc/flyway/sandbox.cjs')
const {generate,save} = require('../poc/flyway/generate.cjs')
const {discover} = require('../poc/flyway/discover.cjs')
const {validateFile,validateDocument} = require('../lib/validate.cjs')
const {resolve} = require('../tools/references.cjs')
const {expand,compact} = require('../tools/compact.mjs')

async function clickhouse() {
  const example = validateFile(path.join(__dirname,'../examples/clickhouse/schema.dbapi.yaml'))
  const {command,result} = example.operations.customerTotal
  const verify = new Ajv().compile(resolve(expand(example),result.schema))
  const [binding] = Object.keys(command.parameters)
  assert.equal(binding,'{customer_id:UInt64}')
  assert.equal(command.parameters[binding],'UInt64')
  const run = doc => isolated('clickhouse',async ({dir,flyway,query,execute}) => {
    const folder = path.join(dir,'sql')
    const {files} = generate(doc)
    assert.deepEqual(generate(expand(doc)).files,files)
    save(folder,files)
    assert.equal(flyway(folder,'migrate').migrationsExecuted,Object.keys(files).length)
    const snapshot = await discover('clickhouse',query,1)
    validateDocument(snapshot.doc)
    assert.deepEqual(compact(expand(snapshot.doc)),snapshot.doc)
    const rules = snapshot.doc.tables.events
    assert.deepEqual(rules.lifecycleOrder.map(k=>rules.lifecycle[k].action),['move','delete'])
    assert.equal(rules.lifecycle[rules.lifecycleOrder[0]].destination.name,'cold')
    // Write separate blocks to exercise the aggregate before or after background merges.
    const lookup = customer_id => query(command.statement,{customer_id})
    assert.deepEqual(await lookup('42'),[])
    await execute("INSERT INTO sales.events VALUES (42,now(),12.25,['first'],NULL),(7,now(),99.00,[],NULL)")
    await execute("INSERT INTO sales.events VALUES (42,now(),3.50,[],'second')")
    const rows = await lookup('42')
    assert.equal(rows.length,1)
    assert(verify(rows[0]),JSON.stringify(verify.errors))
    assert.deepEqual(rows,[{customer:'42',amount:'15.75'}])
    return snapshot
  })
  const original = await run(example)
  const regenerated = await run(original.doc)
  assert.deepEqual(regenerated.doc,original.doc)
  assert.deepEqual(regenerated.catalog,original.catalog)
  console.log('ClickHouse example passed on '+original.catalog.version+' including ordered TTL, customer totals and catalog replay')
}
clickhouse().catch(e=>{console.error(e);process.exitCode=1})

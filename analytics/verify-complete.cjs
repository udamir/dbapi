// Trusted local example only. Never run unreviewed SQL or function bodies.
const fs = require('node:fs')
const path = require('node:path')
const assert = require('node:assert/strict')
const { PGlite } = require('@electric-sql/pglite')
const Ajv = require('ajv/dist/2020')
const YAML = require('yaml')
const read = file => fs.readFileSync(path.join(__dirname, file), 'utf8')
const doc = YAML.parse(read('postgres.complete.dbapi.yaml'))
const small = YAML.parse(read('postgres.dbapi.yaml'))
const ajv = new Ajv({allowUnionTypes:true})
const valid = ajv.compile(require('./declarations.schema.json'))
assert(valid(doc), JSON.stringify(valid.errors))
assert.deepEqual(doc.components,small.components)
for (const [id,op] of Object.entries(small.operations)) assert.deepEqual(doc.operations[id],op)
const {normalizePostgres,resolve,expression,renames,generatedOperations}=require('./postgres-normalize.cjs')
const normalized=normalizePostgres(doc)
const at=p=>normalized['#/'+p]
for(const [pointer,n] of Object.entries(normalized)) {
  assert.deepEqual(n.unresolved,[],pointer)
  assert(n.roles.length,pointer)
  assert(!Object.hasOwn(n.source,'roles'))
  assert(!Object.hasOwn(n.source,'parent'))
  assert.notEqual(n.source.origin,'generated')
  if(n.kind==='constraint') for(const key of n.source.fields||[])
    assert(Object.hasOwn(normalized[n.owner].source.properties,key))
  if(n.source.namespace && !['pg_temp','pg_catalog'].includes(n.source.namespace))
    assert(Object.values(doc.schemas).some(x=>x.name===n.source.namespace))
}
assert.deepEqual(new Set(Object.values(normalized).flatMap(n=>n.roles)),new Set(Object.keys(require('./inventory.json').roles)))
assert.deepEqual(at('tables/Orders/indexes/BuyerIndex').roles,['access'])
assert.deepEqual(at('tables/Invoices/indexes/InvoiceTags').roles,['access'])
assert.deepEqual(at('tables/Orders/indexes/MemoSearch').roles,['access','search'])
assert.deepEqual(at('materializedViews/SalesSummary/indexes/SummaryKey').roles,['access','rule'])
assert(at('functions/PreventReopen').roles.includes('rule'))
assert.deepEqual(at('roles/Readers').roles,['policy'])
assert.equal(at('tables/Orders').namespace,'sales')
assert.equal(at('types/Token').namespace,'integrations')
assert(at('tables/Orders').generated.includes('identitySequence:id'))
assert(at('tables/Orders/constraints/primary').generated.includes('backingIndex'))
assert(at('tables/Events2026').generated.includes('partitionIndex:EventsIndex'))
assert.equal(resolve(doc,'#/types/OrderState/values/1'),'paid')
assert.equal(resolve(doc,'#/components/schemas/OrderPayload/properties/buyer/properties/id/type'),'string')
assert.equal(resolve({'a/b':{'~':1}},'#/a~1b/~0'),1)
assert.deepEqual(renames({a:{unique:true}},{b:{unique:true}}),[['a','b']])
assert.deepEqual(renames({a:{},b:{}},{c:{}}),[])
assert.deepEqual(renames({a:{id:'stable'}},{b:{id:'stable',name:'new'}}),[['a','b']])
const modified=structuredClone(doc)
modified.materializedViews.SalesSummary.indexes.SummaryKey.unique=false
delete modified.views.Receipts.dependsOn
modified.functions.MarkMissing={body:'SELECT * FROM sales.unknown_table'}
const changed=normalizePostgres(modified)
assert.deepEqual(changed['#/materializedViews/SalesSummary/indexes/SummaryKey'].roles,['access'])
assert(changed['#/views/Receipts'].dependencies.includes('#/tables/Orders'))
assert.deepEqual(changed['#/functions/MarkMissing'].unresolved,['sales.unknown_table'])
assert(at('tables/Orders/indexes/BuyerIndex').dependencies.includes('#/tables/Orders/properties/payload'))
const orders=doc.tables.Orders
const buyer=orders.paths.BuyerIdPath
assert.equal(orders.properties.payload.nullable??false,false)
let schema=doc.components.schemas.OrderPayload
for(const {key} of buyer.segments){
  assert(schema.required.includes(key))
  schema=schema.properties[key]
}
assert.equal(schema,resolve(doc,buyer.schemaPointer))
assert.equal(buyer.nullable??false,false)
assert.deepEqual(buyer.segments.map(s=>s.key),orders.indexes.BuyerIndex.keys[0].path)
assert(doc.views.Receipts.query.includes(expression(orders.indexes.BuyerIndex.keys[0])))
const missing=structuredClone(doc)
missing.tables.Orders.properties.payload.document.via=['Unknown']
assert.deepEqual(normalizePostgres(missing)['#/tables/Orders'].unresolved,['#/tables/Orders/constraints/Unknown'])
const invalid=structuredClone(doc)
invalid.tables.Orders.actions=['drop']
assert(!valid(invalid))
invalid.tables.Orders.actions=['read']
invalid.tables.Orders.indexes.BuyerIndex.parent='Orders'
assert(!valid(invalid))
const generated=generatedOperations(doc)
assert.deepEqual(Object.keys(generated),['Orders.read'])
delete modified.tables.Orders.actions
assert.deepEqual(generatedOperations(modified),{})
const coverage=read('postgres.complete.md')
const create=[...coverage.matchAll(/^\| CREATE ([A-Z ]+) \| (#\/\S+) \|$/gm)]
assert.equal(new Set(create.map(m=>m[1])).size,42)
for(const [,,path] of create)resolve(doc,path)
const inventory=require('./inventory.json').databases.find(d=>d.name==='PostgreSQL 17').entities
const covered=[...coverage.matchAll(/^\| ([a-z]+) \| ([a-z ]+) \| (#\/\S+) \|$/gm)]
assert.deepEqual(covered.map(m=>[m[1],m[2]]),Object.entries(inventory).flatMap(([k,v])=>v.map(x=>[k,x])))
for(const [,,,ref] of covered)resolve(doc,ref)
const checks = {}
for (const [id,op] of Object.entries(doc.operations)) {
  const input = structuredClone(op.inputs)
  for (const [k,v] of Object.entries(input.properties))
    if (v.$ref) input.properties[k]=resolve(doc,v.$ref)
  const positions = [...op.command.statement.matchAll(/\$(\d+)/g)].map(m=>Number(m[1]))
  assert.deepEqual([...new Set(positions)],op.command.parameters.map((_,i)=>i+1))
  checks[id]={input:ajv.compile(input),row:op.result.schema && ajv.compile(op.result.schema)}
}
console.log(Object.keys(normalized).length,'nodes,',create.length,'CREATE families,',covered.length,'inventory paths')
async function run() {
  const db = new PGlite()
  try {
    await db.exec(read('postgres.sql'))
    await db.exec(`
      CREATE TABLE sales.order_history(id bigint NOT NULL, changed_at timestamptz DEFAULT clock_timestamp(),
        previous sales.state, current_state sales.state);
      CREATE TEXT SEARCH DICTIONARY sales.terms (TEMPLATE = pg_catalog.simple, Accept = true);
      CREATE TEXT SEARCH CONFIGURATION sales.order_search (PARSER = pg_catalog.default);
      ALTER TEXT SEARCH CONFIGURATION sales.order_search ADD MAPPING FOR
        ${doc.extensions.postgresql.textSearchConfigurations.SearchConfig.options.mappings[0].tokens.join(',')} WITH sales.terms;
      CREATE INDEX memo_search ON sales.orders USING gin ((${orders.indexes.MemoSearch.keys[0].expression}));
    `)
    for (const key of ['StateOf','StateOfReceipt','OpenOrders','MarkPaid','RecordChange','PreventReopen','NotifyBatch','SameState','StateCode']) {
      const kind=doc.functions[key]?'function':'procedure'
      const {namespace}=at(kind+'s/'+key)
      const source=doc[kind+'s'][key]
      const {name,signature}=source
      const o={...source,...source.options}
      const returns = o.returnsTable ? 'TABLE ('+o.returnsTable.map(c=>c.name+' '+c.nativeType).join(',')+')' : o.returns
      await db.exec(`CREATE ${kind} ${namespace}.${name}(${signature.join(',')})
        ${returns ? 'RETURNS '+returns : ''} LANGUAGE ${o.language}
        ${o.volatility || ''} ${o.strict ? 'STRICT' : ''} AS $body$${o.body}$body$`)
    }
    await db.exec(`
      CREATE TRIGGER track_changes AFTER UPDATE OF state ON sales.orders
        FOR EACH ROW WHEN (${orders.triggers.TrackChanges.when}) EXECUTE FUNCTION sales.record_change();
      CREATE CONSTRAINT TRIGGER no_reopening AFTER UPDATE ON sales.orders
        DEFERRABLE INITIALLY IMMEDIATE FOR EACH ROW EXECUTE FUNCTION sales.prevent_reopen();
      CREATE TRIGGER signal_batch AFTER INSERT ON sales.orders REFERENCING NEW TABLE AS inserted
        FOR EACH STATEMENT EXECUTE FUNCTION sales.notify_batch();
      CREATE OPERATOR sales.=== (LEFTARG=sales.state, RIGHTARG=sales.state, FUNCTION=sales.same_state);
      CREATE CAST (sales.state AS integer) WITH FUNCTION sales.state_code(sales.state);
      CREATE MATERIALIZED VIEW sales.sales_summary AS ${doc.materializedViews.SalesSummary.query};
      CREATE UNIQUE INDEX sales_summary_key ON sales.sales_summary(currency);
    `)
    const called = new Set()
    async function call(id,inputs) {
      const {command,result}=doc.operations[id]
      const checksForOp=checks[id]
      assert(checksForOp.input(inputs))
      const params=command.parameters.map(p=>{
        const v=resolve({$inputs:inputs},'#/'+p.split('.').join('/'))
        return typeof v==='object' ? JSON.stringify(v) : v
      })
      const {rows}=await db.query(command.statement,params)
      if (result.cardinality==='one') assert.equal(rows.length,1)
      if (result.cardinality==='none') assert.equal(rows.length,0)
      for (const row of rows) assert(checksForOp.row(row))
      called.add(id)
      return rows
    }
    const [order]=await call('createOrder',{payload:{currency:'USD',buyer:{id:'b1'},memo:'Gift box'}})
    const input={id:order.id}
    const readOrder=generated['Orders.read'].command
    const saved=(await db.query(readOrder.statement,[order.id])).rows
    assert.equal(saved.length,1)
    assert.equal(saved[0].payload.buyer.id,'b1')
    assert.equal(saved[0].id,order.id)
    assert.deepEqual(await call('getState',input),[{state:'new'}])
    assert.deepEqual(await call('searchMemo',{query:'gift'}),[input])
    await call('pay',input)
    assert.deepEqual(await call('changes',input),[{previous:'new',current:'paid'}])
    assert.deepEqual(await call('byBuyer',{id:'b1'}),[{...order,currency:'USD',state:'paid'}])
    await assert.rejects(db.exec("UPDATE sales.orders SET state='new'"),{code:'23514'})
    assert.equal(called.size,Object.keys(doc.operations).length)
    console.log(called.size,'custom operations and 1 generated read passed, reopening rejected')
  } finally { await db.close() }
}
run().catch(e=>{console.error(e);process.exitCode=1})

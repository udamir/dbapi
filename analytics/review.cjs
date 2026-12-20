// Fixture runner for trusted local files. No live database connections.
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const YAML = require('yaml')
const {normalizePostgres}=require('./postgres-normalize.cjs')
const Ajv = require('ajv/dist/2020')
const { PGlite } = require('@electric-sql/pglite')
const read = file => fs.readFileSync(path.join(__dirname, file), 'utf8')
const load = file => YAML.parse(read(file))
const suite = load('orders.test.yaml')
const [test] = suite.tests
const [alias, workflowId] = test.workflow.split('.')
const flow = load(suite.sources[alias])
const workflow = flow.workflows.find(w=>w.workflowId===workflowId)
const [source] = flow['x-testurio-sources']
const baseline = load(source.url)
const candidate = structuredClone(baseline)
function resolve(root, keys) {
  return keys.reduce((obj,key)=>{
    assert(obj != null && Object.hasOwn(obj,key), 'Missing member '+key)
    return obj[key]
  },root)
}
for (const edit of require('./candidate.patch.json')) {
  assert.equal(edit.op,'add')
  const keys = edit.path.slice(1).split('/')
  const key = keys.pop()
  const owner = resolve(candidate,keys)
  if (key==='-') owner.push(edit.value)
  else {
    assert(!Object.hasOwn(owner,key))
    owner[key] = edit.value
  }
}
function evaluate(expr, context) {
  if (typeof expr!=='string' || !expr.startsWith('$')) return expr
  return resolve(context,expr.slice(1).split('.'))
}
const ajv = new Ajv({allowUnionTypes:true})
const structural = ajv.compile(require('./declarations.schema.json'))
const inputsValid = ajv.compile(workflow.inputs)
function validators(doc) {
  assert(structural(doc), JSON.stringify(structural.errors))
  const result = {}
  for (const [id,op] of Object.entries(doc.operations)) {
    const inputs = structuredClone(op.inputs)
    for (const [name,field] of Object.entries(inputs.properties)) {
      if (field.$ref) inputs.properties[name] = resolve(doc,field.$ref.slice(2).split('/'))
    }
    result[id] = {input:ajv.compile(inputs),row:ajv.compile(op.result.schema)}
  }
  return result
}
async function replay(db,doc,checks,fixture) {
  const context = {inputs:fixture.inputs,steps:{}}
  assert(inputsValid(context.inputs))
  await db.exec('BEGIN')
  try {
    for (const step of workflow.steps) {
      const call = step['x-testurio-operation']
      assert.equal(call.source,source.name)
      const op = doc.operations[call.operationId]
      const check = checks[call.operationId]
      const inputs = Object.fromEntries(Object.entries(call.input).map(([k,v])=>[k,evaluate(v,context)]))
      if (!check.input(inputs)) return {status:'failed',step:step.stepId,errors:check.input.errors}
      const args = op.command.parameters.map(expr=>evaluate(expr,{inputs}))
      const {rows} = await db.query(op.command.statement,args.map(arg=>
        typeof arg==='object' && arg!==null ? JSON.stringify(arg) : arg))
      assert(rows.every(row=>check.row(row)))
      assert(['one','many'].includes(op.result.cardinality))
      const one = op.result.cardinality==='one'
      if (one) assert.equal(rows.length,1)
      const response = {data:one ? rows[0] : rows}
      context.steps[step.stepId] = response
      for (const criterion of step['x-testurio-criteria'] || []) {
        assert.deepEqual(resolve(response,criterion.path.slice(1).split('/')),evaluate(criterion.equals,context))
      }
    }
    return {status:'passed'}
  } finally { await db.exec('ROLLBACK') }
}
async function run() {
  const before = validators(baseline), after = validators(candidate)
  const target = candidate.tables.Orders.properties.payload.document
  const required = doc=>resolve(doc,target.$ref.slice(2).split('/')).required
  const added = required(candidate).filter(k=>!required(baseline).includes(k))
  assert.deepEqual(added,['memo'])
  const graph = normalizePostgres(candidate)
  for (const [pointer,node] of Object.entries(graph)) assert.deepEqual(node.unresolved,[],pointer)
  const impacted = workflow.steps.filter(step=>{
    const id=step['x-testurio-operation'].operationId
    return graph['#/operations/'+id].dependencies.includes('#/tables/Orders/properties/payload')
  })
  assert.deepEqual(impacted.map(step=>step.stepId),['write'])
  const db = new PGlite()
  try {
    await db.exec(read('postgres.sql'))
    for (const fixture of test.cases) {
      assert.equal((await replay(db,baseline,before,fixture)).status,test.expect.status)
    }
    const rule = candidate.tables.Orders.constraints.MemoPresent
    assert(target.via.includes('MemoPresent'))
    await db.exec('ALTER TABLE sales.orders ADD CONSTRAINT memo_present CHECK ('+rule.expression+')')
    const results = []
    for (const fixture of test.cases) {
      const outcome = await replay(db,candidate,after,fixture)
      if (outcome.status==='failed') {
        assert.equal(outcome.errors[0].params.missingProperty,'memo')
        // Replay the old client directly to distinguish local validation from database enforcement.
        await assert.rejects(db.query(baseline.operations.createOrder.command.statement,
          [JSON.stringify(fixture.inputs.payload)]), {code:'23514',constraint:rule.name})
      }
      results.push({name:fixture.name,baseline:'passed',candidate:outcome})
    }
    assert.deepEqual(results.map(r=>r.candidate.status),['failed','passed','passed'])
    const breaking = results.some(r=>r.baseline==='passed' && r.candidate.status==='failed')
    console.log(JSON.stringify({decision:breaking ? 'breaking for existing writers' : 'no observed regression',addedRequired:added,
      affectedSteps:impacted.map(s=>s.stepId),results},null,2))
    if (breaking && process.argv.includes('--gate')) process.exitCode=1
  } finally { await db.close() }
}
run().catch(error=>{console.error(error);process.exitCode=2})

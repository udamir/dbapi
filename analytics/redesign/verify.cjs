const assert=require('node:assert/strict')
const fs=require('node:fs'),path=require('node:path')
const {DatabaseSync}=require('node:sqlite')
const {PGlite}=require('@electric-sql/pglite')
const Y=require('yaml'),Ajv=require('ajv/dist/2020')
const {resolve}=require('../../tools/references.cjs')
const {flag,compact}=require('../../tools/flags.cjs')
const rules=require('./rules.json')
const read=file=>fs.readFileSync(path.join(__dirname,file),'utf8')
assert.equal(new Set(rules.map(r=>r.id)).size,97)
for(const r of rules){
  assert.equal(r.route,r.target.includes('.options')?'Vendor':'Generic')
  assert.equal(typeof Y.parse(r.example),'object')
}
const ajv=new Ajv({strict:true,strictRequired:false})
async function verify(){
  const s=Y.parse(read('sqlite.dbapi.yaml')),db=new DatabaseSync(':memory:')
  try{
    db.exec(read('../../examples/sqlite/setup.sql'))
    const insert=db.prepare(s.operations.saveOrder.command.statement)
    insert.run('o1','bob','paid')
    insert.run('o2','bob','new')
    const {command:c,result}=s.operations.lookup
    const params=Object.entries(c.parameters).sort((a,b)=>a[1].position-b[1].position)
    const validate=ajv.compile({type:'object',additionalProperties:false,
      properties:Object.fromEntries(params.map(([k,p])=>[k,resolve(s,p.schema)])),
      required:params.filter(([,p])=>flag(p,'required')).map(([k])=>k),
      allOf:[resolve(s,c.validation.schema)]})
    assert.deepEqual(compact(s),s)
    assert.deepEqual(validate.schema.required,[])
    const row=ajv.compile(resolve(s,result.schema))
    function lookup(input){
      assert(validate(input),'Invalid selectors')
      const args=params.map(([k,p])=>{
        if(Object.hasOwn(input,k))return input[k]
        assert.equal(p.onOmit,'bindNull')
        return null
      })
      const rows=db.prepare(c.statement).all(...args)
      assert(rows.every(x=>row(x)))
      return rows.map(x=>x.order_id)
    }
    assert.deepEqual(lookup({buyer:'bob'}),['o1','o2'])
    assert.deepEqual(lookup({order_id:'o2'}),['o2'])
    for(const input of [{},{buyer:'bob',order_id:'o1'},{buyer:null},{buyer:'bob',unknown:1}])
      assert.throws(()=>lookup(input),/Invalid selectors/)
  }finally{db.close()}
  const pg=Y.parse(read('postgresql.dbapi.yaml')),server=new PGlite()
  assert.deepEqual(compact(pg),pg)
  try{
    await server.exec(read('../../examples/postgresql/setup.sql'))
    const t=pg.tables.Orders,v=t.properties.payload.document.validation.rules[0]
    assert.equal(resolve(pg,v.rule),t.constraints.PayloadCheck)
    assert.equal(resolve(pg,v.covers[0]).type,'string')
    assert.equal(v.coverage,'partial')
    const native=t.indexes.Payload.options.accessMethod
    const {rows}=await server.query(`SELECT a.amname AS method, o.opcname AS opclass FROM pg_index i
      JOIN pg_class c ON c.oid=i.indexrelid JOIN pg_am a ON a.oid=c.relam
      JOIN pg_opclass o ON o.oid=i.indclass[0] WHERE i.indexrelid='sales.orders_payload'::regclass`)
    assert.deepEqual(rows,[native])
    await server.query(pg.operations.saveOrder.command.statement,['o1','bob','new'])
    await assert.rejects(server.exec("UPDATE sales.orders SET payload='{}'"),{code:'23514'})
    await server.exec(`UPDATE sales.orders SET payload='{"channel":"web","extra":false}'`)
  }finally{await server.close()}
  console.log('97 design fragments parsed. SQLite selectors and PostgreSQL enforcement and index checks passed.')
}
verify().catch(e=>{console.error(e);process.exitCode=1})

const assert=require('node:assert/strict')
const {DatabaseSync}=require('node:sqlite')
const {PGlite}=require('@electric-sql/pglite')
async function probe(sqlite){
 const db=sqlite?new DatabaseSync(':memory:'):new PGlite()
 try{
  const query=async sql=>sqlite?db.prepare(sql).all().map(row=>({...row})):(await db.query(sql)).rows
  const identity=sqlite?'INTEGER PRIMARY KEY':'integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY'
  await db.exec("CREATE TABLE t(id "+identity+", label text NOT NULL, state text NOT NULL DEFAULT 'new', memo text DEFAULT 'initial')")
  const row=async()=> (await query('SELECT * FROM t WHERE id=1'))[0]
  await query("INSERT INTO t(label) VALUES ('first')")
  assert.deepEqual(await row(),{id:1,label:'first',state:'new',memo:'initial'})
  await assert.rejects(query("INSERT INTO t(label,state) VALUES ('x',NULL)"),/not.null/i)
  await assert.rejects(query("INSERT INTO t(memo) VALUES ('y')"),/not.null/i)
  await query("UPDATE t SET label='second' WHERE id=1")
  assert.equal((await row()).memo,'initial')
  await query("UPDATE t SET memo=NULL WHERE id=1")
  assert.equal((await row()).memo,null)
  await assert.rejects(query("UPDATE t SET state=NULL WHERE id=1"),/not.null/i)
  if(sqlite){
   await query("INSERT INTO t(id,label) VALUES (NULL,'x')")
   assert.equal((await query("SELECT id FROM t WHERE label='x'"))[0].id,2)
  }else{
   await assert.rejects(query("INSERT INTO t(id,label) VALUES (NULL,'x')"),{code:'428C9'})
   const [r]=await query(`SELECT '{}'::jsonb ? 'x' AS absent, '{"x":null}'::jsonb ? 'x' AS present, 'null'::jsonb IS NULL AS sql_null`)
   assert.deepEqual(r,{absent:false,present:true,sql_null:false})
  }
  console.log(await query(sqlite?'SELECT sqlite_version() AS sqlite':"SELECT current_setting('server_version') AS pg"),'passed')
 }finally{await db.close()}
}
probe(true).then(()=>probe(false)).catch(e=>{console.error(e);process.exitCode=1})

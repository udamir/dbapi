// Run from the dbapi directory with node compatibility/probes.cjs.
const assert = require('node:assert/strict')
const {execFileSync} = require('node:child_process')
const {PGlite} = require('@electric-sql/pglite')
const {readFileSync} = require('node:fs')
const {parse} = require('yaml')
const examples = readFileSync(__dirname + '/gap-examples.md', 'utf8')
function example(id, index = 0) {
  const section = examples.split('### ' + id + ' — ')[1].split('\n### ')[0]
  return parse(section.split('```yaml\n')[index+1].split('\n```')[0]).tables
}
function checkMappings(id, table, expected) {
  const props = example(id)[table].properties
  for (const entries of [Object.entries(props), Object.entries(props).reverse()]) {
    const owners = entries.filter(([,v])=>v.foreignKeys)
    assert.equal(owners.length,1)
    const [owner, {foreignKeys}] = owners[0]
    assert.equal(owner, expected[0][0])
    const [parent] = Object.keys(foreignKeys)
    assert.deepEqual(foreignKeys[parent].references, expected.map(([x,y])=>({[x]:'#/tables/'+parent+'/properties/'+y})))
  }
}
checkMappings('G01','child',[['x','a'],['x','b']])
const uniqueRules = example('G02').rules.properties.id.unique
assert.deepEqual(uniqueRules,[true,{deferrable:true}])
assert.deepEqual(example('G03').T.indexes.ix,{method:'clustered columnstore'})
for (const id of ['G02','G03']) assert.deepEqual(example(id),example(id,1))
checkMappings('G04','t',[['y','a'],['x','b']])
checkMappings('G20','u',[['x','b'],['y','a']])
checkMappings('G21','t',[['x','a'],['y','a']])
assert.deepEqual(example('G22').p.constraints.unique.a_a,['a','a'])
const pending = example('G09'), resolved = example('G09',1)
assert.equal(pending.parent,undefined)
assert.deepEqual(pending.child,resolved.child)
assert.deepEqual(pending.child.properties.x.foreignKeys.parent,{fields:['x','y'],references:'#/tables/parent'})
assert.deepEqual(resolved.parent.constraints.primaryKey,['a','b'])
console.log('Ordered references and implicit target examples verified')

async function postgres() {
  const db = new PGlite()
  try {
    await db.exec(`
      CREATE TABLE parent(a int, b int, PRIMARY KEY(a,b));
      CREATE TABLE child(x int, FOREIGN KEY(x,x) REFERENCES parent(a,b));
      CREATE TABLE reversed_source(x int,y int,FOREIGN KEY(y,x) REFERENCES parent(a,b));
      CREATE TABLE implicit_parent(b int,a int,PRIMARY KEY(a,b));
      CREATE TABLE implicit_child(x int,y int,FOREIGN KEY(x,y) REFERENCES implicit_parent);
      CREATE TABLE rules(id int, UNIQUE(id), UNIQUE(id) DEFERRABLE);
      CREATE TABLE tuples(a_b int, c int, a int, b_c int, UNIQUE(a_b,c), UNIQUE(a,b_c));
      CREATE SCHEMA auto_name;
      CREATE SCHEMA explicit_name;
      CREATE TABLE auto_name.t(a int,b int,UNIQUE(a,b));
      CREATE TABLE explicit_name.t(a int,b int,CONSTRAINT t_a_b_key UNIQUE(a,b));
      CREATE TABLE orders(id bigint PRIMARY KEY);
      PREPARE find_order(bigint) AS SELECT id FROM orders WHERE id = $1;
      CREATE TABLE docs(payload jsonb NOT NULL CHECK(jsonb_typeof(payload)='object'));
      INSERT INTO docs VALUES ('{}'), ('{"buyer":42}');
      CREATE TYPE mood AS ENUM ();
      CREATE TABLE defaults(a jsonb DEFAULT NULL, b jsonb DEFAULT 'null'::jsonb);
      INSERT INTO defaults DEFAULT VALUES;
    `)
    const rows = async sql => (await db.query(sql)).rows
    for (const schema of ['auto_name','explicit_name']) {
      assert.deepEqual(await rows("SELECT conname FROM pg_constraint WHERE conrelid='"+schema+".t'::regclass"),[{conname:'t_a_b_key'}])
    }
    assert.deepEqual(await rows("SELECT parameter_types[1]::text AS type FROM pg_prepared_statements WHERE name='find_order'"),[{type:'bigint'}])
    const first = 'SELECT id::text AS id FROM orders ORDER BY orders.id LIMIT 1'
    assert.deepEqual(await rows(first),[])
    await db.exec('INSERT INTO orders VALUES (7),(8)')
    assert.deepEqual(await rows(first),[{id:'7'}])
    assert.equal((await rows("SELECT payload FROM docs")).length,2)
    await assert.rejects(db.exec("INSERT INTO docs VALUES ('[]')"),{code:'23514'})
    assert.deepEqual(await rows("SELECT '1234567890123456789012.12345678'::numeric(30,8)::text AS amount"),[{amount:'1234567890123456789012.12345678'}])
    console.log('PostgreSQL examples G05 W06 W07 W09 W11 verified')
    const fk = await rows("SELECT conkey,confkey FROM pg_constraint WHERE conrelid='child'::regclass")
    assert.deepEqual(fk,[{conkey:[1,1],confkey:[1,2]}])
    assert.deepEqual(await rows("SELECT conkey,confkey FROM pg_constraint WHERE conrelid='reversed_source'::regclass"),[{conkey:[2,1],confkey:[1,2]}])
    assert.deepEqual(await rows("SELECT conkey,confkey FROM pg_constraint WHERE conrelid='implicit_child'::regclass"),[{conkey:[1,2],confkey:[2,1]}])
    const observed = await rows("SELECT condeferrable, condeferred FROM pg_constraint WHERE conrelid='rules'::regclass AND contype='u' ORDER BY 1")
    assert.deepEqual(observed,uniqueRules.map(rule=>({
      condeferrable: rule.deferrable === true, condeferred: rule.initially === 'deferred'
    })))
    assert.equal((await rows("SELECT conkey FROM pg_constraint WHERE conrelid='tuples'::regclass")).length,2)
    assert.deepEqual(await rows('SELECT a IS NULL AS missing, b IS NULL AS empty, jsonb_typeof(b) AS kind FROM defaults'),[{missing:true,empty:false,kind:'null'}])
    console.log('PostgreSQL', (await rows('SHOW server_version'))[0].server_version, 'G01 G02 G04 G09 G10 G16 G18 verified')
  } finally { await db.close() }
}

function sqlite() {
  execFileSync('python3',['-c',`
import sqlite3
uri = 'file:registration?mode=memory&cache=shared'
first, second = [sqlite3.connect(uri, uri=True) for _ in range(2)]
first.execute("CREATE TABLE shared_data(v text)")
first.create_function("normalize", 1, lambda v: v.strip().lower())
assert first.execute("SELECT normalize(' Ab ')").fetchone()==('ab',)
second.execute("SELECT * FROM shared_data")
try:
    second.execute("SELECT normalize(' Ab ')")
except sqlite3.OperationalError as error:
    assert 'no such function' in str(error)
else:
    raise AssertionError('unexpected registration on second connection')
print('SQLite example W12 verified')
db = sqlite3.connect(':memory:')
db.executescript("""
PRAGMA foreign_keys=ON;
CREATE TABLE p(a,b, PRIMARY KEY(a,b), UNIQUE(a,a));
CREATE TABLE s(x, FOREIGN KEY(x,x) REFERENCES p(a,b));
CREATE TABLE t(x,y, FOREIGN KEY(x,y) REFERENCES p(a,a));
CREATE TABLE u(x,y, FOREIGN KEY(x,y) REFERENCES p(b,a));
CREATE TABLE pending(x,y, FOREIGN KEY(x,y) REFERENCES missing);
INSERT INTO p VALUES(1,1);
INSERT INTO s VALUES(1);
INSERT INTO t VALUES(1,1);
""")
for child,expected in [('s',[('x','a'),('x','b')]),('t',[('x','a'),('y','a')]),('u',[('x','b'),('y','a')]),('pending',[('x',None),('y',None)])]:
    assert [row[3:5] for row in db.execute('pragma foreign_key_list('+child+')')] == expected
assert any([r[2] for r in db.execute('pragma index_info('+ix[1]+')')] == ['a','a'] for ix in db.execute('pragma index_list(p)'))
print('SQLite',sqlite3.sqlite_version,'G01 G09 G20 G21 G22 verified')
`],{stdio:'inherit'})
}

postgres().then(sqlite).catch(err=>{ console.error(err); process.exitCode=1 })

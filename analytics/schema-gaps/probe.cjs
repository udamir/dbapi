// Offline characterization of 0.4.0. These assertions describe observed limits.
const {DatabaseSync}=require('node:sqlite')
const {PGlite}=require('@electric-sql/pglite')
const assert=require('node:assert/strict')
const fs=require('node:fs'),path=require('node:path'),Y=require('yaml')
const {normalizeConstraints}=require('../../tools/constraints.cjs')
const {checkType}=require('../../tools/vendor-types.cjs')
const {compact}=require('../../tools/flags.cjs')
const {generate}=require('./legacy/generate.cjs')
const root=path.join(__dirname,'../..')
const read=file=>Y.parse(fs.readFileSync(path.join(root,file),'utf8'))
const out=[]
function test(id,finding,detail){out.push({id,finding,detail})}
function error(fn){try{fn()}catch(e){return e.message}throw new Error('Expected rejection')}
async function main(){
 const db=new DatabaseSync(':memory:')
 db.exec("CREATE TABLE t(k TEXT PRIMARY KEY);INSERT INTO t VALUES(NULL),(NULL)")
 const observed=db.prepare('SELECT count(*) n FROM t WHERE k IS NULL').get().n
 assert.equal(observed,2)
 const bad={dbapi:'0.4.0',tables:{t:{properties:{k:{type:'TEXT',nullable:true,constraints:{pk:{kind:'primaryKey'}}}}}}}
 test('S1','SQLite nullable primary key',{sqlite:db.prepare('SELECT sqlite_version() v').get().v,observed,rejection:error(()=>normalizeConstraints(bad))})
 db.exec('CREATE TABLE flexible(v); INSERT INTO flexible VALUES (1), (1.5), (NULL)')
 test('S2','SQLite column with no type',{declaredType:db.prepare('PRAGMA table_info(flexible)').get().type,types:db.prepare('SELECT typeof(v) t FROM flexible').all().map(r=>r.t),strictHelper:error(()=>checkType({nullable:true},null,true))})
 db.close()
 const pg=await PGlite.create()
 try{
 const rows=async q=>(await pg.query(q)).rows
 await pg.exec("CREATE DOMAIN code AS text NOT NULL; CREATE TABLE sample (a code,b code NOT NULL); CREATE VIEW joined AS SELECT s.a FROM (VALUES(1)) x(n) LEFT JOIN sample s ON false")
 const flags=await rows("SELECT attname,attnotnull,typnotnull FROM pg_attribute JOIN pg_type ON atttypid=pg_type.oid WHERE attrelid='sample'::regclass AND attnum>0 ORDER BY attnum")
 const readout=await rows('SELECT a IS NULL AS missing FROM joined')
 assert.deepEqual(flags.map(r=>r.attnotnull),[false,true]);assert(readout[0].missing)
 test('P1','PG domain and column nullability have different provenance',{engine:(await rows('SHOW server_version'))[0].server_version,flags,readout})
 await pg.exec("CREATE TABLE pairs(a int, b int, CONSTRAINT valid CHECK (a<b))")
 const dependencies=await rows("SELECT conkey FROM pg_constraint WHERE conrelid='pairs'::regclass")
 const local=normalizeConstraints({dbapi:'0.4.0',tables:{pairs:{properties:{a:{type:'int',constraints:{valid:{kind:'check',expression:'a<b'}}},b:{type:'int'}}}}})
 assert.equal(dependencies[0].conkey.length,2)
 test('O1','Option D accepts a misplaced multi-column check',{catalog:dependencies,expanded:local.tables.pairs.constraints.valid})
 const head=read('analytics/schema-gaps/legacy/postgresql/head.dbapi.yaml')
 const fresh=d=>generate(d).files['V1__schema.sql']
 const original=fresh(head)
 for(const [id,key,value] of [['G1','name','new_pk'],['G2','include',['#/tables/orders/properties/total']]]){
  const copy=structuredClone(head)
  copy.tables.orders.constraints.orders_pkey[key]=value
  assert.equal(fresh(copy),original)
  test(id,'PK '+key+' disappears in fresh Flyway SQL',{key,value,generated:original.split('\n').find(l=>l.includes('orders_pkey'))})
 }
 const altered=structuredClone(head)
 Object.assign(altered.tables.orders.constraints.orders_pkey,{name:'new_pk',include:['#/tables/orders/properties/total']})
 await pg.exec(fresh(altered))
 const pk=async()=>rows("SELECT conname,pg_get_constraintdef(oid) AS ddl FROM pg_constraint WHERE conrelid='sales.orders'::regclass AND contype='p'")
 const generated=await pk()
 await pg.exec('ALTER TABLE sales.orders DROP CONSTRAINT orders_pkey, ADD CONSTRAINT new_pk PRIMARY KEY(id) INCLUDE(total)')
 const intended=await pk()
 assert.equal(generated[0].conname,'orders_pkey');assert.match(intended[0].ddl,/INCLUDE/)
 test('G7','PG catalog after emitted SQL versus requested DDL',{generated,intended})
 const fkDoc=structuredClone(head)
 const {orders,customers}=fkDoc.tables
 for(const t of [orders,customers]){
  t.properties.tenant={type:'integer'}
  t.propertyOrder.unshift('#/tables/'+t.name+'/properties/tenant')
 }
 const customerPK=customers.constraints.customers_pkey
 customerPK.fields.unshift(customers.propertyOrder[0])
 customers.keys.customers_pkey.fields=[...customerPK.fields]
 orders.properties.customer_id.nullable=true
 const fk=orders.constraints.orders_customer_id_fkey
 fk.onDelete='SET NULL'
 fk.fields.unshift(orders.propertyOrder[0])
 fk.references.fields.unshift(customers.propertyOrder[0])
 fk.deleteFields=[fk.fields[1]]
 const fkDDL=fresh(fkDoc)
 const fkSQL=fkDDL.split('\n').find(l=>l.includes('FOREIGN KEY'))
 assert(!fkSQL.includes('SET NULL ('))
 await pg.exec('DROP SCHEMA sales CASCADE')
 await pg.exec(fkDDL)
 await pg.exec("INSERT INTO sales.customers(tenant,id) VALUES(2,7); INSERT INTO sales.orders(tenant,customer_id,total) VALUES(2,7,5)")
 const del='DELETE FROM sales.customers WHERE tenant=2 AND id=7'
 let sqlstate
 try{await pg.exec(del)}catch(e){sqlstate=e.code}
 assert.equal(sqlstate,'23502')
 await pg.exec('ALTER TABLE sales.orders DROP CONSTRAINT orders_customer_id_fkey; '+fkSQL.replace('SET NULL','SET NULL (customer_id)'))
 await pg.exec(del)
 const after=await rows('SELECT tenant,customer_id FROM sales.orders')
 assert.deepEqual(after,[{tenant:2,customer_id:null}])
 test('G8','Selective FK deletion loses its field list',{fkSQL,sqlstate,after})
 const changed=structuredClone(head)
 changed.tables.orders.constraints.orders_total_check.validation.state='pending'
 assert.equal(fresh(changed),original)
 test('G3','Unsupported pending check silently becomes an ordinary check',{sql:original.split('\n').find(l=>l.includes('orders_total_check'))})
 const ch=read('analytics/schema-gaps/legacy/clickhouse/head.dbapi.yaml')
 const lc=structuredClone(ch)
 lc.tables.orders.properties.note.type='LowCardinality(Nullable(String))'
 assert(lc.tables.orders.properties.note.nullable)
 const query="SELECT version(),toTypeName(CAST(NULL, 'LowCardinality(Nullable(String))')),isNull(CAST(NULL, 'LowCardinality(Nullable(String))'))"
 const detail={query,rejected:error(()=>fresh(lc))}
 if(process.env.CLICKHOUSE){
  const dir=fs.mkdtempSync(path.join(require('node:os').tmpdir(),'ch-schema-audit-'))
  try{
   detail.engine=require('node:child_process').execFileSync(process.env.CLICKHOUSE,['local','--query',query],{cwd:dir,encoding:'utf8',timeout:20000}).trim().split('\t')
   assert.deepEqual(detail.engine.slice(1),[lc.tables.orders.properties.note.type,'1'])
  }finally{fs.rmSync(dir,{recursive:true,force:true})}
 }
 test('C1','Nested ClickHouse nullability rejected',detail)
 const mismatch=structuredClone(ch)
 mismatch.tables.orders.native.language='unknown-dialect'
 assert.equal(fresh(ch),fresh(mismatch))
 test('G4','Unknown settings dialect emitted unchanged',{fragment:mismatch.tables.orders.native})
 const rename=structuredClone(head)
 rename.tables.orders.properties.note.name='comment'
 test('G5','Supported spec feature blocked safely by PoC',{reason:error(()=>fresh(rename))})
 const unknown={dbapi:'0.4.0',views:{v:{properties:{f:{type:'text'}}}}}
 const explicit=structuredClone(unknown);explicit.views.v.properties.f.nullable=false
 assert.deepEqual(compact(unknown),compact(explicit))
 test('S3','No third nullable state',{compact:compact(unknown).views.v.properties.f})
 const a={key:{tenant:1,ts:-1}},b={key:{ts:-1,tenant:1}}
 assert.deepEqual(a,b);assert.notDeepEqual(Object.keys(a.key),Object.keys(b.key))
 test('S4','Map equality hides BSON key order',{first:Object.keys(a.key),second:Object.keys(b.key)})
 const g=structuredClone(head)
 g.tables.orders.properties.note.default={literal:'old'}
 test('G6','Default supplied as literal rather than SQL',{reason:error(()=>fresh(g))})
 }finally{await pg.close()}
 if(process.argv.includes('--record')){assert(process.env.CLICKHOUSE);fs.writeFileSync(path.join(__dirname,'results.json'),JSON.stringify(out,null,2)+'\n')}
 console.log(out.map(x=>x.id+' '+x.finding).join('\n'))
}
main().catch(e=>{console.error(e.stack.slice(0,800));process.exitCode=1})

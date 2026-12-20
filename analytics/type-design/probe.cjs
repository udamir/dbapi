// Design experiment only. Existing documents and generators stay on 0.3.0.
const fs=require('node:fs'),path=require('node:path'),Y=require('yaml')
const assert=require('node:assert/strict')
const {generate}=require('./generate-03.cjs')
const {resolve}=require('../../tools/references.cjs')
process.chdir(path.join(__dirname,'../..'))
const counts={native:0,pointer:0,logical:0,explicit:0},providers=new Set()
const read=p=>fs.readFileSync(p,'utf8')
function codec(d){
 const db=d.database.type
 // Only the spellings exercised by this corpus. No universal fallback.
 const rules={
  postgresql:{bigint:'integer',text:'string','timestamp with time zone':'timestamp',numeric:'number','numeric(12,2)':'number'},
  clickhouse:{String:'string',UInt64:'integer',"DateTime('UTC')":'timestamp','Decimal(12, 2)':'number','Decimal(38, 2)':'number','Nullable(String)':'string','LowCardinality(String)':'string','Array(String)':'array'},
  mongodb:{string:'string'},dynamodb:{S:'string'},sqlite:{TEXT:'string'},supabase:{text:'string'},
  oracle:{'VARCHAR2(32 CHAR)':'string'},bigquery:{STRING:'string'},elasticsearch:{keyword:'string'},
  ...Object.fromEntries(['mysql','mariadb','sqlserver'].map(x=>[x,{'varchar(32)':'string'}]))
 }[db]||{}
 const infer=n=>Object.hasOwn(rules,n)?rules[n]:undefined
 function named(ref){
  if(db!=='postgresql'||!ref.startsWith('#/enums/'))return {}
  const e=resolve(d,ref)
  return {nativeType:(e.namespace||d.database.defaultNamespace)+'.'+e.name,type:'string',typeRef:ref}
 }
 function pack({type:logical,nativeType:native,typeRef:ref}){
  if(ref){
   const x=named(ref)
   if(x.typeRef&&x.nativeType===native&&x.type===logical){counts.pointer++;return ref}
  }else if(!native){counts.logical++;return {logical}}
  else if(infer(native)&&infer(native)===logical){counts.native++;return native}
  counts.explicit++
  return {native,logical,ref}
 }
 function unpack(t){
  if(typeof t==='string')return t.startsWith('#/')?named(t):{nativeType:t,type:infer(t)}
  return Object.fromEntries(Object.entries({nativeType:t.native,type:t.logical,typeRef:t.ref}).filter(([,v])=>v!==undefined))
 }
 return {pack,unpack}
}
function check(file){
 const d=Y.parse(read('analytics/type-design/fixtures-03/'+file)),{pack,unpack}=codec(d)
 providers.add(d.database.type)
 function map(doc,encode){
  function visit(p){
   if(p.items)visit(p.items)
   for(const c of Object.values(p.properties||{}))visit(c)
   if(!p.type&&!p.nativeType&&!p.typeRef)return
   const replacement=encode?{type:pack(p)}:unpack(p.type)
   delete p.type;delete p.nativeType;delete p.typeRef
   Object.assign(p,replacement)
  }
  for(const g of ['tables','views','materializedViews','collections','keyPatterns'])
   for(const e of Object.values(doc[g]||{}))for(const p of Object.values(e.properties||{}))visit(p)
  return doc
 }
 const compact=Y.parse(Y.stringify(map(structuredClone(d),true)))
 const restored=map(compact,false)
 assert.deepEqual(restored,d,file)
 return restored
}
const files=fs.readdirSync('analytics/type-design/fixtures-03/examples',{recursive:true}).filter(f=>f.endsWith('.dbapi.yaml'))
for(const f of files)check('examples/'+f)
for(const db of ['postgresql','clickhouse']){
 const dir='poc/flyway/results/'+db+'/'
 const head=check(dir+'head.dbapi.yaml'),base=check(dir+'v1.dbapi.yaml')
 for(const mode of ['fresh','upgrade']){
  const {files}=generate(head,mode==='fresh'?undefined:base)
  assert.deepEqual(Object.keys(files).sort(),fs.readdirSync(dir+mode).sort())
  for(const [name,sql] of Object.entries(files))assert.equal(sql,read(dir+mode+'/'+name))
 }
}
console.log({examples:files.length,providers:providers.size,snapshots:4,counts})

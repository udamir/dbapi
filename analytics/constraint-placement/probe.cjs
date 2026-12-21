// Exercise the authoring syntax, public paths and both SQL generation modes.
const fs=require('node:fs'),path=require('node:path'),Y=require('yaml'),assert=require('node:assert/strict')
const {escape,resolve,normalizeConstraints}=require('../../tools/references.cjs')
const {generate}=require('../../poc/flyway/generate.cjs')
process.chdir(path.join(__dirname,'../..'))
const read=f=>fs.readFileSync(f,'utf8')
const kinds=['primaryKey','unique','notNull','check']
const base=k=>'#/tables/'+escape(k)
const prop=(k,n)=>base(k)+'/properties/'+escape(n)
const pathOf=(owner,n)=>owner+'/constraints/'+escape(n)
const counts={}
// Manually inspected, exact fixture predicates. Do not infer arbitrary SQL dependencies.
const checks=new Map([
 ["state IN ('new','paid')",'state'],
 ["(jsonb_typeof(payload) = 'object' AND jsonb_typeof(payload->'channel') = 'string') IS TRUE",'payload'],
 ["jsonb_typeof(payload) = 'object'",'payload'],
 ['total >= 0','total'],
 ['(total >= (0)::numeric)','total'],
 ["(jsonb_typeof(payload) = 'object'::text)",'payload']
])
function local(k,t,c){
 if(!kinds.includes(c.kind)||c.include?.length||c.deleteFields?.length)return
 if(c.kind==='check'){
  const name=checks.get(c.expression)
  if(!name||!t.properties[name])return
  if(c.fields)assert.deepEqual(c.fields,[prop(k,name)])
  return name
 }
 if(c.fields?.length!==1)return
 return Object.keys(t.properties).find(n=>c.fields[0]===prop(k,n))
}
function run(file){
 const d=normalizeConstraints(Y.parse(read(file))),expected=structuredClone(d)
 const rows=counts[file.includes('/results/')?'flyway':'examples']??={total:0,direct:0,reviewed:0,owner:0,via:0}
 for(const e of Object.values(d.collections||{})){
  const n=Object.keys(e.constraints||{}).length
  rows.total+=n;rows.owner+=n
 }
 const moved=new Map()
 for(const [k,t] of Object.entries(d.tables||{})){
  for(const fk of require('../../tools/foreign-keys.mjs').foreignKeys(t,base(k))){
   rows.total++;rows.direct++
   for(const p of fk.targets)resolve(d,p)
  }
  for(const [n,c] of Object.entries(t.constraints||{})){
   rows.total++
   const f=local(k,t,c)
   if(!f){rows.owner++;continue}
   if(c.kind==='check'&&!c.fields){
    rows.reviewed++
    expected.tables[k].constraints[n].fields=[prop(k,f)]
   }else rows.direct++
   const owner=t.properties[f]
   ;(owner.constraints??={})[n]=c
   delete c.fields
   delete t.constraints[n]
   moved.set(pathOf(base(k),n),pathOf(prop(k,f),n))
  }
  if(t.constraints&&!Object.keys(t.constraints).length)delete t.constraints
 }
 const authored=Y.parse(Y.stringify(d))
 const normalized=normalizeConstraints(authored)
 for(const t of Object.values(normalized.tables||{})){
  for(const v of [...Object.values(t.keys||{}),...Object.values(t.properties||{}).map(p=>p.document)]){
   for(const p of v?.validation?.via||[]){
    if(moved.has(p))rows.via++
    resolve(normalized,p)
   }
  }
 }
 assert.deepEqual(normalized,expected,file)
 assert.deepEqual(normalizeConstraints(normalized),expected)
 if(file.includes('/results/')){
  const original=Y.parse(read(file))
  for(const [a,b] of [[original,authored],[authored,original]])assert.deepEqual(generate(a,b).files,{})
 }
 return authored
}
const files=fs.readdirSync('examples',{recursive:true}).filter(f=>f.endsWith('.dbapi.yaml'))
for(const f of files)run('examples/'+f)
let sql=0
for(const db of ['postgresql','clickhouse']){
 const dir='poc/flyway/results/'+db+'/'
 const head=run(dir+'head.dbapi.yaml'),v1=run(dir+'v1.dbapi.yaml')
 for(const mode of ['fresh','upgrade']){
  const {files}=generate(head,mode==='fresh'?undefined:v1,['#/tables/orders/properties/memo->#/tables/orders/properties/note'])
  assert.deepEqual(Object.keys(files).sort(),fs.readdirSync(dir+mode).sort())
  for(const [name,text] of Object.entries(files)){assert.equal(read(dir+mode+'/'+name),text);sql++}
 }
}
const t={properties:{a:{},b:{}}}
for(const c of [{kind:'unique',fields:['a','b'].map(n=>prop('T',n))},{kind:'check',expression:'a < b'},{kind:'check',expression:'false'},{kind:'exclusion'},{kind:'native'}])assert.equal(local('T',t,c),undefined)
console.log({examples:files.length,counts,sql})

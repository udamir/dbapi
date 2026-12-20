const assert=require('node:assert/strict')
const fs=require('node:fs'),yaml=require('yaml')
const {generate}=require('./generate.cjs')
const {resolve}=require('../../tools/references.cjs')
process.chdir(__dirname)
for(const db of ['postgresql','clickhouse']){
 const dir='results/'+db+'/'
 const read=file=>fs.readFileSync(dir+file,'utf8')
 const base=yaml.parse(read('v1.dbapi.yaml')),head=yaml.parse(read('head.dbapi.yaml'))
 const report=JSON.parse(read('report.json'))
 function check(v){
   if(typeof v==='string'&&v.startsWith('#/'))assert.notEqual(resolve(head,v),undefined)
   else if(v&&typeof v==='object')Object.values(v).forEach(check)
 }
 check(head)
 assert.deepEqual(report.paths.original.steps.flat().sort(),fs.readdirSync('inputs/'+db).filter(n=>n.endsWith('.sql')).sort())
 for(const mode of ['fresh','upgrade']){
   const {files,reviews}=generate(head,mode==='fresh'?undefined:base,['#/tables/orders/properties/memo->#/tables/orders/properties/note'])
   assert.deepEqual(Object.keys(files).sort(),fs.readdirSync(dir+mode).sort())
   for(const [name,sql] of Object.entries(files))assert.equal(read(mode+'/'+name),sql)
   const result=report.paths[mode]
   assert.deepEqual(result.reviews,reviews)
   assert.deepEqual(result.steps.at(-1),[])
   assert.deepEqual(result.rows,report.paths.original.rows)
   assert.equal(result.paid,30)
   if(db==='clickhouse')assert.equal(result.aggregate,mode==='fresh'?30:20)
 }
 assert.deepEqual(report.paths.upgrade.aggregate,report.paths.original.aggregate)
 const change=structuredClone(head),t=change.tables.orders
 t.properties.copy=structuredClone(t.properties.note)
 t.propertyOrder.push('#/tables/orders/properties/copy')
 assert.throws(()=>generate(change,base),/ambiguous rename/)
 delete t.properties.copy
 delete t.properties.note
 t.propertyOrder=t.propertyOrder.filter(p=>!p.endsWith('/note')&&!p.endsWith('/copy'))
 assert.throws(()=>generate(change,base),/Drop/)
 assert.throws(()=>generate({...head,unknown:{} }),/Unmodeled/)
 console.log(db,'verified snapshots, SQL, reports and rejected changes')
}

const fs = require('node:fs')
const {execFileSync} = require('node:child_process')
const YAML = require('yaml')
const {resolve} = require('../../tools/references.cjs')
const convert = require('../../lib/project-catalog.cjs')
const {createHash} = require('node:crypto')
async function run(db) {
  const base='generated/'+db
  const sql=fs.readFileSync(base+'.sql','utf8')
  const changesets=[...sql.matchAll(/^-- Changeset (.+)$/gm)].map(m=>m[1])
  if(!changesets.length) throw Error('Empty changeset plan')
  const cat=db==='postgresql'?await require('./postgres.cjs')(sql):
    JSON.parse(execFileSync(process.env.PYTHON||'python3',['clickhouse.py'],{input:sql,encoding:'utf8'}))
  const {doc,issues,coverage}=current(db,cat)
  if (!doc.tables) throw Error('No tables in sales')
  const text=YAML.stringify(doc,{lineWidth:110})
  const roundtrip=YAML.parse(text)
  let pointers=0
  function visit(v) {
    if(typeof v==='string' && v.startsWith('#/')) {resolve(roundtrip,v);pointers++}
    else if(v && typeof v==='object') Object.values(v).forEach(visit)
  }
  visit(roundtrip)
  for(const i of issues) resolve(roundtrip,i.path)
  const report={provider:db,version:cat.version,coverage,changesets,
    sqlSha256:createHash('sha256').update(sql).digest('hex'),pointers,issues}
  fs.writeFileSync(base+'.dbapi.yaml',text)
  fs.writeFileSync(base+'.report.json',JSON.stringify(report,null,2)+'\n')
  console.log(db,cat.version,changesets.length,'changesets,',pointers,'references,',issues.length,'review items')
}
if(require.main===module) {
  process.chdir(__dirname)
  ;(async()=>{for(const db of ['postgresql','clickhouse']) await run(db)})()
    .catch(e=>{console.error(e.message);process.exitCode=1})
}
function current(db,catalog){
 const {doc,issues}=convert(db,catalog)
 return {coverage:{status:'partial',scope:doc.database.defaultNamespace,visibility:'catalogReader'},doc:require('../../tools/catalog01.cjs').publish(doc),issues:issues.filter(i=>i.code!=='ELEMENT')}
}
module.exports={convert:current,projectCatalog:convert}

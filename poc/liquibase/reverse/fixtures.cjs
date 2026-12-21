const fs=require('node:fs'), Y=require('yaml'), assert=require('node:assert/strict')
const {execFileSync}=require('node:child_process')
const {convert}=require('../convert.cjs')
const {plan}=require('./generate.cjs')
const providers=['postgresql','clickhouse']
const read=file=>fs.readFileSync(file,'utf8')
const write=(file,value)=>fs.writeFileSync(file,typeof value==='string'?value:JSON.stringify(value,null,2)+'\n')
const dump=x=>Y.stringify(x,{lineWidth:0})
const catalog=(db,sql)=>db==='postgresql'?require('../postgres.cjs')(sql):
  JSON.parse(execFileSync(process.env.PYTHON||'python3',['../clickhouse.py'],{input:sql,encoding:'utf8'}))
function inputs(db){
  const target=read('../generated/'+db+'.sql')
  const marker=db==='postgresql'?'-- Changeset pg.sql::pg-review::':'-- Changeset ch.sql::ch-evolve::'
  assert(target.includes(marker))
  return {base:target.slice(0,target.indexOf(marker)),target}
}
async function build(){
  const databaseChangeLog=[]
  for(const db of providers){
    const {base}=inputs(db)
    const v1=convert(db,await catalog(db,base)).doc
    const v2=Y.parse(read('../generated/'+db+'.dbapi.yaml'))
    v1.info.version='0.9.0'
    // These isolated inputs enumerate every sales.orders column under one principal.
    const verified=['#/tables/orders/properties']
    write('versions/'+db+'.v1.yaml',dump(v1))
    write('versions/'+db+'.v2.yaml',dump(v2))
    const approved=db==='clickhouse'?['#/tables/orders/properties/obsolete']:[]
    const {changelog,...report}=plan(v1,v2,[...approved,'#/tables/orders/properties/memo->#/tables/orders/properties/note'],verified)
    assert.deepEqual(report.blockers,[])
    const edited=structuredClone(v2)
    if(db==='clickhouse')edited.materializedViews.totals.query+=' HAVING sum(total) > 10'
    else edited.tables.orders.indexes.buyer_idx.where='total > 10'
    const revised=plan(v1,edited,[...approved,'#/tables/orders/properties/memo->#/tables/orders/properties/note'],verified)
    assert.deepEqual(revised.blockers,[])
    const sql=revised.changes.find(x=>x.kind===(db==='clickhouse'?'materializedView':'index')).sql
    assert.match(sql,db==='clickhouse'?/ HAVING sum\(total\) > 10$/:/ WHERE total > 10$/)
    write('generated/'+db+'.plan.json',report)
    write('migrations/'+db+'.yaml',dump(changelog))
    databaseChangeLog.push({include:{file:db+'.yaml',relativeToChangelogFile:true}})
  }
  write('migrations/root.yaml',dump({databaseChangeLog}))
}
module.exports={providers,read,write,catalog,inputs}
if(require.main===module)build().catch(e=>{console.error(e.message);process.exitCode=1})

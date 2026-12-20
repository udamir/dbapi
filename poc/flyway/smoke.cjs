const fs=require('node:fs'),path=require('node:path')
const {isolated}=require('./sandbox.cjs')
const {discover}=require('./discover.cjs')
const yaml=require('yaml'),assert=require('node:assert/strict')
const read=p=>fs.readFileSync(p,'utf8')
const write=(p,s)=>fs.writeFileSync(p,s)
const dump=d=>yaml.stringify(d,{lineWidth:115,aliasDuplicateObjects:false})
process.chdir(__dirname)
const {generate,save}=require('./generate.cjs')
async function run(db){
 const pg=db==='postgresql', version=pg?2:3
 const source='inputs/'+db, out='results/'+db
 const report={db,paths:{}}, artifacts={}
 let head,base
 for(const mode of ['original','fresh','upgrade']){
  const generated=mode==='original'?null:generate(yaml.parse(artifacts['head.dbapi.yaml']),mode==='upgrade'?yaml.parse(artifacts['v1.dbapi.yaml']):undefined,['#/tables/orders/properties/memo->#/tables/orders/properties/note'])
  await isolated(db,async({flyway,query,execute,dir})=>{
   const folder=path.join(dir,'sql'), steps=[]
   const migrate=(location,count)=>{
    const r=flyway(location,'migrate')
    assert.equal(r.migrationsExecuted,count)
    steps.push(r.migrations.map(x=>path.basename(x.filepath)))
   }
   const insert=async(n,field)=>{
    if(pg&&n===1)await execute('INSERT INTO sales.customers(id) VALUES(7)')
    const tail=n*10+",'"+(n===1?'before':'after')+"')"
    await execute(pg?"INSERT INTO sales.orders(customer_id,status,total,"+field+") VALUES(7,'paid',"+tail:
     "INSERT INTO sales.orders(id,created,customer_id,state,total,"+field+") VALUES("+n+",now(),7,'paid',"+tail)
   }
   if(mode!=='fresh'){
    save(folder,{'V1__orders.sql':read(source+'/V1__orders.sql')})
    migrate(folder,1)
    const v1=await discover(db,query,1)
    if(!base){base=v1;artifacts['v1.dbapi.yaml']=dump(v1.doc)}
    else assert.deepEqual(v1.catalog,base.catalog)
    await insert(1,'memo')
   }
   if(generated){
    save(folder,generated.files)
    for(const [name,sql] of Object.entries(generated.files))artifacts[mode+'/'+name]=sql
    migrate(folder,Object.keys(generated.files).length)
   }else migrate(source,pg?2:3)
   const result=await discover(db,query,version)
   if(!head){
    head=result
    report.server=head.catalog.version
    report.warnings=head.warnings
    artifacts['head.dbapi.yaml']=dump(head.doc)
   }else{
    assert.deepEqual(result.doc,head.doc)
    assert.deepEqual(result.catalog,head.catalog)
    migrate(folder,0)
   }
   if(mode==='fresh')await insert(1,'note')
   await insert(2,'note')
   const rows=await query(pg?'SELECT note,total::int AS total,tax::int AS tax,currency FROM sales.orders ORDER BY total':
    'SELECT note,toInt32(total) AS total,toInt32(tax) AS tax,payload FROM sales.orders ORDER BY total')
   assert.deepEqual(rows,['before','after'].map((note,i)=>({note,total:10*(i+1),tax:2*(i+1),...(pg?{currency:'EUR'}:{payload:'{}'})})))
   const paid=(await query(pg?'SELECT sum(total)::int AS n FROM sales.paid':'SELECT toInt32(sum(total)) AS n FROM sales.paid'))[0].n
   assert.equal(paid,30)
   const aggregate=pg?undefined:(await query('SELECT toInt32(sum(amount)) AS n FROM sales.totals'))[0].n
   if(!pg)assert.equal(aggregate,mode==='fresh'?30:20)
   report.paths[mode]={steps,rows,paid,aggregate,reviews:generated?.reviews,comparison:generated?'DBAPI and captured catalog equal to original':'reference'}
   console.log(db,mode,'passed',steps)
  })
 }
 artifacts['report.json']=JSON.stringify(report,null,2)+'\n'
 for(const [file,data] of Object.entries(artifacts)){
  fs.mkdirSync(path.dirname(out+'/'+file),{recursive:true})
  write(out+'/'+file,data)
 }
}
;(async()=>{for(const db of ['postgresql','clickhouse'])try{await run(db)}catch(e){console.error(e.stack.slice(0,2000));process.exitCode=1}})()

// Run trusted Flyway SQL in a temporary local database, then export its sales namespace.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict')
const yaml=require('yaml')
const {isolated}=require('./sandbox.cjs')
const {discover}=require('./discover.cjs')
async function main(){
 const [engine,source,target]=process.argv.slice(2)
 assert(['postgresql','clickhouse'].includes(engine)&&source&&target,
   'Usage: node extract.cjs postgresql|clickhouse sql-directory output.yaml')
 assert(fs.statSync(source).isDirectory()&&!fs.existsSync(target),'Provide a source directory and a new output file')
 await isolated(engine,async({flyway,query})=>{
   const run=flyway(path.resolve(source),'migrate')
   assert(run.migrationsExecuted>0 && run.targetSchemaVersion!=null,'Expected a versioned migration')
   const {doc,warnings}=await discover(engine,query,run.targetSchemaVersion)
   assert(Object.keys(doc.tables||{}).length,'No sales tables found')
   fs.writeFileSync(target,yaml.stringify(doc,{lineWidth:115,aliasDuplicateObjects:false}),{flag:'wx'})
   console.log(JSON.stringify({version:run.targetSchemaVersion,warnings},null,2))
 })
}
main().catch(e=>{console.error(e.message);process.exitCode=1})

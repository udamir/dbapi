const fs=require('node:fs'),path=require('node:path'),Y=require('yaml')
const assert=require('node:assert/strict')
// Publish the two self-contained schema examples exactly as shown in SPEC.md.
const spec=fs.readFileSync(path.join(__dirname,'../SPEC.md'),'utf8')
const examples=spec.split('## Complete examples\n')[1].split('## Conformance\n')[0]
const blocks=[...examples.matchAll(/```yaml\n([\s\S]*?)```/g)]
assert.equal(blocks.length,2)
for(const [,yaml] of blocks){
 const {database,dbapi}=Y.parse(yaml)
 assert.equal(dbapi,'0.1.0')
 assert(['postgresql','clickhouse'].includes(database.type))
 fs.writeFileSync(path.join(__dirname,'../examples',database.type,'schema.dbapi.yaml'),yaml)
}

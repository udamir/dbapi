const assert=require('node:assert/strict')
const fs=require('node:fs'),path=require('node:path'),Y=require('yaml')
const {resolve}=require('../../tools/references.cjs')
const {checkType}=require('../../tools/vendor-types.cjs')
process.chdir(path.join(__dirname,'../..'))
const baseline='analytics/type-design/fixtures-03/'
const counts={documents:0,literals:0,pointers:0,undeclared:0}
for(const file of fs.readdirSync(baseline,{recursive:true}).filter(f=>f.endsWith('.dbapi.yaml'))){
 const read=f=>Y.parse(fs.readFileSync(f,'utf8'))
 const old=read(baseline+file),doc=read(file)
 assert.equal(doc.dbapi,'0.1.0')
 assert.equal(old.dbapi,'0.3.0')
 counts.documents++
 assert.deepEqual(doc.components,old.components)
 assert.deepEqual(doc.operations,old.operations)
 for(const g of ['tables','views','materializedViews','collections','keyPatterns']){
  for(const [name,e] of Object.entries(old[g]||{})){
   for(const [key,p] of Object.entries(e.properties||{})){
    const field=doc[g][name].properties[key]
    const pointer=checkType(field,t=>resolve(doc,t),g==='tables')
    assert.deepEqual(field.serialization,p.serialization)
    assert.deepEqual(field.document,p.document)
    if(p.typeRef){
     assert.equal(pointer,p.typeRef)
     const decl=resolve(doc,pointer)
     assert.equal((decl.namespace??doc.database.defaultNamespace)+'.'+decl.name,p.nativeType)
     counts.pointers++
    }else if(p.nativeType){
     assert.equal(field.type,p.nativeType,file+' '+name+'.'+key)
     counts.literals++
    }else{
     assert.equal(doc.database.type,'dynamodb')
     assert.equal(field.type,undefined)
     counts.undeclared++
    }
   }
  }
 }
}
console.log(counts)

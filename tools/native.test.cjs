const assert=require('node:assert/strict')
const fs=require('node:fs'),path=require('node:path'),os=require('node:os')
const {inspect}=require('./native.cjs')
const {load,resolve}=require('./references.cjs')
const {compact}=require('./flags.cjs')
const json=value=>({language:'json',value})
const doc={dbapi:'0.1.0',tables:{T:{properties:{extensions:{type:'text',extension:json(false)}}}},extensions:{
 securityLabels:{'A/B':{...json(null),target:'#/tables/T/properties/extensions'}},
 synonyms:{A:{...json(''),dependsOn:['#/tables/T']}},
 'module.kinds':{A:json({include:'x',nullable:false,options:{},ref:'#/unresolved'})}
}}
inspect(doc,{lookup:p=>resolve(doc,p)})
assert.deepEqual(compact(doc),doc)
const linked=structuredClone(doc)
linked.tables.T.properties.extensions.foreignKeys={'fk/link':{references:'#/tables/T/properties/extensions'}}
linked.extensions.synonyms.A.target='#/tables/T/properties/extensions/foreignKeys/fk~1link'
inspect(linked,{lookup:p=>resolve(linked,p)})
assert.equal(resolve(doc,'#/extensions/securityLabels/A~1B/value'),null)
const sql={language:'sql',value:'CODEC(Delta, ZSTD)\nTTL created_at + INTERVAL 30 DAY'}
const check=x=>inspect({dbapi:'0.1.0',tables:{T:x}})
check({extension:sql})
for(const value of ['CREATE MATERIALIZED VIEW x AS SELECT 1','/* source */ CREATE INDEX i ON t(x)','-- comment\nALTER TABLE t ADD COLUMN x int']){
 assert.throws(()=>check({indexes:{I:{extension:{language:'sql',value}}}}),/vendor clauses/)
}
inspect({dbapi:'0.1.0',extensions:{synonyms:{S:{language:'sql',value:'CREATE SYNONYM s FOR t'}}}})
check({extension:{language:'bson+base64',value:'AA=='}})
for(const native of [{},{language:'sql'},null,{...sql,mode:'fragment'},{...sql,text:'x'},{language:'bson+base64',value:'!'},[sql],{Definition:sql}])
 assert.throws(()=>check({extension:native}))
assert.throws(()=>check({native:sql}))
assert.throws(()=>check({properties:{A:{extensions:{rules:{A:sql}}}}}))
assert.throws(()=>inspect({...doc,extension:sql}))
assert.throws(()=>inspect({...doc,extensions:{securityLabels:{A:sql}}}))
assert.throws(()=>inspect({...doc,extensions:{securityLabels:{A:{...sql,target:'T'}}}}))
for(const entry of [{...sql,kind:'foo'}, {native:sql}, {...sql,dependsOn:['T']}, {...sql,id:'t'}])
 assert.throws(()=>inspect({...doc,tables:{T:{id:'t'}},extensions:{custom:{A:entry}}}))
assert.throws(()=>check({extensions:{A:sql}}))
assert.throws(()=>inspect({dbapi:'0.1.0',objects:{}}))
const dir=fs.mkdtempSync(path.join(os.tmpdir(),'dbapi05-'))
try{
 const write=(file,v)=>fs.writeFileSync(path.join(dir,file),JSON.stringify(v))
 fs.mkdirSync(path.join(dir,'parts'))
 write('parts/basic.json',json({include:'not-a-file'}))
 write('parts/outer.json',{include:'basic.json'})
 write('main.json',{dbapi:'0.1.0',extensions:{custom:{A:{include:'parts/outer.json'}}}})
 const file=path.join(dir,'main.json')
 const {lookup}=load(file)
 assert.equal(lookup('#/extensions/custom/A/value/include'),'not-a-file')
 write('external.json',doc)
 assert.equal(lookup('./external.json#/extensions/module.kinds/A/value/ref'),'#/unresolved')
 write('label.json',{dbapi:'0.1.0',extensions:{securityLabels:{Label:{...sql,target:'./external.json#/tables/T'}}}})
 load(path.join(dir,'label.json'))
 write('bad.json',{dbapi:'0.1.0',extensions:{securityLabels:{Label:{...sql,target:'#/tables/Missing'}}}})
 assert.throws(()=>load(path.join(dir,'bad.json')))
 write('parts/basic.json',{include:'outer.json'})
 assert.throws(()=>load(file),/Circular/)
}finally{fs.rmSync(dir,{recursive:true})}
console.log('Inline expressions, root extensions, nested includes and external pointers passed')

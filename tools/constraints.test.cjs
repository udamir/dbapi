const assert=require('node:assert/strict')
const fs=require('node:fs'),path=require('node:path'),os=require('node:os')
const {load,normalizeConstraints:expand,resolve}=require('./references.cjs')
const fixture={
 dbapi:'0.1.0',tables:{'A/B':{properties:{
  'a ~':{type:'text',constraints:{
   Named:{id:'unique-a',kind:'unique',name:'uq_a',deferrable:true,initially:'deferred',backingIndex:{name:'uq_idx'}},
   NN:{kind:'notNull'},Check:{kind:'check',expression:'length(a)>0'}},
   default:{literal:'#/tables/A~1B/constraints/Named'}},
  b:{type:'text'}
 },constraints:{Together:{kind:'unique',fields:['#/tables/A~1B/properties/a%20~0','#/tables/A~1B/properties/b']}},
 keys:{Key:{validation:{via:['#/tables/A~1B/constraints/Named']}}}}},
 components:{schemas:{Blob:{properties:{constraints:{type:'string'}}}}}
}
const old=structuredClone(fixture),doc=expand(fixture),t=doc.tables['A/B']
assert.deepEqual(old,fixture)
assert.deepEqual(t.constraints.Together,old.tables['A/B'].constraints.Together)
assert.deepEqual(t.constraints.Named,{...old.tables['A/B'].properties['a ~'].constraints.Named,fields:['#/tables/A~1B/properties/a%20~0']})
assert.equal(resolve(doc,t.constraints.Named.fields[0]),t.properties['a ~'])
assert.equal(resolve(doc,t.keys.Key.validation.via[0]),t.constraints.Named)
assert.deepEqual(doc.components,fixture.components)
assert.equal(t.properties['a ~'].default.literal,t.keys.Key.validation.via[0])
assert(!t.properties['a ~'].constraints)
assert.deepEqual(expand(doc),doc)
function reject(change,pattern){
 const input=structuredClone(fixture),owner=input.tables['A/B'],f=owner.properties['a ~']
 change(owner,f,f.constraints.Named)
 assert.throws(()=>expand(input),pattern)
}
reject(t=>t.constraints.Named={kind:'check'},/Duplicate/)
reject(t=>t.properties.b.constraints={Named:{kind:'unique'}},/Duplicate/)
reject(t=>t.constraints.Together.id='unique-a',/duplicate stable ID/)
reject((t,f)=>f.nullable=true,/Nullable/)
reject((t,f)=>f.constraints.Check.expression='',/expression/)
reject((t,f)=>f.constraints.NN={kind:'foreignKey',references:{table:'#/tables/T',fields:['#/a','#/b']}},/Unsupported/)
reject((t,f,c)=>c.fields=[],/owner constraints/)
reject((t,f,c)=>c.kind='exclusion',/Unsupported/)
reject((t,f,c)=>c.deferrable=false,/deferrable/)
const dir=fs.mkdtempSync(path.join(os.tmpdir(),'dbapi-constraints-'))
try{
 const write=(file,data)=>fs.writeFileSync(path.join(dir,file),JSON.stringify(data))
 write('table.json',fixture.tables['A/B'])
 write('entry.json',{dbapi:'0.1.0',tables:{'A/B':{include:'table.json'}}})
 write('client.json',{dbapi:'0.1.0'})
 const entry=load(path.join(dir,'entry.json'))
 assert.deepEqual(entry.lookup('#/tables/A~1B/properties/a%20~0/constraints/Named'),fixture.tables['A/B'].properties['a ~'].constraints.Named)
 const client=load(path.join(dir,'client.json'))
 assert.deepEqual(client.lookup('./entry.json#/tables/A~1B/properties/a%20~0/constraints/Named'),fixture.tables['A/B'].properties['a ~'].constraints.Named)
}finally{fs.rmSync(dir,{recursive:true,force:true})}
console.log('Mixed constraints, collisions, canonical pointers, includes and external references passed')

// Controlled loss experiment. No database or application is contacted.
const {load,resolve}=require('../../../../tools/references.cjs')
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict')
const examples=path.join(__dirname,'../../../../examples')
function split(d){
 const physical=structuredClone(d),contract={}
 for(const k of ['dbapi','info','operations','components']){
  contract[k]=physical[k];delete physical[k]
 }
 for(const g of ['tables','collections','keyPatterns'])for(const [name,e] of Object.entries(physical[g]||{})){
  const c=(contract[g]??={})[name]={}
  for(const k of ['id','actions'])if(k in e){c[k]=e[k];delete e[k]}
  for(const [key,p] of Object.entries(e.properties||{}))for(const k of ['serialization','document'])if(k in p){
   const f=((c.properties??={})[key]??={})
   f[k]=p[k];delete p[k]
  }
 }
 return {physical,contract}
}
function compose(approved,current){
 const {physical,contract}=split(approved)
 // Conservative test rule for these fixtures. No matching by physical name alone.
 assert.deepEqual(current,physical,'changed inventory')
 const out=structuredClone(current)
 for(const [g,v] of Object.entries(contract)){
  if(!['tables','collections','keyPatterns'].includes(g)){out[g]=v;continue}
  for(const [key,{properties,...rest}] of Object.entries(v)){
   const entity=out[g][key]
   Object.assign(entity,rest)
   for(const [name,p] of Object.entries(properties||{}))Object.assign(entity.properties[name],p)
  }
 }
 let count=0
 function verify(obj){
  if(typeof obj==='string'&&obj.startsWith('#/')){resolve(out,obj.replace('#/runtime/operations/','#/operations/').replace(/^(#\/operations\/[^/]+)\/parameters\//,'$1/command/parameters/'));count++;return}
  if(!obj||typeof obj!=='object')return
  for(const [k,v] of Object.entries(obj))if(!['$ext','default','$definition'].includes(k))verify(v)
 }
 verify(out.operations)
 return {out,count}
}
const results=[]
for(const name of fs.readdirSync(examples).sort()){
 const file=path.join(examples,name,'orders.dbapi.yaml')
 if(!fs.existsSync(file))continue
 const {document}=load(file)
 const {physical}=split(document)
 const {out,count}=compose(document,physical)
 assert.deepEqual(out,document)
 const changed=structuredClone(physical)
 const owner=Object.values(changed.tables||changed.collections||changed.keyPatterns)[0]
 delete owner.properties[Object.keys(owner.properties)[0]]
 assert.throws(()=>compose(document,changed),/changed inventory/)
 const altered=structuredClone(document)
 delete altered.operations.saveOrder
 assert.deepEqual(split(altered).physical,physical)
 assert.notDeepEqual(compose(altered,physical).out,out)
 results.push({name,operations:Object.keys(out.operations).length,operationPointers:count,exact:true,driftBlocked:true,distinctContractsSameProjection:true})
}
assert.equal(results.length,13)
fs.writeFileSync(path.join(__dirname,'experiment.json'),JSON.stringify(results,null,2)+'\n')
console.log(results.length,results.reduce((a,b)=>a+b.operations,0),results.reduce((a,b)=>a+b.operationPointers,0))
const {document:example,lookup}=load(path.join(__dirname,'validator.yaml'))
const policy=example.collections.orders.document.validation
const validator=lookup(policy.via[0])
assert.equal(lookup(validator.target),example.collections.orders)
const validate=new (require('ajv'))().compile(validator.$definition)
assert(validate({pk:'ord-1',total:7}))
for(const invalid of [{pk:'ord-1'},{pk:'ord-1',total:null},{pk:'ord-1',total:-1}])assert(!validate(invalid))
console.log('External JSON Schema passed one valid and rejected three invalid inputs.')

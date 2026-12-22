// Generate executable application migrations. No new DBAPI document type.
// Input must be a trusted, composed DBAPI snapshot, just as for SQL generation.
const assert=require('node:assert/strict')
const {load,resolve}=require('./references.cjs')
const {bindings}=require('./validation.cjs')
const {pointers,parameter}=require('./discovery.cjs')
const {isDeepStrictEqual:same}=require('node:util')
const Ajv=require('ajv')

function compile(input){
 const doc=require('./compact.mjs').expand(input)
 assert(doc.dbapi==='0.1.0'&&doc.database?.type&&doc.info?.version,'Expected DBAPI 0.1.0 and release')
 const lookup=p=>resolve(doc,p)
 pointers(doc,lookup)
 const checks=bindings(doc,lookup)
 const provider=doc.database.type
 const operations=[]
 const checked=new Set()
 for(const b of checks){
  assert(b.scope==='operation',b.where+' cannot be enforced at database scope or without explicit operation scope')
  assert(b.validator.language==='json',b.ref+' expected JSON Schema')
  new Ajv({strict:true}).compile(b.validator.value)
 }
 for(const [name,op] of Object.entries(doc.operations||{})){
  if(!op.writes?.length)continue
  assert(op.writes.length===1&&/^#\/(tables|collections)\/[^/]+$/.test(op.writes[0]),name+' needs one declared writer target')
  const target=op.writes[0],entity=lookup(target),cmd=op.command
  assert(!entity.actions?.length,'Declare every write operation explicitly for this adapter')
  const rules=[]
  for(const b of checks){
   if(b.owner!==target&&!b.owner.startsWith(target+'/'))continue
   const field=b.owner===target?null:Object.entries(entity.properties||{}).find(([,v])=>v===lookup(b.owner))
   assert(field!==undefined,'Expected directly owned document or property')
   rules.push({field:field?field[1].name||field[0]:null,schema:b.validator.value,ref:b.ref})
   checked.add(b)
  }
  assert(cmd?.language&&op.effect?.mode,'Expected command and effect')
  const physical=entity.name??decodeURIComponent(target.split('/').at(-1)).replaceAll('~1','/').replaceAll('~0','~')
  assert(physical,'Writer requires a physical name')
  assert(!op.reads?.length&&op.result?.cardinality==='none'&&op.effect.completion==='acknowledged','Unsupported operation result or dependency')
  const parameters=Object.entries(cmd.parameters||{}).map(([key,value])=>{
   const p=parameter(value)
   assert(p.schema&&!p.nullable,'Writer requires a non-nullable schema binding')
   return {key,schema:lookup(p.schema),required:!p.optional&&!Object.hasOwn(p,'default')}
  })
  assert(parameters.length&&parameters.every(p=>p.required),'Writer parameters must be required')
  const sparse=['cql','hbase-java','line-protocol'].includes(cmd.language)
  if(sparse){
   const mode=op.effect.mode
   const allowed={cassandra:['cql','update','delete'],hbase:['hbase-java','update','delete'],influxdb3:['line-protocol','insert']}[provider]
   assert(allowed&&allowed[0]===cmd.language&&allowed.includes(mode),'Unsupported sparse writer')
   assert(!rules.length,'Sparse patch cannot prove whole-record validation. Use a separate final-state writer.')
   assert(entity.properties?.value?.nullable===true,'Expected explicit sparse read contract')
   const keys=parameters.map(p=>p.key).sort().join(',')
   if(provider==='cassandra'){
    assert(entity.properties.id&&entity.properties.value.type==='text','Expected sample id and text value')
    assert(keys==='1'&&/^INSERT INTO [a-z_][a-z0-9_]* JSON \? DEFAULT (NULL|UNSET)$/.test(cmd.statement))
    assert(cmd.statement.split(' ')[2]===physical&&cmd.statement.endsWith('UNSET'),'Omitted CQL fields must remain unchanged')
   }else if(provider==='hbase'){
    assert(keys===(mode==='delete'?'row':'row,value')&&cmd.action===(mode==='delete'?'Delete.addColumns':'Put.addColumn'))
    assert(cmd.family&&cmd.qualifier)
   }else assert(keys==='reading,time'&&cmd.measurement===physical&&/^[a-z_][a-z0-9_]*$/.test(cmd.measurement))
  }else{
   assert(rules.length&&op.effect.mode==='insert','Expected a full-document write')
   assert(parameters.length===1&&parameters[0].key==='document'&&parameters[0].required,'Expected the decoded final document')
   const action={dynamodb:'PutItem',cosmosdb:'CreateItem',qdrant:'UpsertPoints',hbase:'Put',cassandra:'INSERT'}[provider]
   assert(action&&cmd.language===provider&&cmd.action===action,'Expected supported full-document action')
  }
  operations.push({name,command:cmd,target,physical,parameters,rules,mode:op.effect.mode})
 }
 assert(checked.size===checks.length,'An external check has no explicit writer')
 assert(operations.length,'No scoped writes')
 return {provider,database:doc.database.name,version:doc.info.version,operations}
}

// This function is embedded as executable code in each generated migration.
function install(registry,plan,previous){
 const assert=require('node:assert/strict'),Ajv=require('ajv')
 const ajv=new Ajv({strict:true,ownProperties:true,addUsedSchema:false})
 const handlers=new Map()
 for(const op of plan.operations){
  const checks=op.rules.map(r=>({...r,valid:ajv.compile(r.schema)}))
  const params=op.parameters.map(p=>({...p,valid:ajv.compile(p.schema)}))
  handlers.set(op.name,(input,send)=>{
   const args=structuredClone(input)
   assert(args&&typeof args==='object'&&!Array.isArray(args),'Expected parameters')
   for(const k of Object.keys(args))assert(params.some(p=>p.key===k),'Unknown parameter '+k)
   for(const p of params){
    const present=Object.hasOwn(args,p.key)
    assert(present?p.valid(args[p.key]):!p.required,'Invalid argument '+p.key)
   }
   for(const rule of checks){
    const value=rule.field===null?args.document:args.document[rule.field]
    assert(rule.valid(value),'Validation failed at '+rule.ref)
   }
   const cmd=structuredClone(op.command)
   delete cmd.parameters
   let request
   if(cmd.language==='cql')request={statement:cmd.statement,params:[JSON.stringify(op.mode==='delete'?{...args['1'],value:null}:args['1'])]}
   else if(cmd.language==='hbase-java'){
    request={table:op.physical,method:cmd.action,row:Buffer.from(args.row),family:Buffer.from(cmd.family),qualifier:Buffer.from(cmd.qualifier)}
    if(op.mode!=='delete')request.value=Buffer.from(args.value)
   }else if(cmd.language==='line-protocol'){
    const {reading,time}=args
    assert(Number.isSafeInteger(time)&&Number.isSafeInteger(reading.base))
    const extra=Object.hasOwn(reading,'value')?',value='+reading.value+'i':''
    if(extra)assert(Number.isSafeInteger(reading.value))
    request={precision:'s',line:cmd.measurement+' base='+reading.base+'i'+extra+' '+time}
   }else request={command:cmd,target:op.physical,document:args.document}
   return send(request)
  })
 }
 assert(registry instanceof Map,'Expected operation registry Map')
 const key=JSON.stringify([plan.provider,plan.database])
 const old=registry.get(key)
 if(old?.revision===JSON.stringify(plan))return old
 assert(previous===null?!old:old?.revision===JSON.stringify(previous),'Unexpected prior operation bindings')
 const current=Object.freeze({version:plan.version,revision:JSON.stringify(plan),execute(name,args,send){
  assert(registry.get(key)===current,'Stale operation revision')
  assert(handlers.has(name),'No declared writer '+name)
  return handlers.get(name)(args,send)
 }})
 registry.set(key,current)
 return current
}
function generate(next,before){
 const plan=compile(next),base=before?compile(before):null
 if(base){
  assert(same(before.database,next.database)&&base.version!==plan.version,'Incompatible target or unchanged version')
  for(const o of base.operations){
   const after=plan.operations.find(x=>x.name===o.name)
   assert(after&&after.target===o.target&&after.physical===o.physical,'Removal or move requires review')
   assert(o.rules.every(r=>after.rules.some(a=>r.ref===a.ref&&a.field===r.field)),'Removing validation requires review')
  }
 }
 const literal=x=>'JSON.parse('+JSON.stringify(JSON.stringify(x))+')'
 return "'use strict'\nmodule.exports = registry => ("+install.toString()+")(registry,"+literal(plan)+","+literal(base)+")\n"
}
module.exports={generate,compile}
if(require.main===module){
 const [next,file,prev]=process.argv.slice(2)
 assert(next&&file,'Usage: node tools/migrate-operations.cjs target.yaml migration.cjs [prior.yaml]')
 const code=generate(load(next).document,prev&&load(prev).document)
 require('node:fs').writeFileSync(file,code,{flag:'wx'})
}

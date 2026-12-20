'use strict'
module.exports = registry => (function install(registry,plan,previous){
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
   if(cmd.language==='cql')request={statement:cmd.statement,params:[JSON.stringify(op.mode==='delete'?{...args.record,value:null}:args.record)]}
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
})(registry,JSON.parse("{\"provider\":\"cassandra\",\"database\":\"app\",\"version\":\"2.0\",\"operations\":[{\"name\":\"save\",\"command\":{\"language\":\"cassandra\",\"action\":\"INSERT\",\"parameters\":{\"document\":{\"required\":true,\"schema\":\"#/components/schemas/Record\"}}},\"target\":\"#/tables/Measurements\",\"physical\":\"measurements\",\"parameters\":[{\"key\":\"document\",\"schema\":{\"type\":\"object\"},\"required\":true}],\"rules\":[{\"field\":\"payload\",\"schema\":{\"type\":\"object\",\"properties\":{\"total\":{\"type\":\"integer\",\"minimum\":2}},\"required\":[\"total\"]},\"ref\":\"#/extensions/validators/Totals\"}],\"mode\":\"insert\"},{\"name\":\"patch\",\"command\":{\"language\":\"cql\",\"statement\":\"INSERT INTO samples JSON ? DEFAULT UNSET\",\"parameters\":{\"record\":{\"required\":true,\"schema\":\"#/components/schemas/patch\"}}},\"target\":\"#/tables/Samples\",\"physical\":\"samples\",\"parameters\":[{\"key\":\"record\",\"schema\":{\"type\":\"object\",\"properties\":{\"id\":{\"type\":\"integer\"},\"value\":{\"type\":\"string\"}},\"required\":[\"id\"],\"additionalProperties\":false},\"required\":true}],\"rules\":[],\"mode\":\"update\"},{\"name\":\"clear\",\"command\":{\"language\":\"cql\",\"statement\":\"INSERT INTO samples JSON ? DEFAULT UNSET\",\"parameters\":{\"record\":{\"required\":true,\"schema\":\"#/components/schemas/clear\"}}},\"target\":\"#/tables/Samples\",\"physical\":\"samples\",\"parameters\":[{\"key\":\"record\",\"schema\":{\"type\":\"object\",\"properties\":{\"id\":{\"type\":\"integer\"}},\"required\":[\"id\"],\"additionalProperties\":false},\"required\":true}],\"rules\":[],\"mode\":\"delete\"}]}"),JSON.parse("{\"provider\":\"cassandra\",\"database\":\"app\",\"version\":\"1.0\",\"operations\":[{\"name\":\"save\",\"command\":{\"language\":\"cassandra\",\"action\":\"INSERT\",\"parameters\":{\"document\":{\"required\":true,\"schema\":\"#/components/schemas/Record\"}}},\"target\":\"#/tables/Measurements\",\"physical\":\"measurements\",\"parameters\":[{\"key\":\"document\",\"schema\":{\"type\":\"object\"},\"required\":true}],\"rules\":[{\"field\":\"payload\",\"schema\":{\"type\":\"object\",\"properties\":{\"total\":{\"type\":\"integer\",\"minimum\":0}},\"required\":[\"total\"]},\"ref\":\"#/extensions/validators/Totals\"}],\"mode\":\"insert\"},{\"name\":\"patch\",\"command\":{\"language\":\"cql\",\"statement\":\"INSERT INTO samples JSON ? DEFAULT UNSET\",\"parameters\":{\"record\":{\"required\":true,\"schema\":\"#/components/schemas/patch\"}}},\"target\":\"#/tables/Samples\",\"physical\":\"samples\",\"parameters\":[{\"key\":\"record\",\"schema\":{\"type\":\"object\",\"properties\":{\"id\":{\"type\":\"integer\"},\"value\":{\"type\":\"string\"}},\"required\":[\"id\"],\"additionalProperties\":false},\"required\":true}],\"rules\":[],\"mode\":\"update\"},{\"name\":\"clear\",\"command\":{\"language\":\"cql\",\"statement\":\"INSERT INTO samples JSON ? DEFAULT UNSET\",\"parameters\":{\"record\":{\"required\":true,\"schema\":\"#/components/schemas/clear\"}}},\"target\":\"#/tables/Samples\",\"physical\":\"samples\",\"parameters\":[{\"key\":\"record\",\"schema\":{\"type\":\"object\",\"properties\":{\"id\":{\"type\":\"integer\"}},\"required\":[\"id\"],\"additionalProperties\":false},\"required\":true}],\"rules\":[],\"mode\":\"delete\"}]}"))

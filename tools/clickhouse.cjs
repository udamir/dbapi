// The catalog contains complete DDL. Only project supported clauses into DBAPI.
const assert=require('node:assert/strict')
const {escape}=require('./references.cjs')
const sql=value=>({language:'sql',value})
const prefix=k=>'#/materializedViews/'+escape(k)+'/properties/'
function storage(entity,o,group){
 if(group==='views')return
 const mv=group==='materializedViews'
 const terms=s=>{
   const list=s.split(/,\s*/)
   assert(list.every(n=>/^\w+$/.test(n)),'Unsupported layout expression')
   return list.map(n=>({field:(mv?prefix(o.name):'#/tables/'+escape(o.name)+'/properties/')+escape(n)}))
 }
 let tail=o.engine_full||o.engine
 if(mv){
   const suffix=' AS '+entity.query
   assert(o.create_table_query.endsWith(suffix),'Unsupported materialized view query')
   const header=o.create_table_query.slice(0,-suffix.length)
   const match=header.match(/ ENGINE = (SummingMergeTree ORDER BY .+)$/s)
   assert(match&&!/ REFRESH | POPULATE | TO /.test(header),'Only owned incremental views supported')
   tail=match[1]
 }
 const [body,settings,...extra]=tail.split(' SETTINGS ')
 assert(!extra.length,'Ambiguous SETTINGS')
 if(settings)entity.extension=sql('SETTINGS '+settings)
 if(mv){
   const key=body.slice('SummingMergeTree ORDER BY '.length).replace(/^\((.*)\)$/,'$1')
   entity.materialization={refresh:'onInsert',storage:{mode:'owned',layout:{orderBy:terms(key)},extension:sql('ENGINE = SummingMergeTree')}}
   return
 }
 entity.storage={extension:sql('ENGINE = '+o.engine)}
 if(o.partition_key)entity.partitioning={method:'expression',expression:o.partition_key}
 if(o.sorting_key)entity.layout={orderBy:terms(o.sorting_key),...(o.primary_key?{primaryKey:terms(o.primary_key)}:{})}
 const ttl=body.split(' TTL ')[1]
 if(ttl){
   assert(/^\w+ \+ toIntervalDay\(\d+\)$/.test(ttl),'Unsupported TTL')
   entity.lifecycle={expiry:{expression:ttl,action:'delete'}}
 }
}
function renderStorage(v,key,ident,expr){
 const m=v.materialization,s=m?.storage
 assert(m?.refresh==='onInsert'&&s?.mode==='owned'&&s.layout?.orderBy?.length,'Expected ordered owned incremental storage')
 const only=(o,keys)=>assert(Object.keys(o).every(k=>keys.includes(k)),'Unsupported storage metadata')
 only(m,['refresh','storage']);only(s,['mode','extension','layout']);only(s.layout,['orderBy'])
 assert(s.extension?.language==='sql'&&s.extension.value==='ENGINE = SummingMergeTree','Unsupported view engine')
 const names=new Map(Object.entries(v.properties).map(([k,p])=>[prefix(key)+escape(k),p.name||k]))
 const order=s.layout.orderBy.map(t=>{
   only(t,['field'])
   assert(names.has(t.field),'Expected a local materialized view property')
   return ident(names.get(t.field))
 })
 let result=s.extension.value+' ORDER BY '+(order.length===1?order[0]:'('+order.join(', ')+')')
 if(v.extension){
   assert(v.extension.language==='sql'&&/^SETTINGS \w+\s*=/.test(v.extension.value),'Unsupported view settings')
   result+=' '+expr(v.extension.value)
 }
 return result
}
module.exports={storage,renderStorage}

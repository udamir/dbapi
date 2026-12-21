// Convert the bounded PG/CH catalog projections at the serialization boundary.
const {escape,resolve}=require('./references.cjs')
const assert=require('node:assert/strict')
const sql=value=>({language:'sql',value})
function publish(raw){
 const d={dbapi:'0.1.0',...structuredClone(raw)}
 d.dbapi='0.1.0'
 d.coverage={status:'partial',scope:d.database.defaultNamespace||'sales',visibility:'catalogReader'}
 for(const [k,e] of Object.entries(d.enums||{}))if(e.options){
  e.order=e.options.order.map(v=>'#/enums/'+escape(k)+'/values/'+escape(v))
  delete e.options
 }
 for(const group of ['tables','views','materializedViews'])for(const [k,t] of Object.entries(d[group]||{})){
  if(t.options?.engine&&group==='tables'){
   t.storage={extension:sql('ENGINE = '+t.options.engine)}
   if(t.options.partitionBy)t.partitioning={method:'expression',expression:t.options.partitionBy}
   if(t.options.createSQL)t.extension=sql(t.options.createSQL)
  }
  if(group==='materializedViews'&&t.options?.createSQL)t.extension=sql(t.options.createSQL)
  delete t.options
  if(t.native){assert.equal(t.native.language,'sql');t.extension=sql('SETTINGS '+t.native.text);delete t.native}
  const store=t.materialization?.storage
  if(store?.native){store.extension=sql('ENGINE = '+store.native.text);delete store.native}
  for(const p of Object.values(t.properties||{})){
   if(p.nativeType)p.type=p.typeRef||p.nativeType
   delete p.nativeType;delete p.typeRef
   const o=p.options
   if(o?.identity)p.generation={kind:'identity',mode:o.identity}
   if(o?.generation)p.generation={kind:'computed',mode:o.generation==='ALIAS'?'virtual':'stored',expression:o.expression}
   if(o?.codec)p.extension=sql(o.codec)
   delete p.options
   if(d.database.type==='clickhouse'&&/^LowCardinality\(Nullable\(/.test(p.type))p.nullable=true
  }
  for(const c of Object.values(t.constraints||{})){
   if(c.options?.definition)c.extension=sql(c.options.definition)
   if(c.options?.validated!==undefined)c.validation.state=c.options.validated?'validated':'unvalidated'
   delete c.options
  }
  for(const i of Object.values(t.indexes||{})){
   if(i.options?.granularity){i.extension=sql('GRANULARITY '+i.options.granularity);i.purpose='skipping'}
   if(i.options?.definition)i.extension=sql(i.options.definition)
   delete i.options
   for(const term of i.keys){
    if(term.options?.opclass)term.extension=sql(term.options.opclass)
    delete term.options
   }
  }
 }
 require('./native.cjs').inspect(d,{lookup:p=>resolve(d,p)})
 return d
}
module.exports={publish}

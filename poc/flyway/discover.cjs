// Enrich the internal catalog projection before publishing DBAPI 0.1.0.
const {projectCatalog:convert}=require('../liquibase/convert.cjs')
const {escape,resolve}=require('../../tools/references.cjs')
const assert=require('node:assert/strict')
const sql=(text,clause)=>({mode:'fragment',language:'sql',origin:'catalog',clause,text})
const chCatalog=async (query,namespace)=>({
 version:(await query('SELECT version() AS v'))[0].v,
 objects:await query(`SELECT name, engine, engine_full, sorting_key, primary_key, partition_key,
    create_table_query, as_select FROM system.tables WHERE database='${namespace}' ORDER BY name`),
 columns:await query(`SELECT table AS owner, name,type,default_kind,default_expression,compression_codec
    FROM system.columns WHERE database='${namespace}' ORDER BY table,position`),
 indexes:await query(`SELECT table AS owner,name,expr,type_full,granularity FROM system.data_skipping_indices
    WHERE database='${namespace}' ORDER BY table,name`)
})
function normalize(cat){
 const ids=cat.objects.map(o=>o.name).filter(n=>/^\.inner_id\.[a-f\d-]{36}$/.test(n))
 assert(ids.length<=1,'Cannot associate more than one private backing table')
 if(!ids.length)return cat
 // Keep private storage in catalog comparisons, normalize only its assigned UUID.
 const copy=structuredClone(cat)
 for(const o of copy.objects)if(o.name===ids[0]){
   o.name='.inner_id.generated'
   o.create_table_query=o.create_table_query.replace(ids[0],o.name)
 }
 for(const row of [...copy.columns,...copy.indexes])if(row.owner===ids[0])row.owner='.inner_id.generated'
 return copy
}
async function discover(engine,query,version,namespace='sales'){
 assert.match(namespace,/^[a-z_][a-z0-9_]*$/)
 const pg=engine==='postgresql'
 const catalog=normalize(await (pg?require('./postgres.cjs')(query,namespace):chCatalog(query,namespace)))
 const {doc,issues}=convert(engine,catalog,namespace)
 doc.info={title:namespace[0].toUpperCase()+namespace.slice(1)+' ('+engine+')',version:String(version)}
 doc.namespaces={[namespace]:{name:namespace}}
 const field=(entity,n)=>'#/tables/'+escape(entity)+'/properties/'+escape(n)
 for(const [name,e] of Object.entries(doc.enums||{})){
   e.order=e.options.order.map(k=>'#/enums/'+escape(name)+'/values/'+escape(k))
   delete e.options
 }
 for(const obj of catalog.objects){
   const name=obj.name
   if(name==='.inner_id.generated')continue
   const group=['tables','views','materializedViews'].find(g=>doc[g]?.[name])
   const table=doc[group][name]
   table.propertyOrder=catalog.columns.filter(c=>c.owner===name).map(c=>'#/'+group+'/'+escape(name)+'/properties/'+escape(c.name))
   if(pg){
     assert(['v','r'].includes(obj.kind)&&!obj.bounds,'Unmodeled relation')
     table.owner={principal:obj.owner}
     if(obj.description!==null)table.comment=obj.description
   }else{
     delete table.options
     if(group==='materializedViews'){
       const match=obj.create_table_query.match(/ ENGINE = (.+?) AS SELECT /s)
       assert(match&&!/ REFRESH | POPULATE /.test(obj.create_table_query),'Only owned incremental views supported')
       table.materialization={refresh:'onInsert',storage:{mode:'owned',native:sql(match[1],'engine')}}
     }else if(group==='tables'){
       const terms=s=>s.split(/,\s*/).map(n=>({field:field(name,n)}))
       table.layout={orderBy:terms(obj.sorting_key),primaryKey:terms(obj.primary_key)}
       if(obj.partition_key)table.partitioning={method:'expression',expression:obj.partition_key}
       const ttl=obj.engine_full.match(/ TTL (.+?)(?: SETTINGS |$)/)?.[1]
       if(ttl){
         assert(/^\w+ \+ toIntervalDay\(\d+\)$/.test(ttl),'Unsupported TTL')
         table.lifecycle={expiry:{expression:ttl,action:'delete'}}
       }
       table.options={engine:obj.engine}
       if(obj.engine_full.includes(' SETTINGS '))table.native=sql(obj.engine_full.split(' SETTINGS ')[1],'settings')
     }
   }
   for(const c of catalog.columns.filter(c=>c.owner===name)){
     const p=table.properties[c.name]
     if(c.description!=null)p.comment=c.description
     if(c.identity_kind){
       assert(c.identity_settings)
       p.generation={kind:'identity',mode:p.options.identity,...c.identity_settings}
       if(!p.generation.cycle)delete p.generation.cycle
       delete p.options.identity
     }
     if(p.options?.generation){
       p.generation={kind:'computed',mode:p.options.generation==='ALIAS'?'virtual':'stored',expression:p.options.expression}
       delete p.options.generation
       delete p.options.expression
     }
     if(p.options&&!Object.keys(p.options).length)delete p.options
     if(p.typeRef)assert.equal(p.nativeType,namespace+'.'+resolve(doc,p.typeRef).name)
     p.type=p.typeRef??p.nativeType
     assert(p.type)
     delete p.nativeType
     delete p.typeRef
   }
   for(const [key,c] of Object.entries(table.constraints||{})){
     if(pg){
       const meta=catalog.constraints.find(k=>k.owner===name&&k.name===key)
       c.validation.state=meta.validated?'validated':'unvalidated'
       if(c.deferrable)c.initially=meta.deferred?'deferred':'immediate'
       if(c.kind==='primaryKey')table.keys[key].validation.via=['#/tables/'+escape(name)+'/constraints/'+escape(key)]
       if(c.kind==='foreignKey'){
         const modes={a:'NO ACTION',r:'RESTRICT',c:'CASCADE',n:'SET NULL',d:'SET DEFAULT'}
         c.onUpdate=modes[meta.update_action]
         c.onDelete=modes[meta.delete_action]
         c.match=({s:'simple',f:'full',p:'partial'})[meta.match_type]
       }
       delete c.options
     }else c.validation.enforcement='newWritesOnly'
   }
   for(const i of catalog.indexes.filter(i=>i.owner===name)){
     const ix=table.indexes[i.name]
     if(!pg){ix.purpose='skipping';continue}
     assert(i.valid,'Invalid index')
     delete ix.options
     if(i.included)ix.include=i.included.map(n=>field(name,n))
     if(i.nulls_equal)ix.nullsNotDistinct=true
     i.keys.forEach((k,j)=>{
       if(i.method==='btree' && k.descending!=null)ix.keys[j].direction=k.descending?'desc':'asc'
       if(i.method==='btree' && k.first!=null)ix.keys[j].nulls=k.first?'first':'last'
     })
   }
 }
 for(const issue of issues)if(['CHECK','CONSTRAINT','TABLE_KIND'].includes(issue.code))throw Error(issue.message)
 const warnings=issues.filter(x=>!['ENGINE','ELEMENT'].includes(x.code))
 if(!pg)warnings.push({path:'#/tables',code:'LAYOUT',message:'Sorting does not enforce uniqueness. Storage settings may include server defaults.'})
 function visit(v){
   if(typeof v==='string'&&v.startsWith('#/'))resolve(doc,v)
   else if(v&&typeof v==='object')Object.values(v).forEach(visit)
 }
 visit(doc)
 return {doc:require('../../tools/catalog01.cjs').publish(doc),catalog,warnings}
}
module.exports={discover}

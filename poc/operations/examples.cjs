const fs=require('node:fs'),Y=require('yaml')
const providers={dynamodb:'2012-08-10',cosmosdb:'NoSQL',qdrant:'1',cassandra:'5',hbase:'2.5',influxdb3:'3'}
for(const [type,version] of Object.entries(providers)){
 const tables=['cassandra','hbase','influxdb3'].includes(type),group=tables?'tables':'collections'
 const key=tables?'measurements':'orders',target='#/'+group+'/'+key
 const schema={type:'object',properties:{total:{type:'integer',minimum:0}},required:['total']}
 const d={dbapi:'0.1.0',info:{title:type+' writer contracts',version:'1.0'},database:{type,version,name:'app',language:'json'}}
 const t={additionalProperties:true,properties:{}}
 d[group]=type==='influxdb3'?{}:{[key]:t}
 d.operations={}
 d.components={schemas:{}}
 function param(k,s){d.components.schemas[k]=s;return '#/components/schemas/'+k}
 function op(name,command,mode,write=target){
  d.operations[name]={writes:[write],command,effect:{mode,completion:'acknowledged'},result:{cardinality:'none',decode:'discardAfterSuccess'}}
 }
 if(type!=='influxdb3'){
  const owner=tables?target+'/properties/payload':target
  const validation=k=>({mode:'external',scope:'operation',via:['#/extensions/validators/'+k]})
  const document={validation:validation('Totals')}
  if(tables)t.properties.payload={type:type==='hbase'?'bytes':'blob',document}
  else t.document=document
  d.extensions={validators:{Totals:{target:owner,$definition:schema}}}
  if(type==='dynamodb'){
   t.document.validation.via.push('#/extensions/validators/Identity')
   d.extensions.validators.Identity={target,$definition:{language:'json',expression:{type:'object',properties:{pk:{type:'string',minLength:1}},required:['pk']}}}
  }
  const action={dynamodb:'PutItem',cosmosdb:'CreateItem',qdrant:'UpsertPoints',hbase:'Put',cassandra:'INSERT'}[type]
  op('save',{language:type,action,parameters:{document:param('Record',{type:'object'})}},'insert')
 }
 if(tables){
  const sparse='#/tables/samples'
  d.tables.samples={additionalProperties:true,properties:{...(type==='cassandra'?{id:{type:'int'}}:type==='influxdb3'?{base:{type:'Int64'}}:{}),value:{type:{hbase:'bytes',cassandra:'text',influxdb3:'Int64'}[type],nullable:true}}}
  if(type==='cassandra'){
   for(const [name,mode,tail] of [['patch','update','UNSET'],['clear','delete','UNSET']]){
    const record={type:'object',properties:{id:{type:'integer'}},required:['id'],additionalProperties:false}
    if(mode==='update')record.properties.value={type:'string'}
    op(name,{language:'cql',statement:'INSERT INTO samples JSON ? DEFAULT '+tail,parameters:{'1':param(name,record)}},mode,sparse)
   }
  }else if(type==='hbase'){
   for(const mode of ['update','delete']){
    const parameters={row:param('Row',{type:'string',minLength:1})}
    if(mode==='update')parameters.value=param('Value',{type:'string'})
    op(mode,{language:'hbase-java',action:mode==='update'?'Put.addColumn':'Delete.addColumns',family:'info',qualifier:'value',parameters},mode,sparse)
   }
  }else op('append',{language:'line-protocol',measurement:'samples',parameters:{
   time:param('Time',{type:'integer'}),reading:param('Reading',{type:'object',required:['base'],properties:{base:{type:'integer'},value:{type:'integer'}},additionalProperties:false})}},'insert',sparse)
 }
 fs.writeFileSync(__dirname+'/examples/'+type+'.dbapi.yaml',Y.stringify(require('../../tools/compact.mjs').compact(d),{aliasDuplicateObjects:false}))
}

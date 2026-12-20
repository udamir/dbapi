// Build the proposed B3 examples from explicit native facts and public contracts.
const fs=require('node:fs'),path=require('node:path'),Y=require('yaml')
const {assemble,validate}=require('./validate.cjs')
const {compact}=require('../../tools/flags.cjs')
const sources=[
  "https://www.postgresql.org/docs/17/datatype-json.html",
  "https://www.sqlite.org/stricttables.html",
  "https://dev.mysql.com/doc/refman/8.4/en/create-table-check-constraints.html",
  "https://redis.io/docs/latest/commands/hmget/",
  "https://learn.microsoft.com/en-us/sql/t-sql/statements/create-table-transact-sql",
  "https://mariadb.com/docs/server/reference/sql-statements/data-definition/constraint",
  "https://www.mongodb.com/docs/manual/core/schema-validation/specify-json-schema/",
  "https://www.elastic.co/docs/api/doc/elasticsearch/operation/operation-create",
  "https://docs.oracle.com/en/database/oracle/oracle-database/21/sqlrf/CREATE-TABLE.html",
  "https://docs.aws.amazon.com/amazondynamodb/latest/APIReference/API_PutItem.html",
  "https://supabase.com/docs/guides/database/postgres/row-level-security",
  "https://cloud.google.com/bigquery/docs/primary-foreign-keys",
  "https://clickhouse.com/docs/engines/table-engines/mergetree-family/mergetree"
]
const ids=['postgresql','sqlite','mysql','redis','sqlserver','mariadb','mongodb','elasticsearch','oracle','dynamodb','supabase','bigquery','clickhouse']
const versions=['17','3.45','8.4','7.2','2022','11.4','8.0','8.17','21c','2012-08-10','PostgreSQL 17','GoogleSQL','25.3']
const input={order_id:'o7',buyer:'b2',state:'paid'}
const fields=Object.keys(input)
const string={type:'string',minLength:1,maxLength:32,pattern:'^[a-z0-9]+$'}
const order={type:'object',additionalProperties:false,required:fields,properties:{order_id:string,buyer:string,state:{type:'string',enum:['new','paid']}}}
const lookup={type:'object',additionalProperties:false,required:['order_id'],properties:{order_id:string}}
const ref=name=>({$ref:'#/components/schemas/'+name})
const write=(dir,file,s)=>fs.writeFileSync(path.join(dir,file),typeof s==='string'?s.trim()+'\n':Y.stringify(s,{aliasDuplicateObjects:false,lineWidth:110}))
for (const [i,id] of ids.entries()){
 const dir=path.join(__dirname,'examples',id)
 fs.mkdirSync(dir,{recursive:true})
 const pg=['postgresql','supabase'].includes(id), ch=id==='clickhouse',bq=id==='bigquery',many=ch||bq
 const redis=id==='redis',mongo=id==='mongodb',es=id==='elasticsearch',ddb=id==='dynamodb'
 const sql=!(redis||mongo||es||ddb)
 const group=sql?'tables':redis?'keyPatterns':'collections'
 const scope=pg?'sales':id==='sqlserver'?'dbo':id==='sqlite'?'main':id==='oracle'?'SALES':redis?'0':'sales'
 const database={type:id,version:versions[i],name:scope,defaultNamespace:scope}
 if(pg||id==='sqlserver')database.name='trading'
 if(bq)database.name='example-project'
 const name=id==='oracle'?'ORDERS':'orders'
 const entity={name}
 const pointer='#/'+group+'/Orders'
 const base={database,[group]:{Orders:entity}}
 const props=entity.properties={}
 const args=fields.map(f=>'$inputs.'+f)
 let setup,put,get,decode='rows',mode='insert',test='duplicate rejected',setupFile='setup.sql'
 const types={postgresql:'text',supabase:'text',sqlite:'TEXT',mysql:'varchar(32)',mariadb:'varchar(32)',oracle:'VARCHAR2(32 CHAR)',sqlserver:'varchar(32)',clickhouse:'String',bigquery:'STRING',redis:'bytes',mongodb:'string',elasticsearch:'keyword',dynamodb:'S'}
 // SQL columns always exist in the row. Other stores declare existence per member.
 // The Order request schema above independently constrains what the writer accepts.
 for(const f of fields){
   const required=mongo||(ddb&&f==='order_id')
   props[f]={type:'string',nativeType:types[id],...(sql?{}:{required}),
     nullable:es||(ddb&&!required)}
 }
 if(sql){
   const q=bq?'`example-project.sales.orders`':scope+'.'+name
   const mysql=['mysql','mariadb'].includes(id)
   const check="state IN ('new','paid')"
   let definition=fields.map(f=>f+' '+types[id]+(ch?'':' NOT NULL'))
   if(!ch)definition.push((bq?'':'CONSTRAINT orders_pk ')+'PRIMARY KEY (order_id)'+(bq?' NOT ENFORCED':''))
   if(!bq)definition.push('CONSTRAINT orders_state CHECK ('+check+')')
   const prefix=pg?'CREATE SCHEMA sales;\n':''
   entity.keys={ById:{purpose:ch?'layout':'identity',fields:['order_id'],unique:!many,validation:{mode:ch?'none':bq?'informational':'native'}}}
   if(!ch)entity.constraints={Primary:{kind:'primaryKey',name:'orders_pk',fields:['order_id'],validation:{mode:bq?'informational':'native'}}}
   if(bq)delete entity.constraints.Primary.name
   if(!bq)(entity.constraints??={}).State={name:'orders_state',kind:'check',expression:check,validation:{mode:'native'}}
   if(pg){
     const expr="(jsonb_typeof(payload) = 'object' AND jsonb_typeof(payload->'channel') = 'string') IS TRUE"
     definition.push("payload jsonb DEFAULT '{\"channel\":\"web\"}'::jsonb NOT NULL","CONSTRAINT payload_check CHECK ("+expr+")")
     props.payload={type:'object',nativeType:'jsonb',nullable:false,default:{literal:{channel:'web'}}}
     entity.constraints.PayloadCheck={name:'payload_check',kind:'check',expression:expr,validation:{mode:'native'}}
     entity.indexes={Payload:{name:'orders_payload',method:'gin',keys:[{field:'payload',options:{opclass:'jsonb_path_ops'}}]}}
   }
   if(ch){
     entity.options={engine:'MergeTree',orderBy:['order_id']}
     for(const p of Object.values(props))p.default={literal:''}
   }
   if(id==='sqlite')entity.options={strict:true}
   if(mysql)entity.options={engine:'InnoDB',collation:'utf8mb4_bin'}
   const suffix=ch?' ENGINE = MergeTree ORDER BY order_id':id==='sqlite'?' STRICT':mysql?' ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin':''
   setup=prefix+'CREATE TABLE '+q+' (\n  '+definition.join(',\n  ')+'\n)'+suffix+';'
   if(pg)setup+='\nCREATE INDEX orders_payload ON sales.orders USING gin (payload jsonb_path_ops);'
   if(id==='supabase'){
     setup+='\nALTER TABLE sales.orders ENABLE ROW LEVEL SECURITY;'
     entity.options={rowSecurity:true}
     database.name='postgres'
   }
   const params=fields.map((f,i)=>pg?'$'+(i+1):id==='oracle'?':'+(i+1):id==='sqlserver'||bq?'@'+f:ch?'{'+f+':String}':'?')
   const cmd=(statement,n)=>({language:bq?'googlesql':'sql',statement,parameters:args.slice(0,n).map((value,j)=>({slot:params[j],value}))})
   put=cmd('INSERT INTO '+q+' ('+fields.join(', ')+') VALUES ('+params.join(', ')+')',3)
   get=cmd('SELECT order_id, buyer, state FROM '+q+' WHERE order_id = '+params[0],1)
   if(id==='oracle')decode='lowercaseColumnNames'
   if(many)test=bq?'verify key uniqueness upstream before loading':'duplicate order_id can return multiple rows'
 }else{
   setupFile='setup.yaml'
   const doc=Object.fromEntries(fields.map((f,j)=>[f,args[j]]))
   if(redis){
     delete props.order_id
     delete entity.name
     entity.address={template:'orders:{order_id}'}
     entity.parameters={order_id:{type:'string'}}
     entity.storageType='hash'
     entity.validation={mode:'external'}
     for(const p of Object.values(props))p.serialization={encoding:'utf8'}
     setup={requires:['empty isolated key prefix orders:','database 0'],commands:[]}
     put={language:'resp',argv:['HSET',{key:pointer},'buyer',args[1],'state',args[2]]}
     get={language:'resp',argv:['HMGET',{key:pointer},'buyer','state']}
     decode='hashTupleWithInputId';mode='merge';test='same key replaces buyer and state'
   }
   if(mongo){
     const bson={bsonType:'object',required:fields,properties:{order_id:{bsonType:'string'},buyer:{bsonType:'string'},state:{bsonType:'string',enum:['new','paid']}}}
     setup={commands:[{create:name,validator:{$jsonSchema:bson},validationLevel:'strict',validationAction:'error'},{createIndexes:name,indexes:[{key:{order_id:1},name:'by_id',unique:true}]}]}
     entity.validation={mode:'native',expression:{$jsonSchema:bson}}
     entity.indexes={ById:{name:'by_id',keys:[{field:'order_id',direction:'asc'}],unique:true}}
     entity.options={validationLevel:'strict',validationAction:'error'}
     put={language:'mongo',command:{insert:name,documents:[doc]}}
     get={language:'mongo',command:{find:name,filter:{order_id:args[0]},projection:{_id:0,order_id:1,buyer:1,state:1}}}
     decode='cursor.firstBatch'
   }
   if(es){
     setup={method:'PUT',path:'/orders',body:{mappings:{dynamic:'strict',properties:Object.fromEntries(fields.map(f=>[f,{type:'keyword'}]))}}}
     entity.options={dynamic:'strict'}
     put={language:'http',method:'PUT',path:'/orders/_create/{order_id}',body:doc}
     get={language:'http',method:'GET',path:'/orders/_doc/{order_id}'}
     decode='_sourceOr404'
   }
   if(ddb){
     setup={action:'CreateTable',TableName:name,BillingMode:'PAY_PER_REQUEST',KeySchema:[{AttributeName:'order_id',KeyType:'HASH'}],AttributeDefinitions:[{AttributeName:'order_id',AttributeType:'S'}]}
     entity.options={billingMode:'PAY_PER_REQUEST'}
     const Item=Object.fromEntries(fields.map(f=>[f,{S:doc[f]}]))
     put={language:'dynamodb',action:'PutItem',TableName:name,Item,ConditionExpression:'attribute_not_exists(order_id)'}
     get={language:'dynamodb',action:'GetItem',TableName:name,Key:{order_id:Item.order_id},ConsistentRead:true}
     decode='Item.S'
   }
   entity.keys={ById:{purpose:'identity',fields:[es?'_id':'order_id'],unique:true,validation:{mode:'native'}}}
   if(es)entity.keys.ById.source='system'
   if(redis)entity.keys.ById.source='parameters'
   if(ddb)entity.keys.ById.partition=['order_id']
 }
 const shared={info:{title:'Orders • '+id,version:'1.0.0'},dbapi:'0.2.0-proposal',components:{schemas:{Order:order,Lookup:lookup}},operations:{
   saveOrder:{writes:[pointer],inputs:ref('Order'),command:put,effect:{mode,completion:'acknowledged'},result:{cardinality:'none',decode:'discardAfterSuccess'}},
   findOrder:{reads:[pointer],inputs:ref('Lookup'),command:get,result:{cardinality:many?'many':'zeroOrOne',schema:ref('Order'),decode}}
 }}
 const extra={id:'sales.orders',actions:[],shape:sql||es?'closed':'open'}
 if(es||ddb){delete database.defaultNamespace;database.name='orders-service'}
 if(pg){
   shared.components.schemas.Payload={type:'object',required:['channel'],properties:{channel:{type:'string'}},additionalProperties:true}
   extra.properties={payload:{document:{...ref('Payload'),validation:{mode:'native',via:['PayloadCheck']}}}}
 }
 if(ddb||redis){
   extra.properties={}
   for(const f of ['buyer','state']){extra.properties[f]=props[f];delete props[f]}
 }
 if(redis){
   for(const f of ['address','parameters','storageType','validation','keys']){extra[f]=entity[f];delete entity[f]}
   delete base[group]
 }
 const contract={...shared,[group]:{Orders:extra}}
 const merged=assemble(base,contract)
 const full=Object.fromEntries(['dbapi','info','database',group,'components','operations'].map(k=>[k,merged[k]]))
 validate(full)
 write(dir,'native.yaml',compact(base))
 write(dir,'contract.yaml',compact(contract))
 write(dir,'orders.dbapi.yaml',compact(full))
 write(dir,setupFile,setup)
 write(dir,'workflow.yaml',{source:'orders.dbapi.yaml',requires:'isolated empty target',steps:[{call:'saveOrder',input,expect:'success'},{call:'findOrder',input:{order_id:input.order_id},expectRows:[input]}],rejectBeforeWrite:{...input,state:'invalid'},additionalCheck:test})
 write(dir,'source.txt',sources[i])
}
console.log('Built',ids.length,'examples')

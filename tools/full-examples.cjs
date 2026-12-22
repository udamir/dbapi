// Build complete, independently readable declarations for the inventory profiles.
// SPEC.md owns the PostgreSQL and ClickHouse documents (tools/build.cjs).
const fs = require('node:fs')
const path = require('node:path')
const assert = require('node:assert/strict')
const YAML = require('yaml')
const {compact,expand}=require('./compact.mjs')
const {escape}=require('./references.cjs')

// Resolve the local fixture labels once while authoring. Never rekey imported
// documents. These SQL templates use unquoted, simple identifiers.
function physicalKeys(body,type) {
  const aliases = new Map()
  const upper=['oracle','db2','h2','snowflake'].includes(type)
  const nameOf = key => upper?key.toUpperCase():key
  function rekey(map,path,physical=false){
    if(!map)return
    for(const [key,item] of Object.entries(map)){
      const name=item.name?nameOf(item.name):physical?nameOf(key):key
      if(name!==key){
        assert(!Object.hasOwn(map,name))
        map[name]=item
        delete map[key]
        aliases.set(path+'/'+escape(key),path+'/'+escape(name))
      }
      delete item.name
    }
  }
  for(const [group,entities] of Object.entries(body)){
    if(group==='extensions'){
      for(const [kind,map] of Object.entries(entities))rekey(map,'#/extensions/'+kind)
      continue
    }
    if(['components','operations'].includes(group))continue
    for(const [key,entity] of Object.entries(entities)){
      if(upper){
        const path='#/'+group+'/'+key
        rekey(entity.properties,path+'/properties',true)
        rekey(entity.indexes,path+'/indexes',true)
        if(entity.propertyOrder)entity.propertyOrder=entity.propertyOrder.map(nameOf)
        for(const [kind,rules] of Object.entries(entity.constraints||{})){
          rekey(rules,path+'/constraints/'+kind,true)
          for(const [name,fields] of Object.entries(rules))if(Array.isArray(fields))rules[name]=fields.map(nameOf)
        }
        for(const index of Object.values(entity.indexes||{}))index.keys=index.keys.map(nameOf)
        for(const prop of Object.values(entity.properties||{}))if(prop.foreignKeys){
          rekey(prop.foreignKeys,path+'/foreignKeys',true)
          for(const fk of Object.values(prop.foreignKeys))fk.references=fk.references.map(pair=>
            Object.fromEntries(Object.entries(pair).map(([field,target])=>[nameOf(field),target])))
        }
        for(const term of entity.layout?.clusterBy||[])term.field=nameOf(term.field)
      }
    }
    rekey(entities,'#/'+group)
  }
  function rewrite(node){
    if(typeof node==='string'&&node.startsWith('#/')){
      for(const [alias,path] of aliases)if(node===alias||node.startsWith(alias+'/'))node=path+node.slice(alias.length)
      return node
    }
    if(node&&typeof node==='object')for(const [k,v] of Object.entries(node)){
      if(!['components','command','default'].includes(k)&&!k.startsWith('$'))node[k]=rewrite(v)
    }
    return node
  }
  return rewrite(body)
}

const inventory = require('../analytics/inventory.json').databases
const profiles = ('postgresql clickhouse mongodb redis sqlite mysql mariadb sqlserver oracle db2 duckdb h2 access cockroachdb supabase bigquery snowflake databricks redshift valkey dynamodb firestore firebase cosmosdb pocketbase couchbase couchdb cassandra hbase neo4j datomic elasticsearch opensearch qdrant milvus influxdb timescaledb').split(' ')
assert.equal(profiles.length, inventory.length)
const examples = path.join(__dirname,'../examples')
const notes = {
  postgresql:'Sales ledger with identities, deferred customer references, JSONB, stored tax, covering indexes and receipt lookup through an invoker view.',
  clickhouse:'MergeTree events, a skipping index, two lifecycle rules and incremental totals. Requires the hot_cold storage policy.'
}
function write(type, language, description, body, settings={}) {
  assert(!notes[type] && profiles.includes(type))
  const profile = inventory[profiles.indexOf(type)]
  const directory = path.join(examples,type)
  fs.mkdirSync(directory,{recursive:true})
  const document = compact({dbapi:'0.1.0', info:{title:profile.name+' / '+Object.keys(body.operations).join(', '), version:'1.0.0', description},
    database:{type,language,...settings}, ...physicalKeys(body,type)})
  const out = YAML.stringify(document,{lineWidth:104,aliasDuplicateObjects:false})
  assert.deepEqual(YAML.parse(out),document)
  fs.writeFileSync(path.join(directory,'schema.dbapi.yaml'),out)
  notes[type]=description
}
const property=(type,extra={})=>({type,...extra})
const fixed=(name,properties,extra={})=>({name,properties,propertyOrder:Object.keys(properties),...extra})
const field=field=>({field})
const read=(target, command, decode='rows', cardinality='many')=>({
  reads:[target],command,result:{cardinality,decode}
})
const sql=(statement,parameters)=>({language:'sql',statement,parameters})
const runtime=(operation,name)=>'#/runtime/operations/'+operation+'/parameters/'+name
const http=(op,route,key)=>({
  language:'http',method:'GET',path:route,parameters:{[key]:'#/components/schemas/Identifier'},
  pathParameters:{[key]:runtime(op,key)}
})
const identifiers={schemas:{Identifier:{type:'string',minLength:1,maxLength:96,pattern:'^[a-zA-Z0-9_-]+$'}}}

// The shared customer key is scoped to the tenant. Preserve its two ordinals.
const relational = {
  sqlite: ['INTEGER','TEXT','INTEGER','?', 'STRICT storage and a partial index for unpaid orders.'],
  mysql: ['BIGINT','VARCHAR(80)','DECIMAL(14,2)','?', 'InnoDB tables with an ordered composite customer reference.'],
  mariadb: ['BIGINT','VARCHAR(80)','DECIMAL(14,2)','?', 'InnoDB order ledger with a buyer index and a paid orders view.'],
  sqlserver: ['bigint','nvarchar(80)','decimal(14,2)','@tenant','Covering index and an independent clustered columnstore archive.'],
  oracle: ['NUMBER(18)','VARCHAR2(80 CHAR)','NUMBER(14,2)',':tenant','Sales tables, a read view and an Oracle synonym for that view.'],
  db2: ['BIGINT','VARCHAR(80)','DECIMAL(14,2)','?', 'Db2 LUW sales ledger with a named check, composite reference and view.'],
  duckdb: ['BIGINT','VARCHAR','DECIMAL(14,2)','?', 'Analytical ledger and a reusable scalar macro for net amounts.'],
  h2: ['BIGINT','VARCHAR(80)','DECIMAL(14,2)','?', 'H2 order tables and an independent sequence for receipt numbers.'],
  access: ['LONG','TEXT(80)','CURRENCY','?', 'Access orders and a stored SELECT query with a positional lookup.'],
  cockroachdb: ['INT8','STRING','DECIMAL(14,2)','$1','Tenant-scoped orders with a covering secondary index and a view.'],
  supabase: ['bigint','text','numeric(14,2)','$1','Sales schema with an authenticated read policy on orders. Requires Supabase auth.uid() and the authenticated role.'],
  bigquery: ['INT64','STRING','NUMERIC','@tenant','Clustered orders in an existing sales dataset. BigQuery primary keys are informational.'],
  snowflake: ['NUMBER(18,0)','VARCHAR(80)','NUMBER(14,2)','?', 'Standard tables with informational key declarations and a clustering key.'],
  databricks: ['BIGINT','STRING','DECIMAL(14,2)',':tenant','Delta tables and a paid orders view in an existing catalog schema.'],
  redshift: ['BIGINT','VARCHAR(80)','DECIMAL(14,2)','?', 'Distributed order ledger. The primary key is informational and upstream ingestion must guarantee uniqueness.']
}
for(const [type,[integer,text,money,slot,note]] of Object.entries(relational)){
  const warehouse=['bigquery','snowflake','databricks','redshift'].includes(type)
  const customers=fixed('customers',{
    tenant_id:property(integer),customer_id:property(integer),display_name:property(text),email:property(text,{nullable:true})
  })
  const orders=fixed('orders',{
    tenant_id:property(integer),order_id:property(integer),customer_id:property(integer),
    status_code:property(text),amount:property(money),memo:property(text,{nullable:true})
  })
  if(type!=='databricks'){
    customers.constraints={primaryKey:{customers_pk:['tenant_id','customer_id']}}
    orders.constraints={primaryKey:{orders_pk:['tenant_id','order_id']}}
  }
  if(!warehouse){
    if(type!=='access')orders.constraints.checks={amount_nonnegative:{$check:'amount >= 0'}}
    customers.constraints.unique={customer_email:['tenant_id','email']}
    orders.properties.tenant_id.foreignKeys={orders_customer:{
      references:[{tenant_id:'#/tables/Customers/properties/tenant_id'},{customer_id:'#/tables/Customers/properties/customer_id'}]
    }}
    orders.indexes={orders_customer_idx:{keys:['tenant_id','customer_id']}}
  }
  if(['mysql','mariadb'].includes(type))customers.$ext=orders.$ext='ENGINE=InnoDB DEFAULT CHARSET=utf8mb4'
  if(type==='sqlite'){
    customers.$ext=orders.$ext='STRICT'
    orders.indexes.unpaid={keys:['tenant_id','order_id'],$where:"status_code <> 'paid'"}
  }
  if(type==='sqlserver'||type==='cockroachdb')orders.indexes.orders_customer_idx.include=['amount']
  if(type==='bigquery'||type==='snowflake')orders.layout={clusterBy:[field('tenant_id'),field('customer_id')]}
  if(type==='databricks')customers.$ext=orders.$ext='USING DELTA'
  if(type==='redshift')orders.$ext='DISTSTYLE KEY DISTKEY (customer_id) SORTKEY (tenant_id, order_id)'
  const tables={Customers:customers,Orders:orders}
  if(type==='sqlserver')tables.Archive=fixed('order_archive',{
    tenant_id:property(integer),order_id:property(integer),amount:property(money)
  },{indexes:{archive_cci:{method:'clustered columnstore'}}})
  const view=fixed('paid_orders',{tenant_id:property(integer),order_id:property(integer),amount:property(money)},
    {dependsOn:['#/tables/Orders'],$query:"SELECT tenant_id, order_id, amount FROM orders WHERE status_code = 'paid'"})
  const settings={}
  const body={tables,views:{PaidOrders:view}}
  if(type==='supabase'){
    settings.defaultNamespace='sales'
    body.namespaces={sales:{name:'sales'}}
    orders.properties.owner_id=property('uuid',{$default:'auth.uid()'})
    orders.propertyOrder.push('owner_id')
    orders.rowSecurity={mode:'enabled'}
    orders.policies={my_orders:{command:'select',mode:'permissive',roles:[{principal:'authenticated'}],$using:'owner_id = auth.uid()'}}
    view.security='invoker'
    view.$query=view.$query.replace('FROM orders','FROM sales.orders')
  }
  if(type==='duckdb')body.extensions={macros:{NetAmount:{name:'net_amount',$definition:'CREATE MACRO net_amount(gross, rate) AS gross / (1 + rate)'}}}
  if(type==='oracle')body.extensions={synonyms:{Receipts:{name:'receipts',dependsOn:['#/views/PaidOrders'],$definition:'CREATE SYNONYM receipts FOR paid_orders'}}}
  if(type==='h2')body.sequences={Receipts:{name:'receipt_no',type:'BIGINT',start:100,increment:1}}
  if(type==='bigquery'){
    customers.constraints.primaryKey=['tenant_id','customer_id']
    orders.constraints.primaryKey=['tenant_id','order_id']
    settings.defaultNamespace='sales'
    view.$query=view.$query.replace('FROM orders','FROM `sales.orders`')
  }
  const target=settings.defaultNamespace?'sales.paid_orders':'paid_orders'
  body.operations={paidByTenant:read('#/views/PaidOrders',sql(
    'SELECT order_id, amount FROM '+target+' WHERE tenant_id = '+slot+' ORDER BY order_id',
    {[slot==='?'?'1':slot]:integer}
  ))}
  write(type,'sql',note,body,settings)
}

write('mongodb','mongo','Product documents with a BSON validator, unique SKU index, text lookup and an active products view.',{
  collections:{Products:{name:'products',additionalProperties:true,
    properties:{sku:property('string',{required:true}),title:property('string',{required:true}),active:property('bool',{required:true}),tags:property('array',{items:property('string')})},
    indexes:{sku_unique:{keys:['sku'],unique:true},title_search:{keys:['title'],method:'text'}},
    $ext:{validator:{$jsonSchema:{bsonType:'object',required:['sku','title','active'],
      properties:{sku:{bsonType:'string'},title:{bsonType:'string'},active:{bsonType:'bool'},tags:{bsonType:'array',items:{bsonType:'string'}}}}},
      validationLevel:'strict',validationAction:'error'}
  }},
  views:{Active:{name:'active_products',dependsOn:['#/collections/Products'],$ext:{viewOn:'products'},
    $query:[{$match:{active:true}},{$project:{_id:0,sku:1,title:1}}],properties:{sku:property('string'),title:property('string')}}},
  components:identifiers,
  operations:{activeSku:read('#/views/Active',{language:'mongo',command:{find:'active_products',filter:{sku:runtime('activeSku','sku')}},
    parameters:{sku:'#/components/schemas/Identifier'}},'cursor.firstBatch','zeroOrOne')}
},{name:'catalog'})

for(const type of ['redis','valkey']){
  const cartKey=op=>({key:'#/keyPatterns/Cart',parameters:{buyer:runtime(op,'buyer')}})
  const buyer='#/components/schemas/Identifier'
  write(type,'resp','An approved cart key template with UTF-8 fields and explicit refresh of a 30-minute expiry.',{
    keyPatterns:{Cart:{
      address:{template:'cart:{buyer}'},parameters:{buyer:property('bytes',{required:true,serialization:{encoding:'utf8'}})},
      storageType:'hash',additionalProperties:true,
      properties:{currency:property('bytes',{serialization:{encoding:'utf8'}}),item_count:property('bytes',{serialization:{format:'integer-string'}})},
      lifecycle:{IdleTimeout:{action:'expire',duration:{value:1800,unit:'seconds'}}}
    }},
    components:identifiers,
    operations:{
      loadCart:read('#/keyPatterns/Cart',{language:'resp',parameters:{buyer},argv:['HGETALL',cartKey('loadCart')]},'hash','zeroOrOne'),
      refreshCart:{writes:['#/keyPatterns/Cart'],command:{language:'resp',parameters:{buyer},argv:['EXPIRE',cartKey('refreshCart'),'1800']},
        effect:{mode:'update',completion:'acknowledged'},result:{cardinality:'one',decode:'integer'}}
    }
  },{name:'0'})
}
write('dynamodb','json','On-demand order table with a tenant partition key, numeric order sort key and sparse buyer index.',{
  collections:{Orders:{name:'orders',additionalProperties:true,
    properties:{tenant:property('S',{required:true}),order_no:property('N',{required:true}),buyer:property('S'),memo:{nullable:true}},
    indexes:{by_buyer:{method:'GlobalSecondaryIndex',keys:['buyer','order_no'],$ext:{Projection:{ProjectionType:'ALL'}}}},
    $ext:{BillingMode:'PAY_PER_REQUEST',KeySchema:[{AttributeName:'tenant',KeyType:'HASH'},{AttributeName:'order_no',KeyType:'RANGE'}]}
  }},
  components:identifiers,
  operations:{listOrders:read('#/collections/Orders',{
    language:'dynamodb',action:'Query',TableName:'orders',KeyConditionExpression:'#tenant = :tenant',
    ExpressionAttributeNames:{'#tenant':'tenant'},ExpressionAttributeValues:{':tenant':{S:runtime('listOrders','tenant')}},
    parameters:{tenant:'#/components/schemas/Identifier'}},'Items')}
})

const searchProperties={sku:property('keyword',{nullable:true}),title:property('text',{nullable:true}),
  category:property('keyword',{nullable:true}),price_cents:property('long',{nullable:true})}
for(const type of ['elasticsearch','opensearch']){
  write(type,'json','Strict product mapping, settings, a search alias and a typed HTTP search request.',{
    collections:{Products:{name:'products-v1',systemFields:{_id:{}},properties:searchProperties,
      $ext:{mappings:{dynamic:'strict'},settings:{number_of_shards:1,number_of_replicas:1}}
    }},
    extensions:{aliases:{LiveProducts:{name:'products',target:'#/collections/Products',
      $definition:{add:{index:'products-v1',alias:'products'}}}}},
    components:identifiers,
    operations:{byCategory:read('#/extensions/aliases/LiveProducts',{language:'http',method:'POST',path:'/products/_search',
      body:{query:{term:{category:runtime('byCategory','category')}},sort:[{price_cents:'asc'},{sku:'asc'}],size:25},
      parameters:{category:'#/components/schemas/Identifier'}},'hits.hits')}
  })
}
write('firestore','json','Orders in an existing Firestore project. The explicit composite index supports customer history. Field types describe the client contract.',{
  collections:{Orders:{name:'orders',additionalProperties:true,systemFields:{name:{}},
    properties:{customer:property('stringValue'),created:property('timestampValue'),paid:property('booleanValue')},
    indexes:{customer_history:{keys:['customer',{field:'created',direction:'desc'}],$ext:{queryScope:'COLLECTION'}}}
  }},
  components:identifiers,
  operations:{lookup:read('#/collections/Orders',http('lookup','/v1/projects/example-project/databases/(default)/documents/orders/{id}','id'),'fields','zeroOrOne')}
},{name:'(default)'})
write('firebase','json','Realtime Database orders keyed by push ID. Native rules require a matching authenticated owner and index the owner attribute.',{
  collections:{Orders:{name:'orders',additionalProperties:true,
    properties:{owner:property('string',{required:true}),paid:property('boolean')},
    description:'Declared client shape. The deployed rules below determine access and validation.'
  }},
  extensions:{ruleSets:{Orders:{target:'#/collections/Orders',$definition:{rules:{orders:{
    '.indexOn':['owner'],'$id':{'.read':'auth != null && data.child("owner").val() == auth.uid',
    '.write':'auth != null && (!data.exists() || data.child("owner").val() == auth.uid) && newData.child("owner").val() == auth.uid',
    '.validate':'newData.hasChildren(["owner"])'}}}}}}},
  components:identifiers,
  operations:{lookup:read('#/collections/Orders',http('lookup','/orders/{id}.json','id'),'json','zeroOrOne')}
})
write('cosmosdb','json','Order container with a tenant partition path, unique per-tenant reference and automatic item expiry.',{
  collections:{Orders:{name:'orders',additionalProperties:true,
    properties:{id:property('string',{required:true}),tenant:property('string'),reference:property('string'),total:property('number')},
    $ext:{partitionKey:{paths:['/tenant'],kind:'Hash',version:2},uniqueKeyPolicy:{uniqueKeys:[{paths:['/reference']}]},defaultTtl:604800}
  }},
  components:identifiers,
  operations:{byTenant:read('#/collections/Orders',{language:'cosmos-sql',statement:'SELECT c.id, c.reference, c.total FROM c WHERE c.tenant = @tenant',
    parameters:{'@tenant':'#/components/schemas/Identifier'}},'Documents')}
},{name:'sales'})
write('pocketbase','json','Base collection with text and number fields, authenticated read access and a unique SKU index.',{
  collections:{Products:{name:'products',systemFields:{id:{}},
    properties:{sku:property('text',{required:true}),price:property('number',{$ext:{min:0}})},
    indexes:{sku_unique:{keys:['sku'],unique:true}},
    $ext:{type:'base',listRule:'@request.auth.id != ""',viewRule:'@request.auth.id != ""',createRule:null,updateRule:null,deleteRule:null}
  }},
  components:identifiers,
  operations:{lookup:read('#/collections/Products',http('lookup','/api/collections/products/records/{id}','id'),'json','zeroOrOne')}
})
write('couchbase','sqlpp','Products in an existing bucket and scope with a SQL++ secondary index and parameterized lookup.',{
  collections:{Products:{name:'products',additionalProperties:true,properties:{sku:property('string'),category:property('string'),price:property('number')},
    indexes:{by_category:{keys:['category','price'],method:'gsi'}}}},
  components:identifiers,
  operations:{byCategory:read('#/collections/Products',{language:'sqlpp',statement:'SELECT p.sku, p.price FROM shop.inventory.products p WHERE p.category = $category ORDER BY p.price',
    parameters:{$category:'#/components/schemas/Identifier'}})}
},{name:'shop',defaultNamespace:'inventory'})
write('couchdb','json','Orders database with a Mango index and a JavaScript design document for totals by buyer.',{
  collections:{Orders:{name:'orders',additionalProperties:true,systemFields:{_id:{},_rev:{}},
    properties:{buyer:property('string'),amount:property('number')},indexes:{by_buyer:{method:'json',keys:['buyer']}}}},
  extensions:{designDocuments:{Totals:{target:'#/collections/Orders',name:'_design/totals',
    $definition:{language:'javascript',views:{by_buyer:{map:'function(doc) { if (doc.buyer && typeof doc.amount === "number") emit(doc.buyer, doc.amount); }',reduce:'_sum'}}}}}},
  components:identifiers,operations:{byBuyer:read('#/collections/Orders',{language:'http',method:'POST',path:'/orders/_find',
    parameters:{buyer:'#/components/schemas/Identifier'},body:{selector:{buyer:runtime('byBuyer','buyer')},limit:100}},'docs')}
},{name:'orders'})

write('cassandra','cql','Daily events with a composite partition, descending clustering time and provider-side default TTL. Requires the sales keyspace.',{
  tables:{Events:fixed('events',{
    tenant:property('text'),day:property('date'),ts:property('timestamp'),event_id:property('uuid'),
    message:property('text',{nullable:true}),labels:property('set<text>',{nullable:true})
  },{
    partitioning:{method:'hash',terms:[field('tenant'),field('day')]},
    layout:{clusterBy:[{field:'ts',direction:'desc'},{field:'event_id',direction:'asc'}]},
    $ext:'WITH default_time_to_live = 604800'
  })},
  operations:{recent:read('#/tables/Events',{language:'cql',statement:'SELECT ts,event_id,message FROM sales.events WHERE tenant = ? AND day = ? LIMIT 20',
    parameters:{1:'text',2:'date'}})}
},{defaultNamespace:'sales'})
write('hbase','hbase-shell','Order row keys and two versioned column families. The API reads one row and clears only the note qualifier in an isolated fixture.',{
  tables:{Orders:{name:'orders',additionalProperties:true,systemFields:{rowkey:property('bytes')},
    properties:{'info:note':property('bytes',{serialization:{encoding:'utf8'}}),'stats:count':property('bytes')},
    description:'Qualifiers are known application fields. Other cells may be present.'
  }},
  extensions:{columnFamilies:{
    Info:{name:'info',target:'#/tables/Orders',$definition:"{NAME => 'info', VERSIONS => 3}"},
    Stats:{name:'stats',target:'#/tables/Orders',$definition:"{NAME => 'stats', VERSIONS => 1, TTL => 86400}"}
  }},
  operations:{
    load:read('#/tables/Orders',{language:'hbase-shell',statement:"get 'orders', '42'"},'cells','zeroOrOne'),
    clearNote:{writes:['#/tables/Orders'],command:{language:'hbase-shell',statement:"deleteall 'orders', '42', 'info:note'"},
      effect:{mode:'delete',completion:'acknowledged'},result:{cardinality:'none',decode:'discardAfterSuccess'}}
  }
})
write('neo4j','cypher','An order graph with a directed purchase edge and label-specific uniqueness constraints. Labels describe an open model.',{
  graphs:{Sales:{nodes:['#/nodeTypes/Customer','#/nodeTypes/Order'],edges:['#/edgeTypes/Placed']}},
  nodeTypes:{
    Customer:{name:'Customer',additionalProperties:true,properties:{customerId:property('STRING'),displayName:property('STRING')},
      constraints:{unique:{customer_id:['customerId']}}},
    Order:{name:'Order',additionalProperties:true,properties:{orderId:property('STRING'),amount:property('INTEGER')},
      constraints:{unique:{order_id:['orderId']}}}
  },
  edgeTypes:{Placed:{name:'PLACED',from:['#/nodeTypes/Customer'],to:['#/nodeTypes/Order'],direction:'directed',properties:{at:property('ZONED DATETIME')}}},
  operations:{purchases:{reads:['#/nodeTypes/Customer','#/edgeTypes/Placed','#/nodeTypes/Order'],
    command:{language:'cypher',statement:'MATCH (:Customer {customerId: $buyer})-[r:PLACED]->(o:Order) RETURN o.orderId, o.amount, r.at ORDER BY r.at DESC',
      parameters:{$buyer:'STRING'}},result:{cardinality:'many',decode:'rows'}}}
})
write('datomic','edn','Native attribute schema transactions and a Datalog lookup using an identity attribute.',{
  extensions:{attributes:{
    OrderId:{name:':order/id',$definition:'{:db/ident :order/id :db/valueType :db.type/string :db/cardinality :db.cardinality/one :db/unique :db.unique/identity}'},
    Buyer:{name:':order/buyer',$definition:'{:db/ident :order/buyer :db/valueType :db.type/string :db/cardinality :db.cardinality/one :db/index true}'},
    Tags:{name:':order/tags',$definition:'{:db/ident :order/tags :db/valueType :db.type/keyword :db/cardinality :db.cardinality/many}'}
  }},
  operations:{byBuyer:{reads:['#/extensions/attributes/Buyer','#/extensions/attributes/OrderId'],
    command:{language:'datalog',statement:'[:find ?id :in $ ?buyer :where [?e :order/buyer ?buyer] [?e :order/id ?id]]',parameters:{'?buyer':':db.type/string'}},
    result:{cardinality:'many',decode:'tuples'}}}
})
write('qdrant','json','Three-dimensional demonstration embeddings, a named cosine vector and a keyword payload filter.',{
  collections:{Products:{name:'products',additionalProperties:true,properties:{sku:property('keyword'),category:property('keyword')},
    indexes:{category:{method:'keyword',keys:['category']}},
    $ext:{vectors:{description:{size:3,distance:'Cosine'}},on_disk_payload:true}
  }},
  components:{schemas:{Vector:{type:'array',minItems:3,maxItems:3,items:{type:'number'}}}},
  operations:{nearest:read('#/collections/Products',{language:'http',method:'POST',path:'/collections/products/points/query',
    body:{using:'description',query:runtime('nearest','vector'),limit:5,with_payload:true},
    parameters:{vector:'#/components/schemas/Vector'}},'result.points')}
})
write('milvus','json','Fixed Milvus fields, explicit identifier, float embeddings and an HNSW index with cosine distance.',{
  collections:{Products:{name:'products',properties:{
    id:property('Int64',{primaryKey:true}),title:property('VarChar',{$ext:{max_length:128}}),
    embedding:property('FloatVector',{$ext:{dim:3}})},
    indexes:{semantic:{method:'HNSW',keys:['embedding'],$ext:{metricType:'COSINE',params:{M:16,efConstruction:128}}}},
    $ext:{autoId:false,enableDynamicField:false}
  }},
  components:{schemas:{Vectors:{type:'array',minItems:1,items:{type:'array',minItems:3,maxItems:3,items:{type:'number'}}}}},
  operations:{nearest:read('#/collections/Products',{language:'http',method:'POST',path:'/v2/vectordb/entities/search',
    body:{collectionName:'products',annsField:'embedding',data:runtime('nearest','vectors'),outputFields:['title'],limit:5},
    parameters:{vectors:'#/components/schemas/Vectors'}},'data')}
})
write('influxdb','sql','InfluxDB 3 Core sensor readings with a site tag and two independent fields. The point command is a fixed fixture.',{
  tables:{Sensors:{name:'sensors',additionalProperties:true,properties:{
    site:property('Dictionary(Int32, Utf8)',{$ext:{language:'line-protocol',expression:'tag'}}),
    temp:property('Float64',{nullable:true}),humidity:property('Float64',{nullable:true})},
    systemFields:{time:property('Timestamp(Nanosecond, None)')}}},
  operations:{
    recent:read('#/tables/Sensors',sql('SELECT time, temp, humidity FROM sensors WHERE site = $site ORDER BY time DESC LIMIT 10',{$site:'Utf8'})),
    ingest:{writes:['#/tables/Sensors'],command:{language:'line-protocol',statement:'sensors,site=ny temp=20.0,humidity=40.0 1735689600000000000'},
      effect:{mode:'insert',completion:'acknowledged'},result:{cardinality:'none',decode:'discardAfterSuccess'}}
  }
},{name:'telemetry'})
write('timescaledb','sql','Sensor series with a descending timestamp index, a one-day range dimension and an interval rollup. Requires installed TimescaleDB with by_range support.',{
  tables:{Readings:fixed('readings',{sensor:property('text'),observed:property('timestamptz'),reading:property('double precision')},
    {constraints:{primaryKey:['sensor','observed']},indexes:{latest:{keys:['sensor',{field:'observed',direction:'desc'}]}}})},
  extensions:{hypertables:{Series:{target:'#/tables/Readings',
    $definition:"SELECT create_hypertable('public.readings', by_range('observed', INTERVAL '1 day'), create_default_indexes => FALSE)"}}},
  views:{Hourly:fixed('hourly',{sensor:property('text'),bucket:property('timestamptz'),mean:property('double precision',{nullable:true})},
    {$query:"SELECT sensor, time_bucket(INTERVAL '1 hour', observed) AS bucket, avg(reading) AS mean FROM public.readings GROUP BY sensor, bucket",
      dependsOn:['#/tables/Readings','#/extensions/hypertables/Series']})},
  operations:{history:read('#/views/Hourly',sql('SELECT bucket, mean FROM public.hourly WHERE sensor = $1 ORDER BY bucket DESC LIMIT 24',{$1:'text'}))}
},{defaultNamespace:'public'})

assert.equal(Object.keys(notes).length,37)

const rows=profiles.map((id,i)=>`| [${inventory[i].name}](${id}/schema.dbapi.yaml) | ${notes[id]} | [Reference](${inventory[i].source}) |`)
const readme=path.join(examples,'README.md')
const workflows=profiles.filter(id=>fs.existsSync(path.join(examples,id,'orders.dbapi.yaml'))).sort().map(id=>{
  const dir=path.join(examples,id)
  const d=expand(YAML.parse(fs.readFileSync(path.join(dir,'orders.dbapi.yaml'),'utf8')))
  const properties=Object.values(d.tables??d.collections??d.keyPatterns)[0].properties
  const buyer=(properties.buyer??properties.BUYER).type
  const setup=fs.existsSync(path.join(dir,'setup.sql'))?'setup.sql':'setup.yaml'
  const engine={postgresql:'PGlite',sqlite:'SQLite',supabase:'PGlite (SQL only)'}[id]??'—'
  const name=inventory[profiles.indexOf(id)].name
  for(const file of ['workflow.yaml',setup])assert(fs.existsSync(path.join(dir,file)))
  return `| ${name} | ${buyer?'`'+buyer+'`':'Undeclared'} | [DBAPI](${id}/orders.dbapi.yaml) | [Test](${id}/workflow.yaml) | [Setup](${id}/${setup}) | ${engine} |`
})
fs.writeFileSync(readme,`# DBAPI 0.1 examples

Each schema describes a bounded application. Use the linked engine reference for additional requirements and provider versions. The files cover all 37 profiles in the [inventory](../analytics/inventory.json). The scenarios illustrate selected capabilities of each provider. A valid declaration alone cannot certify that its vendor commands run on an installed database.

## Detailed schema examples

| Database | Application | Engine reference |
|---|---|---|
${rows.join('\n')}

## Orders workflows

Each workflow writes an order and reads it back using the [command parameter keys](../SPEC.md#command-parameters). Start with [PostgreSQL](postgresql/orders.dbapi.yaml) for JSONB validation or compare SQLite with its [multi-file equivalent](split/dbapi.yaml).

Run \`node tools/verify.cjs\` from the package root to check references, bindings and fixtures. The execution column identifies local engines exercised by this verifier. The remaining workflows have fixture checks only.

| Provider | Buyer field type | Declaration | Workflow | Setup | Execution |
|---|---|---|---|---|---|
${workflows.join('\n')}

## Reading the declarations

- Named objects use their physical identifier as the key. Compare \`orders\` in [PostgreSQL](postgresql/orders.dbapi.yaml) with \`ORDERS\` in [Oracle](oracle/orders.dbapi.yaml). Operations and shared schemas keep their application names.
- Expand compact declarations before following pointers. For example, \`id: bigint\` expands to \`id: {type: bigint}\`. An open contract uses \`additionalProperties: true\`. The default is closed.
- Read \`propertyOrder\`, index keys, primary keys and unique fields as local names. Composite foreign keys pair each local field with a global target in order. A pointer to a check can address a declaration such as \`#/tables/orders/constraints/checks/payload_check\`.
- Read \`default\` as data. Expressions such as \`$default\` and \`$where\` inherit \`database.language\` unless they supply their own \`language\` and \`expression\`. Inspect \`$ext\` for local clauses and \`extensions.<kind>.<key>.$definition\` for independent resources. Compare [Redis Search](redis/search.dbapi.yaml) and [SQL Server temporal history](sqlserver/temporal.dbapi.yaml).
- Use each command parameter key exactly as shown in the corresponding workflow. For example, PostgreSQL binds \`$1\`, ClickHouse binds \`{order_id:String}\` and SQLite uses \`"1"\` for its first positional placeholder. Arguments are required unless optional or defaulted.
- BigQuery declares an informational primary key. ClickHouse uses a sorting key. Both lookups allow multiple rows.
- DynamoDB declares only the key in AttributeDefinitions. The string encoding of buyer and state belongs to the application. Redis also describes an application contract over stored bytes.
- Supabase enables row security. The local workflow uses the table owner and does not exercise hosted user policies.

Run \`npm run build:examples\` from the package root to regenerate the two [specification examples](../SPEC.md#complete-examples) and the other 35 profile schemas. The Orders workflows and setup files are maintained separately.
`)

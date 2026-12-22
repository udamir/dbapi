import assert from 'node:assert/strict'
import {profiles,projectDbApi} from './reader.mjs'
const docs=profiles()
assert.equal(Object.values(docs).filter(([row])=>row.family==='Detailed schemas'&&row.source==='schema.dbapi.yaml').length,37)
assert(Object.values(docs).flat().every(row=>row.doc.raw.dbapi==='0.1.0'))
assert.equal(Object.keys(docs).filter(id=>id.endsWith('-orders')).length,14)
for(const [id,rows] of Object.entries(docs)){
  for(const {doc,entry} of rows){
    assert(Object.keys(doc.projection.$defs).length,id)
    if(entry)assert(Object.hasOwn(doc.projection.$defs,entry),id)
  }
  if(rows.length===2)assert.notDeepEqual(rows[0].doc.projection,rows[1].doc.projection,id)
}
const defs=id=>docs[id][0].doc.projection.$defs
const orders=defs('postgresql')['tables.id-sales-orders']
assert.equal(orders.properties.id.dbPrimaryKey,true)
assert.equal(orders.properties.id.dbColumnType,'bigint')
assert.equal(orders.properties.state.dbColumnType,'order_state')
assert.equal(orders.properties.total.dbColumnType,'numeric(12,2)')
assert.deepEqual(orders.properties['customer_5Fid'].dbColumnLinks,['customers.id'])
assert.equal(orders.properties.payload.$ref,'#/$defs/schemas.key-Payload')
assert.equal(orders.properties.state.dbColumnDetails.some(d=>d.tuple==='["new","paid"]'),true)
assert.equal(defs('split-orders')['operations.key-findOrder'].properties['1'].dbColumnType,'string')
assert.equal(defs('clickhouse')['materializedViews.key-totals'].properties['@Depends On.tables.key-events']?.$ref??defs('clickhouse')['materializedViews.key-totals'].properties['@Depends on.tables.key-events']?.$ref,'#/$defs/tables.key-events')
const doc=structuredClone(docs.postgresql[0].doc.raw)
const t=doc.tables.orders
t.properties.note.default=false
t.properties.note.required=true
const note=projectDbApi(doc).$defs['tables.id-sales-orders'].properties['@id.order-comment']
assert(note.dbColumnDetails.some(d=>d.label==='Default'&&d.value==='false'))
assert(note.dbColumnDetails.some(d=>d.label==='Nullable'&&d.value==='true'))
t.properties.customer_id.foreignKeys.customer_fk.references='#/tables/Missing/properties/id'
assert.throws(()=>projectDbApi(doc),/Unresolved/)
assert.throws(()=>projectDbApi({dbapi:'unsupported'}),/0[.]1[.]0/)
import {createRequire} from 'node:module'
const YAML=createRequire(import.meta.url)('yaml')
const authored=YAML.parse(docs.postgresql[0].yaml)
assert.deepEqual(Object.keys(authored.tables.orders.properties.customer_id.foreignKeys),['customer_fk'])
assert.deepEqual(projectDbApi(authored),projectDbApi(docs.postgresql[0].doc.raw))
assert(!JSON.stringify(orders.dbRules).includes('customer_fk'))
assert(orders.properties.customer_5Fid.dbColumnDetails.some(d=>d.label==='Delete'&&d.value==='CASCADE'))
assert(orders.properties.payload.dbColumnDetails.some(d=>d.label==='Check payload_object'))
const composite=projectDbApi({dbapi:'0.1.0',database:{type:'postgresql'},tables:{
  Customers:{properties:{tenant:{type:'int'},id:{type:'int'}}},
  Orders:{properties:{
    tenant:{type:'int',foreignKeys:{fk:{references:[{tenant:'#/tables/Customers/properties/tenant'},{buyer:'#/tables/Customers/properties/id'}]}}},
    buyer:{type:'int'}
  }}
}}).$defs['tables.key-Orders']
assert.deepEqual(composite.properties.tenant.dbColumnLinks,['Customers.tenant'])
assert.deepEqual(composite.properties.buyer.dbColumnLinks,['Customers.id'])
const attached=structuredClone(authored)
attached.extensions={securityLabels:{PrivateTotal:{
 target:'#/tables/orders/properties/total',
 $definition:"SECURITY LABEL ON COLUMN sales.orders.total IS 'private'"
}}}
const label=Object.values(projectDbApi(attached).$defs).find(d=>d.dbTitle==='PrivateTotal')
assert(label.dbRules.some(r=>r.label==='Target'&&r.value==='#/tables/orders/properties/total'))
assert(label.dbRules.some(r=>r.value==='#/extensions/securityLabels/PrivateTotal'))
const implicit=projectDbApi({dbapi:'0.1.0',database:{type:'postgresql'},tables:{
  Customers:{constraints:{primaryKey:['tenant','id']},properties:{id:{type:'int'},tenant:{type:'int'}}},
  Orders:{properties:{
    tenant:{type:'int',foreignKeys:{Customers:{references:'#/tables/Customers',fields:['tenant','buyer']}}},
    buyer:{type:'int',unique:[true,{deferrable:true}]},
    metadata:{type:'jsonb',properties:{buyer:{type:'text'}}}
  }}
}}).$defs['tables.key-Orders']
assert.deepEqual(implicit.properties.tenant.dbColumnLinks,['Customers.tenant'])
assert.deepEqual(implicit.properties.buyer.dbColumnLinks,['Customers.id'])
assert.equal(implicit.properties.metadata.properties.buyer.dbColumnLinks,undefined)
assert.equal(implicit.properties.buyer.dbColumnDetails.filter(d=>d.label==='Unique').length,2)
const mixed=structuredClone(docs.postgresql[0].doc.raw)
const table=mixed.tables.orders
table.constraints.unique.covering={fields:['total'],include:['state']}
table.constraints.checks.min_amount={$check:'total >= 0',fields:['total']}
table.indexes.discount={$keys:{language:'sql',expression:['discount','lower(reference)']},$where:'discount > 0'}
const result=projectDbApi(mixed).$defs['tables.id-sales-orders']
assert(result.properties.total.dbColumnDetails.some(d=>d.label==='Check min_amount'))
assert(result.dbRules.some(d=>d.label==='Unique covering'))
assert.equal(result.dbRules.find(d=>d.label==='Index discount').tuple,'["discount","lower(reference)"]')
assert(result.properties.created_5Fat.dbColumnDetails.some(d=>d.value==='CURRENT_TIMESTAMP'))
const ext=structuredClone(docs.postgresql[0].doc.raw)
ext.tables.orders.properties.total.type='./types.yaml#/domains/Money'
const money={name:'money_value',type:'numeric(19,4)'}
const projected=projectDbApi(ext,p=>{assert.equal(p,'./types.yaml#/domains/Money');return money})
const external=projected.$defs['tables.id-sales-orders'].properties.total
assert.equal(external.dbColumnType,'money_value')
assert.equal(projected.$defs[external.$ref.slice(8)].dbKind,'DOMAIN')
ext.tables.orders.properties.total.nativeType='numeric'
assert.throws(()=>projectDbApi(ext),/Use type/)
for(const provider of ['postgresql','clickhouse'])for(const kind of ['flyway','liquibase','catalog']){
 const items=docs[provider+'-'+kind]
 assert.equal(items.length,kind==='catalog'?1:2)
 for(const item of items)assert.equal(item.doc.raw.dbapi,'0.1.0')
}
const compactDoc={
 dbapi:'0.1.0',database:'postgresql',enums:{status:['new','paid']},
 tables:{orders:{properties:{state:'#/enums/status',id:'int'},
    indexes:{state_idx:['state']},checks:['id > 0']}},
 functions:{subtotal:{parameters:{b:'numeric',a:'numeric'},parameterOrder:['a','b'],returns:'numeric',$body:'SELECT a+b'}}
}
const short=projectDbApi(compactDoc).$defs
const explicit=structuredClone(compactDoc)
explicit.tables.orders.additionalProperties=false
explicit.tables.orders.name='orders'
explicit.enums.status={enum:['new','paid']}
explicit.tables.orders.properties.id={type:'int'}
assert.deepEqual(projectDbApi(explicit).$defs,short)
assert.equal(short['tables.key-orders'].properties.state.dbColumnType,'status')
assert.equal(short['tables.key-orders'].dbRules.find(r=>r.label==='Index state_idx').tuple,'["state"]')
assert.deepEqual(Object.keys(short['functions.key-subtotal'].properties),['Parameter.a','Parameter.b'])
assert.equal(short['tables.key-orders'].dbRules.find(r=>r.label==='Check').tuple,'["id > 0"]')
assert.equal(orders.properties.tax.dbColumnDetails.some(d=>d.label==='Computed'&&d.value==='total * 0.20'),true)
assert(orders.dbRules.some(d=>d.tuple==='["payload jsonb_path_ops"]'))
const synonym=Object.values(defs('oracle-orders')).find(x=>x.dbKind==='SYNONYM')
assert(synonym.dbRules.some(r=>r.value==='#/extensions/synonyms/ORDER_LOOKUP'))
assert(synonym.dbRules.some(r=>r.value.includes('CREATE SYNONYM')))
console.log('DBAPI 0.1.0 projection, constraint placement and type checks passed')

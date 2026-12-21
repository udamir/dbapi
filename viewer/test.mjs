import assert from 'node:assert/strict'
import {profiles,projectDbApi} from './reader.mjs'
const docs=profiles()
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
assert.equal(defs('split-orders')['operations.key-findOrder'].properties.order_5Fid.dbColumnType,'string')
assert.equal(defs('clickhouse')['materializedViews.key-Totals'].properties['@Depends On.tables.key-Events']?.$ref??defs('clickhouse')['materializedViews.key-Totals'].properties['@Depends on.tables.key-Events']?.$ref,'#/$defs/tables.key-Events')
const doc=structuredClone(docs.postgresql[0].doc.raw)
const t=doc.tables.Orders
t.properties.note.default={literal:false}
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
assert.deepEqual(Object.keys(authored.tables.Orders.properties.customer_id.foreignKeys),['customer_fk'])
assert.deepEqual(projectDbApi(authored),projectDbApi(docs.postgresql[0].doc.raw))
assert(!JSON.stringify(orders.dbRules).includes('customer_fk'))
assert(orders.properties.customer_5Fid.dbColumnDetails.some(d=>d.label==='Delete'&&d.value==='CASCADE'))
assert(orders.properties.payload.dbColumnDetails.some(d=>d.label==='Check payload_object'))
const composite=projectDbApi({dbapi:'0.1.0',database:{type:'postgresql'},tables:{
  Customers:{properties:{tenant:{type:'int'},id:{type:'int'}}},
  Orders:{properties:{
    tenant:{type:'int',foreignKeys:{fk:{references:'#/tables/Customers/properties/tenant'}}},
    buyer:{type:'int',foreignKeys:{fk:{references:'#/tables/Customers/properties/id'}}}
  }}
}}).$defs['tables.key-Orders']
assert.deepEqual(composite.properties.tenant.dbColumnLinks,['Customers.tenant'])
assert.deepEqual(composite.properties.buyer.dbColumnLinks,['Customers.id'])
const attached=structuredClone(authored)
attached.extensions={securityLabels:{PrivateTotal:{
 target:'#/tables/Orders/properties/total',language:'sql',
 value:"SECURITY LABEL ON COLUMN sales.orders.total IS 'private'"
}}}
const label=Object.values(projectDbApi(attached).$defs).find(d=>d.dbTitle==='PrivateTotal')
assert(label.dbRules.some(r=>r.label==='Target'&&r.value==='#/tables/Orders/properties/total'))
assert(label.dbRules.some(r=>r.value==='#/extensions/securityLabels/PrivateTotal'))
const mixed=structuredClone(authored)
const table=mixed.tables.Orders
table.properties.total.constraints={positive:{kind:'check',expression:'total > 0'},amount_uniq:{kind:'unique'},amount_nn:{kind:'notNull'}}
const prefix='#/tables/Orders/properties/'
table.constraints={
  composite:{kind:'unique',fields:[prefix+'customer_id',prefix+'total']},
  covering:{kind:'unique',fields:[prefix+'total'],include:[prefix+'state']},
  uncertain:{kind:'check',expression:'1=1'}
}
const result=projectDbApi(mixed).$defs['tables.id-sales-orders']
for(const name of ['positive','amount_nn','amount_uniq']){
  assert(JSON.stringify(result.properties.total.dbColumnDetails).includes(name))
  assert(!JSON.stringify(result.dbRules).includes(name))
}
for(const name of ['composite','covering','uncertain'])assert(JSON.stringify(result.dbRules).includes(name))
table.constraints.positive={kind:'check',expression:'1=1'}
assert.throws(()=>projectDbApi(mixed),/Duplicate/)
const ext=structuredClone(authored)
ext.tables.Orders.properties.total.type='./types.yaml#/domains/Money'
const money={name:'money_value',type:'numeric(19,4)'}
const projected=projectDbApi(ext,p=>{assert.equal(p,'./types.yaml#/domains/Money');return money})
const external=projected.$defs['tables.id-sales-orders'].properties.total
assert.equal(external.dbColumnType,'money_value')
assert.equal(projected.$defs[external.$ref.slice(8)].dbKind,'DOMAIN')
ext.tables.Orders.properties.total.nativeType='numeric'
assert.throws(()=>projectDbApi(ext),/Use type/)
for(const provider of ['postgresql','clickhouse'])for(const kind of ['flyway','liquibase','catalog']){
 const items=docs[provider+'-'+kind]
 assert.equal(items.length,kind==='catalog'?1:2)
 for(const item of items)assert.equal(item.doc.raw.dbapi,'0.1.0')
}
const synonym=Object.values(defs('oracle-orders')).find(x=>x.dbKind==='SYNONYM')
assert(synonym.dbRules.some(r=>r.value==='#/extensions/synonyms/OrderLookup'))
assert(synonym.dbRules.some(r=>r.value.includes('CREATE SYNONYM')))
console.log('DBAPI 0.1.0 projection, constraint placement and type checks passed')

// Build the 0.1.0 Orders examples from the preserved Option B fixtures.
const fs=require('node:fs'),path=require('node:path'),Y=require('yaml')
const {validate,resolve}=require('../analytics/option-b/validate.cjs')
const assert=require('node:assert/strict')
const source=path.join(__dirname,'../analytics/option-b/examples')
const {escape}=require('./references.cjs')
const {compact}=require('./flags.cjs')
function pointer(s){
 assert(s.startsWith('#/'),'Expected global URI fragment')
 return s
}
function bindInputs(v,base){
 if(typeof v==='string'&&v.startsWith('$inputs.'))
   return base+v.slice(8).split('.').map(escape).join('/')
 if(Array.isArray(v))return v.map(x=>bindInputs(x,base))
 if(v&&typeof v==='object')return Object.fromEntries(Object.entries(v).map(([k,x])=>[k,bindInputs(x,base)]))
 return v
}
for(const id of fs.readdirSync(source).filter(n=>!n.startsWith('.')&&n!=='split').sort()){
 const dir=path.join(__dirname,'../examples',id)
 const read=f=>Y.parse(fs.readFileSync(path.join(source,id,f),'utf8'))
 const out=(f,d)=>fs.writeFileSync(path.join(dir,f),Y.stringify(d,{lineWidth:110,aliasDuplicateObjects:false,compat:'yaml-1.1'}))
 fs.mkdirSync(dir,{recursive:true})
 const d=read('orders.dbapi.yaml')
 validate(d)
 d.dbapi='0.1.0'
 d.coverage={status:'partial',scope:'orders',visibility:'application'}
 d.info.title='Orders ('+id+')'
 const group=['tables','collections','keyPatterns'].find(g=>d[g])
 const root='#/'+group+'/Orders',entity=d[group].Orders
 const field=name=>root+'/properties/'+escape(name)
 for(const p of Object.values(entity.properties))if(p.document){
   const {validation,$ref}=p.document
   validation.via=validation.via.map(n=>root+'/constraints/'+escape(n))
   p.document={schema:pointer($ref),validation}
 }
 for(const k of Object.values(entity.keys)){
   if(k.source==='system'){
     entity.systemFields={_id:{}}
   }
   const members=k.source==='system'?'systemFields':k.source==='parameters'?'parameters':'properties'
   k.fields=k.fields.map(n=>root+'/'+members+'/'+escape(n))
   if(k.partition)k.partition=k.partition.map(field)
   delete k.source
 }
 for(const c of Object.values(entity.constraints||{}))if(c.fields)c.fields=c.fields.map(field)
 for(const ix of Object.values(entity.indexes||{}))for(const k of ix.keys)k.field=field(k.field)
 // SQL column order comes from the CREATE statement, independent of map order.
 const byId=entity.keys.ById
 if(group==='tables'){
   const ddl=fs.readFileSync(path.join(source,id,'setup.sql'),'utf8')
   const columns=[...ddl.matchAll(/^  (\w+)\s+/gm)].map(m=>m[1]).filter(n=>Object.hasOwn(entity.properties,n))
   assert.deepEqual(columns.slice().sort(),Object.keys(entity.properties).sort())
   entity.propertyOrder=columns.map(field)
   for(const con of Object.values(entity.constraints)){
     if(con.validation.mode==='native'){
       con.validation.enforcement=id==='clickhouse'?'newWritesOnly':'enabled'
     }else if(con.validation.mode==='informational'){
       con.validation.enforcement='disabled'
     }
   }
   if(entity.constraints.Primary)byId.validation.via=[root+'/constraints/Primary']
 }
 if(id==='postgresql'||id==='supabase'){
   d.namespaces={sales:{name:'sales'}}
   if(id==='supabase'){
     entity.rowSecurity={mode:'enabled'}
     delete entity.options
   }
 }
 if(id==='oracle'){
   for(const [key,p] of Object.entries(entity.properties))p.name=key.toUpperCase()
   for(const c of Object.values(entity.constraints))c.name=c.name.toUpperCase()
 }
 if(id==='mysql'||id==='mariadb'){
   entity.options.charset='utf8mb4'
   entity.constraints.Primary.name='PRIMARY'
 }
 if(id==='clickhouse'){
   entity.layout={orderBy:[{field:field('order_id')}],primaryKey:[{field:field('order_id')}]}
   delete entity.options.orderBy
 }
 if(id==='mongodb'){
   // The BSON validator and the operation's JSON Schema have different scopes.
   const value=entity.validation.expression
   delete entity.validation
   entity.constraints={Validator:{kind:'native',validation:{mode:'native',enforcement:'enabled'},
     extension:{language:'json',value}}}
   byId.validation.via=[root+'/indexes/ById']
 }
 if(id==='dynamodb'){
   const [key]=byId.partition
   entity.partitioning={method:'hash',terms:[{field:key}]}
   delete byId.partition
   for(const name of ['buyer','state']){
     // The wire codec is specified by the application, not AttributeDefinitions.
     const p=entity.properties[name]
     delete p.nativeType
     p.serialization={encoding:'S'}
   }
   entity.extension={language:'json',value:read('setup.yaml')}
 }
 if(id==='elasticsearch'){
   entity.extension={language:'json',value:read('setup.yaml').body}
 }
 if(id==='redis'){
   entity.parameters.order_id.type='bytes'
   entity.parameters.order_id.required=true
   entity.parameters.order_id.serialization={encoding:'utf8'}
   delete entity.validation
   entity.description='Application-defined UTF-8 hash fields. Redis stores bytes and permits missing fields.'
 }
 for(const p of Object.values(entity.properties)){
   if(p.nativeType)p.type=p.nativeType
   else {assert.equal(id,'dynamodb');delete p.type}
   delete p.nativeType
   delete p.length
 }
 for(const [name,op] of Object.entries(d.operations)){
   const base='#/runtime/operations/'+escape(name)+'/parameters/'
   const bindings=v=>bindInputs(v,base)
   for(const k of ['reads','writes'])if(op[k])op[k]=op[k].map(pointer)
   const input=resolve(d,op.inputs.$ref)
   delete op.inputs
   if(op.result.schema)op.result.schema=pointer(op.result.schema.$ref)
   const c=op.command
   // Keep the public field constraints even when the storage type is more permissive.
   const slots=c.parameters||[]
   c.parameters=Object.fromEntries(Object.entries(input.properties).map(([key,schema])=>{
     assert.deepEqual(schema,d.components.schemas.Order.properties[key])
     const param={schema:'#/components/schemas/Order/properties/'+escape(key),required:input.required.includes(key)}
     if(c.statement){
       const index=slots.findIndex(s=>s.value==='$inputs.'+key)
       assert(index>=0,'Missing SQL binding for '+key)
       param.slot=slots[index].slot
       if(param.slot==='?'&&slots.length>1)param.position=index+1
     }
     return [key,param]
   }))
   if(c.language==='resp')c.argv=c.argv.map(x=>x.key?{key:pointer(x.key),parameters:{order_id:base+'order_id'}}:bindings(x))
   if(c.language==='http')c.pathParameters={order_id:base+'order_id'}
   for(const k of ['body','command','Item','Key'])if(c[k])c[k]=bindings(c[k])
 }
 delete d.components.schemas.Lookup
 // These known fixture predicates apply only to the indicated property.
 if(group==='tables'){
   for(const [key,name] of Object.entries({Primary:'order_id',State:'state',PayloadCheck:'payload'})){
     const c=entity.constraints[key]
     if(!c)continue
     if(c.fields)assert.deepEqual(c.fields,[field(name)])
     delete c.fields
     ;(entity.properties[name].constraints??={})[key]=c
     delete entity.constraints[key]
   }
   if(!Object.keys(entity.constraints).length)delete entity.constraints
 }
 const workflow=read('workflow.yaml')
 for(const step of workflow.steps)step.call='#/operations/'+escape(step.call)
 // Convert only the known fixture dialects. Stop on unrecognized settings.
 const sql=value=>({language:'sql',value})
 const opt=entity.options
 if(opt){
   if(['mysql','mariadb'].includes(id)){
     assert.deepEqual(opt,{engine:'InnoDB',collation:'utf8mb4_bin',charset:'utf8mb4'})
     entity.extension=sql('ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin')
   }else if(id==='sqlite'){
     assert.deepEqual(opt,{strict:true})
     entity.extension=sql('STRICT')
   }else if(id==='clickhouse'){
     assert.deepEqual(opt,{engine:'MergeTree'})
     entity.extension=sql('ENGINE = MergeTree')
   }else if(id==='mongodb'){
     const {validationLevel,validationAction}=read('setup.yaml').commands[0]
     assert.deepEqual(opt,{validationLevel,validationAction})
     entity.extension={language:'json',value:{validationLevel,validationAction}}
   }else if(id==='elasticsearch')assert.deepEqual(opt,{dynamic:entity.extension.value.mappings.dynamic})
   else if(id==='dynamodb')assert.deepEqual(opt,{billingMode:entity.extension.value.BillingMode})
   else throw Error('Unmapped options '+id)
   delete entity.options
 }
 for(const index of Object.values(entity.indexes||{}))for(const term of index.keys||[]){
   if(!term.options)continue
   assert.deepEqual(term.options,{opclass:'jsonb_path_ops'})
   term.extension=sql(term.options.opclass)
   delete term.options
 }
 if(id==='oracle')d.extensions={synonyms:{OrderLookup:{name:'ORDER_LOOKUP',dependsOn:[root],...sql('CREATE SYNONYM SALES.ORDER_LOOKUP FOR SALES.ORDERS')}}}
 out('orders.dbapi.yaml',compact(d))
 out('workflow.yaml',workflow)
 if(id==='sqlite'){
   // Same API in separate files. The parameter schema is shared by external URI.
   const split=path.join(__dirname,'../examples/split')
   fs.mkdirSync(path.join(split,'operations'),{recursive:true})
   const entry=compact(d)
   for(const [name,op] of Object.entries(entry.operations)){
     op.command.parameters.order_id.schema='./shared.yaml#/components/schemas/OrderId'
     const filename='./operations/'+name+'.yaml'
     fs.writeFileSync(path.join(split,filename),Y.stringify(op))
     entry.operations[name]={include:filename}
   }
   fs.writeFileSync(path.join(split,'shared.yaml'),Y.stringify({components:{schemas:{OrderId:d.components.schemas.Order.properties.order_id}}}))
   fs.writeFileSync(path.join(split,'dbapi.yaml'),Y.stringify(entry))
 }
 for(const f of fs.readdirSync(path.join(source,id)).filter(n=>n.startsWith('setup.')||n==='source.txt'))
   fs.copyFileSync(path.join(source,id,f),path.join(dir,f))
 if(id==='oracle')fs.appendFileSync(path.join(dir,'setup.sql'), '\n'+d.extensions.synonyms.OrderLookup.value+';\n')
}
// Publish the two self-contained schema examples exactly as shown in SPEC.md.
const spec=fs.readFileSync(path.join(__dirname,'../SPEC.md'),'utf8')
const examples=spec.split('## Complete examples\n')[1].split('## Conformance\n')[0]
const blocks=[...examples.matchAll(/```yaml\n([\s\S]*?)```/g)]
assert.equal(blocks.length,2)
for(const [,yaml] of blocks){
 const {database,dbapi}=Y.parse(yaml)
 assert.equal(dbapi,'0.1.0')
 assert(['postgresql','clickhouse'].includes(database.type))
 fs.writeFileSync(path.join(__dirname,'../examples',database.type,'schema.dbapi.yaml'),yaml)
}

// SQL generation for the bounded sales profile. Accepts DBAPI only, no migration sources.
const {resolve,escape,load,normalizeConstraints}=require('../../../tools/references.cjs')
const assert=require('node:assert/strict')
const {isDeepStrictEqual:same}=require('node:util')
const fs=require('node:fs'),path=require('node:path')
const omit=(obj,...keys)=>Object.fromEntries(Object.entries(obj).filter(([k])=>!keys.includes(k)))
function ident(n){
  assert.match(n,/^[a-z_][a-z0-9_]*$/,'Unsupported identifier')
  return '"'+n+'"'
}
function expr(x){
  assert(typeof x==='string' && x.trim() && !/;|--|\/\*/.test(x),'Expected one trusted native expression')
  return x
}
const quote=s=>"'"+s.replaceAll("'","''")+"'"
function supported(o,keys){
 const extras=Object.keys(omit(o,...keys.split(' ')))
 assert(!extras.length,'Unmodeled fields: '+extras.join(', '))
}
function generate(d,previous){
 d=normalizeConstraints(d)
 if(previous)previous=normalizeConstraints(previous)
 assert.equal(d.dbapi,'0.4.0')
 assert(['clickhouse','postgresql'].includes(d.database.type))
 assert.equal(d.database.defaultNamespace,'sales')
 supported(d,'dbapi info database namespaces enums tables views materializedViews')
 assert.deepEqual(d.namespaces,{sales:{name:'sales'}})
 const pg=d.database.type==='postgresql'
 const table=k=>'sales.'+ident(k)
 const lines=[],views=[],reviews=[]
 const field=(k,ref)=>{
   const key=ref.split('/').pop()
   assert.equal(ref,'#/tables/'+escape(k)+'/properties/'+key)
   assert(resolve(d,ref))
   return ident(key)
 }
 function column(n,p){
   supported(p,'type generation default nullable')
   assert(typeof p.type==='string' && p.type.trim(),'Missing native type')
   let native=p.type
   if(native.includes('#/')){
     assert(pg && /^#\/enums\/[a-z_][a-z0-9_]*$/.test(native),'Expected local enum pointer in sales profile')
     const target=resolve(d,native)
     assert.equal(target.name,native.split('/').pop())
     native='sales.'+target.name
   }
   let sql=ident(n)+' '+expr(native)
   assert(!(p.generation&&p.default))
   if(p.default)sql+=' DEFAULT '+expr(p.default.expression)
   const g=p.generation
   if(g?.kind==='identity'){
     assert(pg && ['always','byDefault'].includes(g.mode))
     for(const key of ['start','increment','min','max','cache'])assert.match(g[key],/^-?\d+$/)
     sql+=' GENERATED '+(g.mode==='always'?'ALWAYS':'BY DEFAULT')+' AS IDENTITY (SEQUENCE NAME '+table(g.name)+
       ' START WITH '+g.start+' INCREMENT BY '+g.increment+' MINVALUE '+g.min+' MAXVALUE '+g.max+
       ' CACHE '+g.cache+(g.cycle?' CYCLE':' NO CYCLE')+')'
   }else if(g){
     assert.equal(g.kind,'computed')
     assert.equal(g.mode,'stored')
     sql+=pg?' GENERATED ALWAYS AS ('+expr(g.expression)+') STORED':' MATERIALIZED '+expr(g.expression)
   }
   if(pg&&!p.nullable)sql+=' NOT NULL'
   if(!pg)assert.equal(!!p.nullable,native.startsWith('Nullable('))
   return sql
 }
 function constraint(k,n,c){
   const lead='CONSTRAINT '+ident(n)+' '
   assert(c.validation.mode==='native' && c.validation.state!=='unvalidated')
   if(c.kind==='check')return lead+'CHECK ('+expr(c.expression)+')'
   assert(pg)
   const local=' ('+c.fields.map(p=>field(k,p)).join(', ')+')'
   const timing=c.deferrable?' DEFERRABLE INITIALLY '+expr(c.initially):''
   if(c.kind==='primaryKey')return lead+'PRIMARY KEY'+local+timing
   assert.equal(c.kind,'foreignKey')
   const target=resolve(d,c.references.table).name
   return lead+'FOREIGN KEY'+local+' REFERENCES '+table(target)+' ('+c.references.fields.map(p=>field(target,p)).join(', ')+') MATCH '+expr(c.match)+' ON UPDATE '+expr(c.onUpdate)+' ON DELETE '+expr(c.onDelete)+timing
 }
 function index(k,n,i){
   supported(i,'method unique keys where include nullsNotDistinct')
   const keys=i.keys.map(term=>{
     supported(term,'field expression options direction nulls')
     assert(!!term.field!==!!term.expression)
     let s=term.field?field(k,term.field):'('+expr(term.expression)+')'
     if(term.options?.opclass)s+=' '+ident(term.options.opclass)
     if(term.direction)s+=' '+expr(term.direction)
     if(term.nulls)s+=' NULLS '+expr(term.nulls)
     return s
   })
   return 'CREATE '+(i.unique?'UNIQUE ':'')+'INDEX '+ident(n)+' ON '+table(k)+' USING '+ident(i.method)+' ('+keys.join(', ')+')'+
     (i.include?' INCLUDE ('+i.include.map(p=>field(k,p)).join(', ')+')':'')+(i.nullsNotDistinct?' NULLS NOT DISTINCT':'')+(i.where?' WHERE '+expr(i.where):'')
 }
 function storage(k,t){
   assert.equal(t.options.engine,'MergeTree')
   const terms=ts=>'('+ts.map(term=>field(k,term.field)).join(', ')+')'
   let tail=' ENGINE = MergeTree'
   if(t.partitioning)tail+=' PARTITION BY '+expr(t.partitioning.expression)
   if(!same(t.layout.primaryKey,t.layout.orderBy))tail+=' PRIMARY KEY '+terms(t.layout.primaryKey)
   tail+=' ORDER BY '+terms(t.layout.orderBy)
   if(t.lifecycle){
     assert.deepEqual(Object.keys(t.lifecycle),['expiry'])
     assert.equal(t.lifecycle.expiry.action,'delete')
     tail+=' TTL '+expr(t.lifecycle.expiry.expression)
   }
   if(t.native){assert.equal(t.native.clause,'settings');tail+=' SETTINGS '+expr(t.native.text)}
   return tail
 }
 if(!previous){
   lines.push(pg?'CREATE SCHEMA sales':'CREATE DATABASE sales')
   for(const [k,e] of Object.entries(d.enums||{})){
     assert(pg)
     lines.push('CREATE TYPE '+table(k)+' AS ENUM ('+e.order.map(p=>quote(resolve(d,p).value)).join(', ')+')')
   }
 }else{
   assert.deepEqual(omit(previous,'info','tables','views','materializedViews'),omit(d,'info','tables','views','materializedViews'))
   assert.deepEqual(Object.keys(previous.tables).sort(),Object.keys(d.tables).sort(),'Table additions or drops outside delta profile')
   for(const g of ['views','materializedViews'])for(const [k,v] of Object.entries(previous[g]||{}))
     assert.deepEqual(d[g]?.[k],v,'Modified or removed views require review')
 }
 const fks=[],indexes=[]
 for(const [k,t] of Object.entries(d.tables)){
   supported(t,'name shape properties propertyOrder keys constraints indexes owner actions layout partitioning lifecycle options native')
   assert.equal(k,t.name)
   assert(!t.actions?.length)
   if(pg)assert.equal(t.owner.principal,'postgres')
   assert.deepEqual(t.propertyOrder.slice().sort(),Object.keys(t.properties).map(n=>'#/tables/'+escape(k)+'/properties/'+escape(n)).sort())
   const order=t.propertyOrder.map(p=>p.split('/').pop())
   const a=previous?.tables[k]
   if(!a){
     const members=order.map(n=>column(n,t.properties[n]))
     for(const [n,c] of Object.entries(t.constraints||{})){
       const sql=constraint(k,n,c)
       if(c.kind==='foreignKey')fks.push('ALTER TABLE '+table(k)+' ADD '+sql)
       else members.push(sql)
     }
     if(!pg)for(const [n,i] of Object.entries(t.indexes||{})){
       assert.equal(i.purpose,'skipping')
       assert.equal(i.keys.length,1)
       members.push('INDEX '+ident(n)+' '+expr(i.keys[0].expression)+' TYPE '+expr(i.method)+' GRANULARITY '+Number(i.options.granularity))
     }
     lines.push('CREATE TABLE '+table(k)+' (\n  '+members.join(',\n  ')+'\n)'+(pg?'':storage(k,t)))
   }else{
     // A check's optional dependency list is metadata. Its native expression owns the DDL.
     const fixed=x=>{
       const copy=omit(x,'propertyOrder','properties','indexes')
       if(copy.constraints)copy.constraints=Object.fromEntries(Object.entries(copy.constraints)
         .map(([n,c])=>[n,c.kind==='check'?omit(c,'fields'):c]))
       return copy
     }
     assert.deepEqual(fixed(a),fixed(t),'Unsupported table change')
     const added=order.filter(n=>!Object.hasOwn(a.properties,n))
     const removed=Object.keys(a.properties).filter(n=>!Object.hasOwn(t.properties,n))
     const renamed=new Map()
     for(const n of removed){
       const hits=added.filter(m=>same(a.properties[n],t.properties[m]))
       assert(hits.length===1&&removed.filter(m=>same(a.properties[m],a.properties[n])).length===1,'Drop or ambiguous rename blocked')
       renamed.set(n,hits[0])
       lines.push('ALTER TABLE '+table(k)+' RENAME COLUMN '+ident(n)+' TO '+ident(hits[0]))
       reviews.push({kind:'inferred rename',table:k,from:n,to:hits[0],basis:'unique identical definition'})
     }
     const expected=a.propertyOrder.map(p=>p.split('/').pop()).map(n=>renamed.get(n)||n)
     for(const n of order)if(!expected.includes(n)){
       const p=t.properties[n]
       assert(p.nullable||p.default,'Missing backfill policy')
       lines.push('ALTER TABLE '+table(k)+' ADD COLUMN '+column(n,p))
       expected.push(n)
     }else if(a.properties[n])assert.deepEqual(a.properties[n],t.properties[n],'Column alteration outside profile')
     assert.deepEqual(expected,order,'Reordering blocked')
     for(const [n,i] of Object.entries(a.indexes||{}))assert.deepEqual(i,t.indexes?.[n],'Index drop or modification blocked')
     if(!pg)assert.deepEqual(a.indexes,t.indexes)
   }
   if(pg)for(const [n,i] of Object.entries(t.indexes||{}))if(!a?.indexes?.[n])indexes.push(index(k,n,i))
 }
 lines.push(...fks,...indexes)
 for(const group of ['materializedViews','views'])for(const [k,v] of Object.entries(d[group]||{})){
   assert.equal(v.name,k)
   for(const p of v.dependsOn){assert(p.startsWith('#/tables/'));resolve(d,p)}
   const query=expr(v.query.trim().replace(/;$/,''))
   if(group==='views' && !previous?.views?.[k])views.push('CREATE OR REPLACE VIEW '+table(k)+' AS '+query)
   else if(group==='materializedViews'&&!previous?.[group]?.[k]){
     assert(!pg&&v.materialization.refresh==='onInsert'&&v.materialization.storage.mode==='owned')
     const native=v.materialization.storage.native
     assert.equal(native.clause,'engine')
     lines.push('CREATE MATERIALIZED VIEW '+table(k)+' ENGINE = '+expr(native.text)+' AS '+query)
     reviews.push({kind:'historical coverage',view:k,message:'No old rows are populated by this DDL.'})
   }
 }
 const files={}
 if(lines.length)files[previous?'V2__upgrade.sql':'V1__schema.sql']=lines.join(';\n\n')+';\n'
 if(views.length)files['R__views.sql']=views.join(';\n\n')+';\n'
 return {files,reviews}
}
function save(folder,files){
 fs.mkdirSync(folder,{recursive:true})
 for(const [name,sql] of Object.entries(files))fs.writeFileSync(path.join(folder,name),sql,{flag:'wx'})
}
if(require.main===module){
 const [target,out,base]=process.argv.slice(2)
 assert(target&&out,'Usage: node generate.cjs head.yaml empty-output-directory [v1.yaml]')
 assert(!fs.existsSync(out)||!fs.readdirSync(out).length,'Use an empty output directory')
 const read=f=>load(f).document
 const {files,reviews}=generate(read(target),base&&read(base))
 save(out,files)
 console.log(JSON.stringify({files:Object.keys(files),reviews},null,2))
}
module.exports={generate,save}

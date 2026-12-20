const fs=require('node:fs'),assert=require('node:assert/strict'),Y=require('yaml')
const {inspect}=require('../../../tools/native.cjs'),{resolve,normalizeConstraints}=require('../../../tools/references.cjs')
const {generate}=require('../../../poc/flyway/generate.cjs')
const {compact}=require('../../../tools/flags.cjs')
const doc={dbapi:'0.5.0',database:{type:'postgresql'},tables:{T:{properties:{a:{type:'int'},b:{type:'int'}}}}}
function check(d){inspect(d,{lookup:p=>resolve(d,p)})}
const e={language:'sql',value:'x'},results={}
function record(k,fn){try{fn(); results[k]='accepted'}catch(err){results[k]=err.message.split('\n')[0]}}
const label=target=>check({...doc,extensions:{securityLabels:{A:{...e,target}}}})
record('valid target',()=>label('#/tables/T/properties/a'))
record('missing target',()=>label('#/tables/U'))
record('map as target',()=>label('#/tables/T/properties'))
record('nested extensions',()=>check({...doc,tables:{T:{extensions:{labels:{A:e}}}}}))
record('C04',()=>check({dbapi:doc.dbapi,keyPatterns:{Orders:{},Invoices:{}},extensions:{searchIndexes:{IX:{language:'redis',value:'FT.CREATE ix ON HASH PREFIX 2 order: invoice: SCHEMA amount NUMERIC',dependsOn:['#/keyPatterns/Orders','#/keyPatterns/Invoices']}}}}))
record('C05',()=>normalizeConstraints({dbapi:doc.dbapi,database:{type:'sqlite'},tables:{T:{properties:{k:{type:'TEXT',nullable:true,constraints:{pk:{kind:'primaryKey'}}}}}}}))
const c=structuredClone(doc)
c.tables.T.properties.a.constraints={valid:{kind:'check',expression:'a<b'}}
record('C39',()=>normalizeConstraints(c))
for(const provider of ['postgresql','clickhouse']){
 const d=Y.parse(fs.readFileSync(__dirname+'/../../../examples/'+provider+'/schema.dbapi.yaml','utf8'))
 record(provider+' Flyway',()=>generate(d))
}
for(const v of [null,'',false,0,[],{include:'x',extensions:{},nullable:false}]){
 const d=structuredClone(doc)
 d.tables.T.properties.a.extension={language:'json',value:v}
 check(d)
 assert.deepEqual(Y.parse(Y.stringify(compact(normalizeConstraints(d)))),d)
}
assert.match(results.C39,/owner constraint/)
assert.match(results['map as target'],/declaration target/)
for(const k of ['C04','C05','valid target','postgresql Flyway','clickhouse Flyway'])assert.equal(results[k],'accepted')
results.C25='6 literal round trips passed'
const old=require('../remediation/register.json')
const kinds={4:'searchIndexes',9:'synonyms',10:'columnMasks',11:'tableMacros',12:'aliases',15:'apiExposures',17:'dynamicTables',20:'functionLibraries',23:'rulesets',27:'designDocuments',33:'aliases'}
const paths={1:'tables.*',2:'materializedViews.*',5:'tables.*',6:'tables.*.properties.*',7:'tables.*',8:'tables.*',13:'tables.*.indexes.*',14:'tables.*',19:'views.*',22:'collections.*.indexes.*',24:'collections.*',25:'collections.*',26:'collections.*.indexes.*',30:'nodeTypes.*.constraints.*',31:'types.*.properties.*',32:'collections.*',34:'collections.*',35:'collections.*',37:'materializedViews.*',42:'tables.*.constraints.*',48:'collections.*.indexes.*',49:'tables.*',51:'tables.*',52:'tables.*.constraints.*'}
const notes={3:'Keep the key array ordered',4:'Standalone index accepts multiple dependencies',5:'Nullable TEXT rowid key accepted. STRICT and WITHOUT ROWID remain guarded',7:'Shared temporal mode available',8:'Period and history links validated structurally',10:'Target the property and capture activation separately',12:'Verify external class availability',15:'Service configuration must be supplied',16:'Check informational mode and enforcement',18:'Use identity mode',21:'Require an external contract for non-key fields',23:'Keep the whole inherited ruleset',25:'Literal test passed, API behavior untested',28:'Check partition and clustering order',29:'Keep qualifier sets open',33:'Test read filter and write routing separately',36:'Require observed property order',38:'Physical key name and included fields survived replay',39:'Parser rejects a cross-column check on one property',40:'Pending state rejected before SQL generation',41:'Named column and quoted literal default reproduced',42:'Only customer_id cleared. Tenant 2 preserved',43:'Unknown and false cannot share the same meaning',44:'Exercise policies with separate roles',45:'LowCardinality nullable wrapper accepted',46:'Unknown settings language rejected',47:'Historical population needs independent evidence',49:'Retain untyped SQLite DDL',50:'Keep index predicate'}
const cases=old.cases.sort((a,b)=>a.id.localeCompare(b.id)).map(a=>{
 const i=+a.id.slice(1)
 const status=a.category==='Control'?'Control':i===47?'Outside schema':[4,5,38,39,40,41,42,45,46].includes(i)?'Regression tested':[7,8].includes(i)?'Temporal':kinds[i]?'Root entity':paths[i]?'Inline DSL':[21,29,36,43].includes(i)?'Evidence':'Tooling'
 return {id:a.id,db:a.db,title:a.title,severity:a.severity,status,path:i===5?'tables.*.properties.*.constraints.*':i===42?'tables.*.constraints.*.deleteFields':[7,8].includes(i)?'tables.*.temporal':kinds[i]?'extensions.'+kinds[i]+'.*':paths[i]?paths[i]+'.extension':a.field.replace(' / objects',' / extensions'),review:notes[i]||a.why,acceptance:a.verify,source:a.url}
})
assert.equal(new Set(cases.map(a=>a.db)).size,37)
console.log(results,Object.fromEntries(Object.entries(Object.groupBy(cases,a=>a.status)).map(([k,v])=>[k,v.length])))
fs.writeFileSync(__dirname+'/cases.json',JSON.stringify({results,cases},null,2)+'\n')
fs.writeFileSync(__dirname+'/cases.md','# DBAPI 0.5.0 case review\n\n[Audit](README.md) · [Test criteria and sources](cases.json)\n\nPaths show suggested placement or the original audit subject. Group names are provider examples. Regression tested refers to bounded local checks in check.cjs and tools/regression05.cjs. Control retains its original classification.\n\n| ID | Provider | Risk | Case | Status | Path or subject | Finding |\n|---|---|---|---|---|---|---|\n'+cases.map(a=>[a.id,a.db,a.severity,a.title,a.status,'`'+a.path+'`',a.review].map(v=>String(v).replaceAll('|','&#124;')).join(' | ')).join('\n')+'\n')

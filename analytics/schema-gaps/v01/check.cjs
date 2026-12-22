const fs=require('node:fs'),assert=require('node:assert/strict'),Y=require('yaml')
const {inspect}=require('../../../tools/native.cjs'),{resolve}=require('../../../tools/references.cjs')
const {generate}=require('../../../poc/flyway/generate.cjs')
const {compact,expand}=require('../../../tools/compact.mjs')
const {validateDocument}=require('../../../lib/validate.cjs')
const doc={dbapi:'0.1.0',database:{type:'postgresql'},tables:{T:{properties:{a:{type:'int'},b:{type:'int'}}}}}
function check(d){inspect(d,{lookup:p=>resolve(d,p)})}
const e={$definition:'x'},results={}
function record(k,fn){try{fn(); results[k]='accepted'}catch(err){results[k]=err.message.split('\n')[0]}}
const label=target=>check({...doc,extensions:{securityLabels:{A:{...e,target}}}})
record('valid target',()=>label('#/tables/T/properties/a'))
record('missing target',()=>label('#/tables/U'))
record('map as target',()=>label('#/tables/T/properties'))
record('nested extensions',()=>check({...doc,tables:{T:{extensions:{labels:{A:e}}}}}))
record('C04',()=>check({dbapi:doc.dbapi,keyPatterns:{Orders:{},Invoices:{}},extensions:{searchIndexes:{ix:{$definition:{language:'redis',expression:'FT.CREATE ix ON HASH PREFIX 2 order: invoice: SCHEMA amount NUMERIC'},dependsOn:['#/keyPatterns/Orders','#/keyPatterns/Invoices']}}}}))
record('C05',()=>validateDocument({dbapi:doc.dbapi,database:'sqlite',tables:{T:{properties:{k:{type:'TEXT',nullable:true,primaryKey:true}}}}}))
const c=structuredClone(doc)
c.tables.T.properties.a.checks=['a<b']
record('C39',()=>require('../../../tools/profile.cjs').checkLocal(c.tables.T.properties.a.checks[0],'a'))
for(const provider of ['postgresql','clickhouse']){
 const d=Y.parse(fs.readFileSync(__dirname+'/../../../examples/'+provider+'/schema.dbapi.yaml','utf8'))
 record(provider+' Flyway',()=>generate(d))
}
for(const v of [null,'',false,0,[],{include:'x',extensions:{},nullable:false}]){
 const d=structuredClone(doc)
 d.tables.T.properties.a.$ext={language:'json',expression:v}
 check(d)
 assert.deepEqual(expand(Y.parse(Y.stringify(compact(d)))),d)
}
assert.match(results.C39,/owner constraint/)
assert.match(results['map as target'],/declaration target/)
for(const k of ['C04','C05','valid target','postgresql Flyway','clickhouse Flyway'])assert.equal(results[k],'accepted')
results.C25='6 literal round trips passed'
const audit=require('./cases.json')
assert.deepEqual(results,audit.results)
assert.equal(new Set(audit.cases.map(c=>c.db)).size,37)
console.log('Verified DBAPI coverage cases',audit.cases.length)

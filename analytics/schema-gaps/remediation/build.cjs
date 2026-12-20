const fs=require('node:fs'),assert=require('node:assert/strict')
process.chdir(__dirname)
const read=f=>fs.readFileSync(f,'utf8'),write=(f,v)=>fs.writeFileSync(f,v)
const lines=f=>read(f+'.txt').trim().split('\n').map(l=>l.split('|'))
const audit=require('../cases.json'),inventory=require('../../inventory.json').databases.map(d=>d.name)
const levels=['Critical','High','Moderate','Low','Control'],routes=['Common','Existing','Expression','Extension','Boundary']
const cases=lines('decisions').map(([id,severity,route,topic,why,fix],i)=>{
 assert.equal(id,'C'+String(i+1).padStart(2,'0'))
 const a=audit[i]
 assert.equal(a.category==='Control',severity==='Control')
 return {id,severity,route,topic,why,fix,...a}
})
const risks=lines('systemic').map(([id,severity,route,title,why,fix,verify])=>({id,severity,route,title,why,fix,verify}))
const rules=lines('work-rules').map(([id,severity,route,title,paths,why,fix,verify])=>({id,severity,route,title,paths:paths.split(';'),why,fix,verify}))
const pairs=require('./source.json').map(([field,db,representation,discovery,generation,loss,boundary],i)=>{
 const rr=rules.filter(r=>r.paths.includes(field))
 assert.equal(rr.length,1,field)
 assert(inventory.includes(db))
 assert.equal(discovery,'Not fit')
 const {id,severity,route}=rr[0]
 return {row:i+2,field,db,representation,discovery,generation,loss,boundary,rule:id,severity,route}
})
const sorted=items=>items.slice().sort((x,y)=>levels.indexOf(x.severity)-levels.indexOf(y.severity)||x.id.localeCompare(y.id))
const count=(items,key)=>items.reduce((a,x)=>({...a,[x[key]]:(a[x[key]]||0)+1}),{})
const gaps=cases.filter(x=>x.severity!=='Control')
assert.equal(cases.length,audit.length);assert.equal(gaps.length,46)
assert.deepEqual(new Set(cases.map(x=>x.db)),new Set(inventory))
assert.deepEqual(new Set(pairs.map(p=>p.db)),new Set(inventory))
assert.equal(pairs.length,551)
assert.deepEqual(new Set(pairs.map(p=>p.field)),new Set(rules.flatMap(r=>r.paths)))
for(const x of [...cases,...risks,...rules]){
 assert(levels.includes(x.severity)&&routes.includes(x.route))
 for(const k of ['id','title','fix','why','verify'])assert(x[k],x.id+' '+k)
}
assert.equal(new Set([...cases,...risks,...rules].map(x=>x.id)).size,75)
const counts={gaps:count(gaps,'severity'),routes:count(gaps,'route'),systemic:count(risks,'severity'),matrix:count(pairs,'severity'),generation:count(pairs,'generation')}
assert.deepEqual(counts.gaps,{Critical:6,High:31,Moderate:9})
assert.deepEqual(counts.routes,{Common:2,Extension:11,Expression:22,Existing:10,Boundary:1})
assert.deepEqual(counts.matrix,{High:235,Moderate:236,Low:80})
assert.deepEqual(counts.generation,{'Fit via extension':20,NA:520,'Not fit':9,'Fit native':2})
assert(pairs.every(p=>p.discovery==='Not fit'))
assert.deepEqual(count(pairs.filter(p=>p.generation==='Not fit'),'rule'),{W16:6,W17:3})
for(const x of gaps){
 if(x.route==='Expression') assert(x.fix.startsWith('Owner DSL · '))
 if(x.route==='Extension') assert(x.fix.startsWith('Extension DSL · '))
}
for(const topic of new Set(gaps.filter(x=>x.route==='Common').map(x=>x.topic))){
 assert(new Set(gaps.filter(x=>x.route==='Common'&&x.topic===topic).map(x=>x.db)).size>=2,topic)
}
console.log(counts)
const data={baseline:'0.4.0',counts,cases:sorted(cases),risks:sorted(risks),rules:sorted(rules),pairs}
write('register.json',JSON.stringify(data,null,2)+'\n')
let md='# Severity and fix register\n\n[Decision summary](README.md) · [Search all records](index.html) · [Machine-readable register](register.json)\n\nThe C numbers match the original audit. X entries describe shared risks and W entries address workbook rows. These three sets overlap. Tests describe acceptance criteria, not completed fixes.\n\n'
for(const [group,list] of [['Provider cases',data.cases],['Shared risks',data.risks],['Workbook rules',data.rules]]){
 md+='## '+group+'\n\n'
 for(const x of list){
  md+='### '+x.id+' '+(x.db?x.db+' — ':'')+x.title+'\n\n**'+x.severity+'** · '+x.route+'\n\n'
  if(x.db)md+='`'+x.field+'` · [Provider source]('+x.url+') · '+(x.probe?'Local observations '+x.probe:x.id==='C47'?'Previous Flyway run':'Documentation review')+'\n\n```text\n'+x.example+'\n```\n\n'
  if(x.paths)md+=pairs.filter(p=>p.rule===x.id).length+' workbook pairs across '+x.paths.map(p=>'`'+p+'`').join(', ')+'\n\n'
  md+=x.why+'\n\n**Proposal** — '+x.fix+'\n\n**Acceptance** — '+x.verify+'\n\n'
 }
}
write('register.md',md)
write('index.html',read('template.html').replace('/*DATA*/',()=>JSON.stringify(data).replaceAll('<','\\u003c')))

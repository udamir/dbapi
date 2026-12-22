// Compare two serializations of the same composed contract. Do not edit the inputs.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict')
const YAML=require('yaml')
const {validateFile,validateDocument}=require('../../lib/validate.cjs')
const {load}=require('../../tools/references.cjs')
const {expand,compact}=require('../../tools/compact.mjs')
const base=path.resolve(__dirname,'../..')

// Count differences in the actual transform. This observer implements no grammar.
function count(long,short,stats,field='',parent=''){
 const hit=k=>stats[k]=(stats[k]??0)+1
 if(typeof long!=='object'||long===null)return
 if(typeof short!=='object'||short===null||Array.isArray(long)!==Array.isArray(short)){
   const category=parent==='parameters'?'argument':
     ({properties:'type',systemFields:'type',indexes:'index',checks:'check',enums:'enum',terms:'term',orderBy:'term',clusterBy:'term',primaryKey:'term',shardBy:'term',memberships:'membership'})[parent]
   hit(category||field)
   return
 }
 for(const [key,value] of Object.entries(long)){
   if(Object.hasOwn(short,key))count(value,short[key],stats,key,field)
   else if(key==='materialization'){
     hit('materialization')
     if(value.storage)count(value.storage,short.storage,stats,'storage')
   }else throw Error('Unaccounted change '+field+'/'+key)
 }
}
const composition={}
const files=fs.globSync(['examples/**/*dbapi.yaml','poc/flyway/results/*/*.dbapi.yaml',
 'poc/liquibase/generated/*.dbapi.yaml','poc/liquibase/reverse/versions/*.yaml',
 'poc/liquibase/reverse/generated/*.reconstructed.yaml','poc/operations/examples/*.dbapi.yaml'],{cwd:base}).sort()
const render=v=>YAML.stringify(v,{lineWidth:100,aliasDuplicateObjects:false})
const rows=[],total={},runs=[]
for(const file of files){
 const filename=path.join(base,file)
 validateFile(filename)
 const original=load(filename).document,counts={}
 if(file.endsWith('/schema.dbapi.yaml'))for(const group of ['tables','collections','views','operations','functions','materializedViews'])
   composition[group]=(composition[group]??0)+Object.keys(original[group]??{}).length
 const abbreviated=compact(original)
 const expanded=expand(YAML.parse(render(abbreviated)))
 count(original,abbreviated,counts)
 assert.deepEqual(compact(expanded),abbreviated,file)
 assert.deepEqual(expanded,original,file)
 if(file==='examples/split/dbapi.yaml'){
   const dir=fs.mkdtempSync(path.join(require('node:os').tmpdir(),'dbapi-pilot-'))
   try{
     fs.copyFileSync(path.join(base,'examples/split/shared.yaml'),path.join(dir,'shared.yaml'))
     fs.writeFileSync(path.join(dir,'expanded.yaml'),render(expanded))
     validateFile(path.join(dir,'expanded.yaml'))
     fs.writeFileSync(path.join(dir,'compact.yaml'),render(abbreviated))
     validateFile(path.join(dir,'compact.yaml'))
   }finally{fs.rmSync(dir,{recursive:true,force:true})}
 }else {validateDocument(expanded);validateDocument(abbreviated)}
 assert.deepEqual(YAML.parse(render(abbreviated)),abbreviated,file)
 const sizes=[original,abbreviated].map(v=>Buffer.byteLength(render(v)))
 const kind=file.endsWith('/schema.dbapi.yaml')?'Profiles':file.startsWith('examples/')?'Other examples':file.includes('operations/')?'Writers':'Catalog snapshots'
 const r=total[kind]??={docs:0,changed:0,bytes:0,short:0,stats:{}}
 r.docs++;r.changed+=Number(Object.keys(counts).length>0);r.bytes+=sizes[0];r.short+=sizes[1]
 for(const [k,n] of Object.entries(counts))r.stats[k]=(r.stats[k]??0)+n
 rows.push('| ['+file+'](../../'+file+') | '+sizes.join(' | ')+' | '+(sizes[0]-sizes[1])+' | '+Object.entries(counts).map(([k,n])=>k+' × '+n).join(', ')+' |')
 runs.push(file)
}
assert.equal(total.Profiles.docs,37)
assert.equal(total['Catalog snapshots'].docs,12)

const summary=Object.entries(total).map(([kind,t])=>'| '+[kind,t.docs,t.changed,t.bytes,t.short,(100*(1-t.short/t.bytes)).toFixed(1)+'%',Object.entries(t.stats).map(([k,n])=>k+' × '+n).join(', ')].join(' | ')+' |')
const expandedBytes=Object.values(total).reduce((sum,r)=>sum+r.bytes,0)
const compactBytes=Object.values(total).reduce((sum,r)=>sum+r.short,0)
const format=n=>n.toLocaleString('en-US')
const guide=path.join(__dirname,'README.md')
const description=fs.readFileSync(guide,'utf8')
const sizes=Object.entries(total).map(([key,t])=>{
 const name=({Profiles:'Profile examples','Other examples':'Workflow and other examples',Writers:'Writer examples'})[key]??key
 return '| '+[name,t.changed+' / '+t.docs,format(t.bytes),format(t.short),(100*(1-t.short/t.bytes)).toFixed(1)+'%'].join(' | ')+' |'
}).join('\n')
const substitutions=Object.values(total.Profiles.stats).reduce((a,b)=>a+b,0)
const updated=description.replace(/\| Profile examples \|[\s\S]*?\| Writer examples \|[^\n]*/,sizes)
 .replace(/Across [\d,]+ files the two forms differ by .*?\*\*\./,'Across '+runs.length+' files the two forms differ by **'+format(expandedBytes-compactBytes)+' bytes ('+(100*(1-compactBytes/expandedBytes)).toFixed(1)+'%)**.')
 .replace(/Type-only properties account for .*?profiles\. Other savings include .*?checks\./,'Type-only properties account for **'+total.Profiles.stats.type+' of '+substitutions+' substitutions** across the 37 profiles. Other savings include '+total.Profiles.stats.term+' ordered terms, '+total.Profiles.stats.index+' simple indexes and '+total.Profiles.stats.check+' unnamed checks.')
if(updated!==description)fs.writeFileSync(guide,updated)

fs.writeFileSync(path.join(__dirname,'measurements.md'),[
 '# DBAPI 0.1 compact declarations','',
 'All '+runs.length+' composed documents passed validation and expanded to identical declaration trees after compact serialization. Together they occupy '+format(expandedBytes)+' bytes expanded and '+format(compactBytes)+' bytes compact, a difference of '+format(expandedBytes-compactBytes)+' bytes ('+(100*(1-compactBytes/expandedBytes)).toFixed(1)+'%). These figures compare two supported forms of the same declarations, including files already written in compact form.','',
 '| Set | Documents | Changed | Expanded bytes | Compact bytes | Saved | Substitutions |','|---|---:|---:|---:|---:|---:|---|',...summary,'',
 'The profiles contain '+Object.entries(composition).map(([k,n])=>n+' '+(k==='materializedViews'?'materialized view':k.replace(/s$/,''))+(n===1?'':'s')).join(', ')+'. Snapshot versions are related, so their counts are shown separately.','',
 '## Method','',
 'Run `node compatibility/simplification/pilot.cjs` from the package root. The script validates and composes each input, expands it, applies the [production compactor](../../tools/compact.mjs), serializes the result and expands the parsed YAML again. It checks equality with the initial expanded tree and verifies that a second compaction is identical. Both forms use the same 100-column YAML serializer. The split example uses a temporary copy of its shared schema for external pointer validation.','',
 'A substitution counts one declaration replaced with a shorter form. Moving refresh and storage out of materialization counts once, plus any nested storage simplifications. Changed counts documents with at least one substitution. The calculation excludes comments, include directives, input formatting and aliases. It measures serialized size, independent of engine compatibility or runtime verification.','',
 '## Per-document results','',
 '| Input | Expanded bytes | Compact bytes | Saved bytes | Substitutions |','|---|---:|---:|---:|---|',...rows,''
].join('\n'))
console.log(summary.join('\n'))

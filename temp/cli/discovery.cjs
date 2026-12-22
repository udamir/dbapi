const {compose}=require('../../packages/tools/src/internal/discovery.cjs')
const {load}=require('../../packages/tools/src/internal/references.cjs')
const {compact:short}=require('../../packages/tools/src/internal/compact.mjs')
const assert=require('node:assert/strict')
if(require.main===module){
 const fs=require('node:fs'),path=require('node:path')
 const [input,review,out,...supplied]=process.argv.slice(2)
 assert(input&&review&&out,'Usage: node temp/cli/discovery.cjs inventory.yaml approved.yaml new.yaml [verified-pointer ...]')
 const {document,lookup}=load(review)
 const result=compose(load(input).document,document,lookup,supplied)
 function externalRef(v){
  if(typeof v==='string')return /^[^#\s]+#\//.test(v)
  return !!v&&typeof v==='object'&&Object.values(v).some(externalRef)
 }
 if(externalRef(result.document))assert([input,review].every(f=>path.dirname(path.resolve(f))===path.dirname(path.resolve(out))),'Keep relative references beside both source documents')
 fs.writeFileSync(out,require('yaml').stringify(short(result.document)),{flag:'wx'})
 console.log('Restored',result.restored,'References checked',result.references,'Review evidence',result.verify)
}

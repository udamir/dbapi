const fs=require('node:fs'),assert=require('node:assert/strict')
process.chdir(__dirname)
const cases=require('./cases.json'),results=require('./results.json'),dbs=require('../inventory.json').databases.map(d=>d.name)
const yaml=require('yaml')
const snippets=yaml.parse(fs.readFileSync('examples.yaml','utf8'))
for(const text of Object.values(snippets))assert(yaml.parse(text))
const checks=new Map(results.map(x=>[x.id,x]))
const categories={Conflict:'Rule conflict',Tool:'Reader or generator',Ambiguous:'Ambiguous meaning',Native:'Vendor definition needed',External:'External evidence',Control:'Already supported'}
const esc=s=>String(s).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;')
const read=f=>fs.readFileSync(f,'utf8')
assert.equal(dbs.length,37)
assert.equal(cases.length,52)
assert.deepEqual(new Set(cases.map(c=>c.db)),new Set(dbs))
assert.deepEqual(new Set(cases.flatMap(c=>c.probe.split(' ').filter(Boolean))),new Set(checks.keys()))
const byCat=k=>cases.filter(c=>c.category===k)
let md='# Schema fidelity by provider\n\n[Audit and recommendations](README.md) · [Interactive report](report.html) · [Probe details](results.json)\n\nExamples include fragments and illustrative configurations. Tests are proposed unless linked to recorded evidence.\n\n'
for(const k of Object.keys(categories))md+='- '+k+' — '+categories[k]+' ('+byCat(k).length+')\n'
let cards=''
for(const db of dbs){
 md+='\n## '+db+'\n'
 for(const c of cases.filter(c=>c.db===db)){
  assert(c.category in categories&&new URL(c.url).protocol==='https:')
  const id='C'+String(cases.indexOf(c)+1).padStart(2,'0')
  const observed=c.probe?c.probe.split(' ').map(k=>checks.get(k)):[]
  const evidence=c.probe?'Local probes '+c.probe:c.title.startsWith('Creation time')?'Prior Flyway run':'Documentation review'
  md+='\n### '+id+' · '+c.title+'\n\n**'+c.category+'** · `'+c.field+'` · '+evidence+' · [Provider documentation]('+c.url+')\n\n```text\n'+c.example+'\n```\n\n'+c.loss+'\n\n**Preserve** — '+c.preserve+'\n\n**Check** — '+c.verify+'\n'
  if(snippets[id])md+='\n**DBAPI excerpt**\n\n```yaml\n'+snippets[id]+'```\n'
  cards+='<details class="case" id="'+id+'" data-db="'+esc(db)+'" data-cat="'+c.category+'" data-local="'+!!c.probe+'"><summary><span>'+esc(db)+'</span><b>'+esc(c.title)+'</b><small>'+esc(categories[c.category])+'</small></summary><section><div class="meta">'+id+' · '+esc(evidence)+' · <a href="'+esc(c.url)+'" target="_blank" rel="noopener">Provider documentation ↗</a></div><code>'+esc(c.field)+'</code><pre>'+esc(c.example)+'</pre><h4>What can go wrong</h4><p>'+esc(c.loss)+'</p><h4>What to preserve</h4><p>'+esc(c.preserve)+'</p>'+(snippets[id]?'<h4>DBAPI excerpt</h4><pre>'+esc(snippets[id])+'</pre>':'')+'<h4>Acceptance check</h4><p>'+esc(c.verify)+'</p>'+(observed.length?'<h4>Recorded evidence</h4><pre>'+esc(JSON.stringify(observed,null,2))+'</pre>':'')+'</section></details>'
 }
}
fs.writeFileSync('cases.md',md)
const inline=s=>esc(s).replace(/\[([^\]]+)\]\(([^)]+)\)/g,(_,label,url)=>url.startsWith('https://')?'<a href="'+url+'">'+label+'</a>':label).replace(/\*\*(.+?)\*\*/g,'<b>$1</b>').replace(/`([^`]+)`/g,'<code>$1</code>')
function article(src){
 return src.split(/\n\n/).map(x=>{
  if(x.startsWith('## '))return '<h2>'+esc(x.slice(3))+'</h2>'
  if(x.startsWith('```'))return '<pre>'+esc(x.split('\n').slice(1,-1).join('\n'))+'</pre>'
  if(x.startsWith('|'))return '<div class="scroll"><table>'+x.split('\n').filter((_,j)=>j!==1).map((r,j)=>'<tr>'+r.split('|').slice(1,-1).map(v=>'<td>'+inline(v.trim())+'</td>').join('')+'</tr>').join('')+'</table></div>'
  if(/^(- |1\. )/.test(x))return '<ul>'+x.split('\n').map(l=>'<li>'+inline(l.replace(/^(- |\d+\. )/,''))+'</li>').join('')+'</ul>'
  return '<p>'+inline(x)+'</p>'
 }).join('')
}
const raw=read('README.md')
const report=article(raw.slice(raw.indexOf('**The structured'),raw.indexOf('## Reproduction')).trim())
const options=values=>values.map(([k,v])=>'<option value="'+esc(k)+'">'+esc(v)+'</option>').join('')
const html=read('template.html').replace('<!--REPORT-->',()=>report).replace('<!--DB-->',()=>options(dbs.map(d=>[d,d]))).replace('<!--CATEGORY-->',()=>options(Object.entries(categories).map(([k,v])=>[k,v+' ('+byCat(k).length+')']))).replace('<!--CASES-->',()=>cards)
fs.writeFileSync('report.html',html)
console.log(dbs.length+' providers, '+cases.length+' cases, '+checks.size+' probe observations')

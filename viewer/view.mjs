import {createViewer} from 'api-doc-viewer'
import {compare} from 'api-smart-diff'
const el=id=>document.getElementById(id)
const data=JSON.parse(el('events').textContent)
const picker=el('provider')
const profile=new URLSearchParams(location.search).get('db')
const rows=Object.hasOwn(data,profile)?data[profile]:data.postgresql??Object.values(data)[0]
el('format').textContent=rows[0].legacy?'DBAPI · legacy':'DBAPI '+rows[0].doc.raw.dbapi
{
  const families=new Map()
  for(const [id,list] of Object.entries(data)){
    const {family,label}=list[0]
    if(!families.has(family)){
      const group=document.createElement('optgroup')
      group.label=family
      families.set(family,group)
      picker.append(group)
    }
    families.get(family).append(new Option(label,id,false,list===rows))
  }
  picker.onchange=()=>{location.href=location.pathname+'?db='+encodeURIComponent(picker.value)}
}
const latest=rows.at(-1)
if(!location.hash&&latest.entry)history.replaceState(null,'','#entry='+encodeURIComponent('$defs:'+latest.entry))
if(rows.length===1)for(const id of ['latest','compare','review'])el(id).hidden=true

function migrationHistory(rows){
  const versions=rows.map(({doc,author,comment,source},i)=>({
    id:doc.version,label:'v'+doc.version,date:'',author,
    message:comment||source,current:i===rows.length-1
  })).reverse()
  return {
    async list({cursor,limit=30,signal}){
      signal.throwIfAborted()
      const start=Number(cursor??0),end=start+limit
      return {versions:versions.slice(start,end),next:end<versions.length?String(end):undefined}
    },
    async read({version,signal}){
      signal.throwIfAborted()
      const row=rows.find(r=>r.doc.version===version)
      if(!row)throw Error('Missing revision '+version)
      return {document:row.doc.projection}
    }
  }
}
const viewer=createViewer(el('viewer'),{
  source:{document:latest.doc.projection},worker:false,history:migrationHistory(rows),
  showSchemas:true,showLinks:true,sidebarWidth:245,examples:'sidebar'
})
const row=id=>rows.find(r=>r.doc.version===id)??latest
const selected=()=>row(viewer.state().history?.version)
function refresh(){
  const target=selected(),index=rows.indexOf(target)
  const base=viewer.state().history?.from
  el('revision').textContent='v'+target.doc.version
  const coverage=target.doc.raw?.coverage
  el('coverage').hidden=!!target.legacy
  el('coverage').textContent=coverage?.status??'unknown'
  el('coverage').title='Inventory coverage'
  el('coverage').onclick=()=>show('Inventory coverage',JSON.stringify(coverage??{status:'unknown'},null,2),'coverage.json')
  el('compare').disabled=!index
  el('review').disabled=!index&&!base
}
viewer.on('history',refresh)
viewer.on('ready',refresh)
viewer.on('error',({message})=>{el('error').textContent=message})
el('latest').onclick=()=>viewer.closeHistory()
el('compare').onclick=()=>{
  const target=selected()
  viewer.openHistory({from:rows[rows.indexOf(target)-1].doc.version,version:target.doc.version})
}
function show(title,text,filename){
  el('heading').textContent=title
  el('body').textContent=text
  el('download').onclick=()=>{
    const a=document.createElement('a')
    a.href=URL.createObjectURL(new Blob([text],{type:'text/plain'}))
    a.download=filename
    a.click()
    setTimeout(()=>URL.revokeObjectURL(a.href),1000)
  }
  el('details').showModal()
}
el('snapshot').onclick=()=>show('DBAPI · '+selected().doc.version,selected().yaml,'schema.yaml')
el('review').onclick=()=>{
  const target=selected(),id=viewer.state().history?.from
  const base=id?row(id):rows[rows.indexOf(target)-1]
  const {diffs,errors}=compare(base.doc.raw,target.doc.raw)
  const changes=diffs.filter(d=>d.path.join('.')!==(target.legacy?'version':'info.version')).map(d=>
    d.path.join(' › ')+'   '+(JSON.stringify(d.before)??'∅')+' → '+(JSON.stringify(d.after)??'∅'))
  if(!target.legacy){
    const c=target.doc.raw.coverage,b=base.doc.raw.coverage
    const safe=c?.status==='complete'&&b?.status==='complete'&&c.scope===b.scope&&c.visibility===b.visibility
    changes.unshift(safe?'Complete only within '+c.scope+'. Review inferred renames.':'Incomplete or different scope. Absence does not establish removal.','')
  }
  show('DBAPI review · '+base.doc.version+' → '+target.doc.version,errors?.length?JSON.stringify(errors):changes.join('\n')||'No structural changes','review.txt')
}
refresh()

// Collapse referenced tables when opening a new entry in documentation mode.
viewer.on('navigate',({entry,mode,how})=>{
  if(!entry||how==='replace'||mode==='diff')return
  requestAnimationFrame(()=>requestAnimationFrame(()=>{
    if(el('viewer').querySelector('.lb-rop'))viewer.collapseAll()
  }))
})

// api-doc-viewer 0.4 toggles the disclosure triangle. Extend the hit target
// to the field name and the combined FK badge.
el('viewer').addEventListener('click',event=>{
  const sql=event.target.closest('.db-sql')
  if(sql){
    event.stopPropagation()
    show(sql.title,decodeURIComponent(sql.dataset.sql),sql.title+'.sql')
    return
  }
  const chip=event.target.closest('.lb-tk-e')
  const label=/^(FK|Relation) /.test(chip?.textContent)?chip:event.target.closest('.lb-tk-par')
  const row=label?.closest('[role="treeitem"][data-act="toggle"]')
  const toggle=row?.querySelector('.lb-nbc')
  if(!toggle||event.ctrlKey||event.metaKey||event.shiftKey)return
  event.stopPropagation()
  toggle.click()
},true)

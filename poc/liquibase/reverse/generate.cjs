// Plan a delta between two trusted, resolved Option D catalog exports.
// No SQL history, database connection or fixture data participates in planning.
const fs = require('node:fs')
const Y = require('yaml')
const {isDeepStrictEqual:eq} = require('node:util')
const {createHash} = require('node:crypto')
const {escape,resolve} = require('../../../tools/references.cjs')
const {compact} = require('../../../tools/flags.cjs')
const ptr=(...keys)=>'#/'+keys.map(escape).join('/')
const hash=x=>createHash('sha256').update(JSON.stringify(x)).digest('hex')
const omit=(o,keys)=>Object.fromEntries(Object.entries(o).filter(([k])=>!keys.includes(k)))
const union=(a={},b={})=>[...new Set([...Object.keys(a),...Object.keys(b)])].sort()
const sameShape=(a,b)=>eq(omit(a,['id','name']),omit(b,['id','name']))
function ident(s) {
  if(typeof s!=='string'||!s||s.includes('\0')) throw Error('Invalid identifier')
  return '"'+s.replaceAll('"','""')+'"'
}
function expr(s) {
  // A deliberately narrow input profile, not a SQL sandbox.
  if(typeof s!=='string'||!s.trim()||/;|--|\/\*/.test(s)) throw Error('Expected single native expression')
  return s
}
function plan(before,after,approvals=[]) {
  const a=compact(before), b=compact(after), db=b.database.type, pg=db==='postgresql'
  if(!['postgresql','clickhouse'].includes(db)||a.dbapi!=='0.5.0'||a.dbapi!==b.dbapi||
     !eq(a.database,b.database)||!b.database.defaultNamespace) throw Error('Incompatible dialect, scope or DBAPI version')
  for(const x of [a,b])if(require('../../../tools/validation.cjs').bindings(x,p=>resolve(x,p)).length)throw Error('External validation requires a separate verified writer migration')
  const schema=b.database.defaultNamespace
  const qualified=name=>ident(schema)+'.'+ident(name)
  const changes=[], blockers=[], notes=[]
  const block=(path,reason)=>blockers.push({path,reason})
  const note=(path,reason)=>notes.push({path,reason})
  const add=(path,kind,sql,details={})=>changes.push({path,kind,sql,...details})
  const modeled=['info','tables','views','materializedViews']
  for(const k of union(a,b)) if(!modeled.includes(k)&&!eq(a[k],b[k]))
    block(ptr(k),'Unsupported collection or contract change')
  for(const key of union(a.tables,b.tables)) {
    const t=a.tables?.[key], u=b.tables?.[key], path=ptr('tables',key)
    if(!t||!u){block(path,'Table creation, removal or move needs a separate plan');continue}
    const table=qualified(u.name||key)
    if(t.namespace||u.namespace){block(path,'Namespace override outside this profile');continue}
    const clean=x=>{
      const y=omit(x,['properties','indexes'])
      if(!pg&&y.extension?.language==='sql')delete y.extension
      return y
    }
    for(const k of union(clean(t),clean(u))) if(!eq(clean(t)[k],clean(u)[k]))
      block(path+'/'+escape(k),'Unsupported table change')
    const old=t.properties, next=u.properties
    for(const fields of [old,next]){
      const ids=Object.values(fields).map(c=>c.id).filter(Boolean)
      if(new Set(ids).size!==ids.length)block(path,'Duplicate column ID')
    }
    const removed=Object.keys(old).filter(k=>!Object.hasOwn(next,k))
    const added=Object.keys(next).filter(k=>!Object.hasOwn(old,k))
    const physical=(k,p)=>p.name||k
    const match=(x,y)=>(x.id||y.id)?!!x.id&&x.id===y.id:sameShape(x,y)
    const used=new Set()
    let renamed=false
    for(const k of Object.keys(old)) {
      const col=old[k], p=path+'/properties/'+escape(k)
      let dest=k
      if(!Object.hasOwn(next,k)) {
        const candidates=added.filter(n=>match(col,next[n]))
        if(!candidates.length)continue
        dest=candidates[0]
        if(candidates.length!==1||removed.filter(n=>match(old[n],next[dest])).length!==1){
          block(p,'Ambiguous rename. Supply stable IDs');continue
        }
        used.add(dest)
      }
      const target=next[dest]
      if(!sameShape(col,target)||col.id!==target.id){block(p,'Column alteration needs an explicit conversion and backfill policy');continue}
      const from=physical(k,col), to=physical(dest,target)
      if(from!==to) {
        if(!col.id&&k!==dest&&!approvals.includes(p+'->'+path+'/properties/'+escape(dest))){block(p,'Review inferred rename');continue}
        renamed=true
        add(p,'rename',`ALTER TABLE ${table} RENAME COLUMN ${ident(from)} TO ${ident(to)}`,
          {to:path+'/properties/'+escape(dest),basis:col.id?'stable ID':k===dest?'same key':'unique identical definition'})
      }
    }
    for(const k of removed.filter(k=>!added.some(n=>match(old[k],next[n])))){
      const p=path+'/properties/'+escape(k)
      if(!require('../../../tools/profile.cjs').comparable(a,b)||![schema,schema+'.'+(t.name||key)+'.properties'].includes(a.coverage.scope)){block(p,'Complete matching scope required');continue}
      if(!approvals.includes(p)){block(p,'Destructive drop requires a reviewed pointer');continue}
      add(p,'drop',`ALTER TABLE ${table} DROP COLUMN ${ident(physical(k,old[k]))}`,{irreversible:true})
    }
    for(const k of added.filter(k=>!used.has(k))){
      const c=next[k], p=path+'/properties/'+escape(k)
      if(!c.type||Object.keys(omit(c,['name','id','type','nullable','default'])).length||
         (c.default && (typeof c.default.expression!=='string'||Object.keys(c.default).length!==1))||
         (!pg&&!!c.nullable!==/^Nullable\(/.test(c.type))||(!c.nullable&&!c.default)){
        block(p,'Unsupported column or missing population policy');continue
      }
      const def=c.default?' DEFAULT '+expr(c.default.expression):''
      add(p,'add',`ALTER TABLE ${table} ADD COLUMN ${ident(physical(k,c))} ${expr(c.type)}${def}${pg&&!c.nullable?' NOT NULL':''}`)
    }
    if(!pg && !eq(t.extension,u.extension)) {
      if(!renamed&&!added.length&&!removed.length)block(path,'Unexplained native DDL change')
      else note(path,'Native CREATE changed. Verify TTL, settings and column order by replay.')
    }
    for(const n of union(t.indexes,u.indexes)){
      const i=u.indexes?.[n],p=path+'/indexes/'+escape(n)
      if(eq(t.indexes?.[n],i))continue
      if(!pg||t.indexes?.[n]||!i?.keys?.length){block(p,'Unsupported index operation');continue}
      if(Object.keys(omit(i,['name','id','method','keys','unique','where','extension'])).length||
         (i.extension&&i.extension.language!=='sql')||
         i.keys.some(term=>Object.keys(omit(term,['field','expression','extension'])).length||
           !!term.field===!!term.expression||(term.extension&&term.extension.language!=='sql'))){
        block(p,'Unsupported index term or option');continue
      }
      const keys=i.keys.map(term=>{
        let value
        if(term.field) {
          if(!term.field.startsWith(path+'/properties/')||term.field.split('/').length!==5)throw Error('Nonlocal index field')
          const column=resolve(b,term.field)
          value=ident(column.name||decodeURIComponent(term.field.split('/').pop()).replaceAll('~1','/').replaceAll('~0','~'))
        } else value='('+expr(term.expression)+')'
        return value+(term.extension?.value?' '+ident(term.extension.value):'')
      })
      add(p,'index',`CREATE ${i.unique?'UNIQUE ':''}INDEX ${ident(i.name||n)} ON ${table} USING ${ident(i.method||'btree')} (${keys.join(', ')})${i.where?' WHERE '+expr(i.where):''}`)
    }
  }
  for(const group of ['views','materializedViews'])for(const k of union(a[group],b[group])){
    const path=ptr(group,k),v=b[group]?.[k]
    if(eq(a[group]?.[k],v))continue
    if(a[group]?.[k]||!v||v.namespace||!v.query||!v.dependsOn?.length||
       v.dependsOn.some(p=>!p.startsWith('#/tables/')||!resolve(b,p))){
      block(path,'Only new views with table dependencies are supported');continue
    }
    if(v.actions?.length || Object.keys(omit(v,['name','id','query','dependsOn','properties','actions','shape','extension'])).length ||
      (v.extension&&v.extension.language!=='sql')){
      block(path,'Unsupported view metadata or enabled actions');continue
    }
    if(group==='views')add(path,'view',`CREATE VIEW ${qualified(v.name||k)} AS ${expr(v.query.trim().replace(/;$/,''))}`)
    else if(!pg && v.extension?.value?.startsWith('CREATE MATERIALIZED VIEW '+schema+'.'+(v.name||k)+' ') &&
            v.extension.value.endsWith(' AS '+v.query)){
      add(path,'materializedView',expr(v.extension.value),{nativeFallback:true})
      note(path,'No historical backfill inferred. Check pre-existing rows.')
    }else block(path,'Missing or inconsistent materialized view DDL')
  }
  const databaseChangeLog=changes.map(({sql,kind,path})=>({changeSet:{
    id:kind+'-'+hash([db,a.info.version,b.info.version,path,sql]).slice(0,16),author:'dbapi',dbms:db,
    ...(!pg?{runInTransaction:false}:{}),changes:[{sql:{splitStatements:false,sql}}]
  }}))
  return {db,from:a.info.version,to:b.info.version,changes,blockers,notes,
    changelog:blockers.length?null:{databaseChangeLog}}
}
module.exports={plan}
if(require.main===module){
  const [from,to,...drops]=process.argv.slice(2)
  if(!from||!to)throw Error('Usage: node generate.cjs before.yaml after.yaml [approved-drop-pointer ...]')
  const read=f=>Y.parse(fs.readFileSync(f,'utf8'))
  const {changelog,...report}=plan(read(from),read(to),drops)
  console.error(JSON.stringify(report,null,2))
  if(changelog)process.stdout.write(Y.stringify(changelog,{lineWidth:0}))
  else process.exitCode=2
}

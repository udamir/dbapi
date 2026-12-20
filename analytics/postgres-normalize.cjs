// Example provider for the PostgreSQL research catalog. Preserve the source verbatim.
const byKind = {
  scope: ['database','schema'],
  store: ['table','partition','foreignTable','materializedView','largeObjectFamily'],
  field: ['documentPath'],
  type: ['type','domain','collation','cast'],
  rule: ['constraint'],
  access: ['index','statistics','operatorClass','operatorFamily'],
  derived: ['view','materializedView'],
  call: ['function','procedure','aggregate','operator','cast','conversion','language','transform'],
  generator: ['sequence'],
  effect: ['trigger','eventTrigger','rule','channel','publication','subscription'],
  policy: ['role','membership','grant','defaultPrivileges','policy','securityLabel'],
  binding: ['extension','language','transform','foreignDataWrapper','foreignTable','server',
    'userMapping','publication','subscription','tablespace','roleSetting'],
  search: ['textSearchParser','textSearchTemplate','textSearchDictionary','textSearchConfiguration']
}

const collections = require('./postgres-collections.json')
const token = s => s.replaceAll('~','~0').replaceAll('/','~1')
function resolve(doc,pointer) {
  if (!pointer.startsWith('#/')) throw Error('Expected local pointer: '+pointer)
  return pointer.slice(2).split('/').reduce((obj,part)=>{
    const key=part.replaceAll('~1','/').replaceAll('~0','~')
    if (obj == null || !Object.hasOwn(obj,key)) throw Error('Missing '+pointer)
    return obj[key]
  },doc)
}

// The fixture supports simple text extraction only. Other expressions retain their SQL.
function expression(spec) {
  if (spec.expression) return spec.expression
  if (spec.as !== 'text' || !spec.path?.length ||
      ![spec.field,...spec.path].every(k=>/^[a-z_][a-z0-9_]*$/.test(k))) throw Error('Unsupported path')
  return spec.field + (spec.path.length===1 ? " ->> '"+spec.path[0]+"'" : " #>> '{"+spec.path.join(',')+"}'")
}

const refs = {
  partitionOf:'tables',table:'tables',inheritsRefs:'tables',typeRef:'types',ofTypeRef:'types',
  ownerRef:'roles',granteeRef:'roles',roleRef:'roles',roleRefs:'roles',memberRef:'roles',creatorRef:'roles',
  functionRef:'functions',inputRef:'functions',outputRef:'functions',databaseRef:'databases',
  schemaRef:'schemas',schemaRefs:'schemas',collationRef:'collations',
  tablespaceRef:'tablespaces',parserRef:'textSearchParsers',templateRef:'textSearchTemplates',
  dictionaryRefs:'textSearchDictionaries',languageRef:'languages',methodRef:'accessMethods',
  familyRef:'operatorFamilies',serverRef:'servers'
}
function normalizePostgres(doc) {
  if (doc.database.type !== 'postgresql') throw Error('Expected PostgreSQL')
  const nodes=Object.create(null), ids=new Set()
  function visit(base,group,map,owner) {
    for (const [collection,form] of Object.entries(map)) {
      for (const [key,source] of Object.entries(group[collection]||{})) {
        const pointer=base+'/'+collection+'/'+token(key)
        const kind=source.partitionOf ? 'partition' : form
        const options=source.options||{}
        const namespace=source.namespace ?? nodes[owner]?.namespace ?? doc.database.defaultNamespace
        if (source.id && ids.has(source.id)) throw Error('Duplicate stable ID '+source.id)
        if (source.id) ids.add(source.id)
        const roles=Object.keys(byKind).filter(role=>byKind[role].includes(kind))
        if (kind==='accessMethod') roles.push(options.form==='table'?'store':'access')
        if (kind==='domain' && source.constraints) roles.push('rule')
        if (kind==='index') {
          if (source.unique) roles.push('rule')
          if (source.dependsOn?.some(p=>p.startsWith('#/extensions/postgresql/textSearchConfigurations/'))) roles.push('search')
        }
        if (kind==='constraint' && ['primaryKey','unique','exclusion'].includes(source.kind)) roles.push('access')
        if (kind==='trigger' && options.constraint) roles.push('rule')
        if (kind==='function') {
          if (source.returnsTable) roles.push('derived')
          if (['trigger','event_trigger'].includes(source.returns)) roles.push('effect')
        }
        const capabilities={}
        if (kind==='index') capabilities.enforcesUniqueness=source.unique===true
        if (kind==='constraint') capabilities.enforcesUniqueness=['unique','primaryKey'].includes(source.kind)
        const generated=[]
        if (kind==='table' || kind==='partition') generated.push('rowType')
        if (kind==='type') generated.push('arrayType')
        if (options.multirangeName) generated.push('multirange')
        if (kind==='constraint' && roles.includes('access')) generated.push('backingIndex')
        for (const [field,col] of Object.entries(source.properties||{}))
          if (col.identity) generated.push('identitySequence:'+field)
        if (source.partitionOf) for (const k of Object.keys(doc.tables[source.partitionOf]?.indexes||{}))
          generated.push('partitionIndex:'+k)
        if (options.provides?.foreignDataWrapper) generated.push('foreignDataWrapper')
        nodes[pointer]={source,kind,key,namespace,owner,roles,capabilities,generated,dependencies:[],unresolved:[]}
        visit(pointer,source,collections.children,pointer)
      }
    }
  }
  visit('#',doc,collections.root)
  visit('#/extensions/postgresql',doc.extensions?.postgresql||{},collections.postgresql)
  for(const [key,source] of Object.entries(doc.operations||{}))
    nodes['#/operations/'+token(key)]={source,kind:'operation',key,roles:['call'],dependencies:[],unresolved:[]}

  const relations=new Map()
  for (const [pointer,n] of Object.entries(nodes))
    if (['table','partition','view','materializedView','foreignTable'].includes(n.kind))
      relations.set(n.namespace+'.'+(n.source.name||n.key),pointer)
  for (const [pointer,n] of Object.entries(nodes)) {
    const deps=new Set()
    const add=p=>{
      try {resolve(doc,p);deps.add(p)} catch {n.unresolved.push(p)}
    }
    function scan(obj,top=false) {
      for (const [key,v] of Object.entries(obj)) {
        if (top && Object.hasOwn(collections.children,key)) continue
        if (Object.hasOwn(refs,key) || key==='via') {
          const collection=refs[key]
          const base=key==='via' ? pointer+'/constraints' :
            (Object.hasOwn(collections.postgresql,collection)?'#/extensions/postgresql/':'#/')+collection
          for (const id of [v].flat()) add(id.startsWith('#/')?id:base+'/'+token(id))
        } else if (['dependsOn','reads','writes','calls','uses','$ref','schemaPointer','wrapperProvider','resourceRef'].includes(key) ||
                   (key==='target' && top)) {
          for(const p of [v].flat()) add(p)
        } else if (typeof v==='string' && ['body','query','statement','asQuery'].includes(key)) {
          // Conservative fixture scanner for qualified relations, not a SQL parser.
          for(const [,name] of v.matchAll(/\b(?:FROM|JOIN|UPDATE|INTO)\s+([a-z_]\w*\.[a-z_]\w*)/gi))
            relations.has(name) ? add(relations.get(name)) : n.unresolved.push(name)
          if (/\bEXECUTE\b/i.test(v)) n.unresolved.push('dynamic SQL')
        } else if (v && typeof v==='object') scan(v)
      }
    }
    scan(n.source,true)
    if (n.owner && n.kind==='index')
      for (const key of n.source.keys) if (key.field) add(n.owner+'/properties/'+token(key.field))
    if (n.kind==='trigger' && n.source.options?.constraint) {
      const fn=nodes['#/functions/'+token(n.source.functionRef)]
      if(fn && !fn.roles.includes('rule'))fn.roles.push('rule')
    }
    n.dependencies=[...deps]
  }
  return nodes
}

// Match within one collection. Stable IDs take precedence over a unique identical shape.
function renames(before,after) {
  const {isDeepStrictEqual:same}=require('node:util')
  const removed=Object.keys(before).filter(k=>!Object.hasOwn(after,k))
  const added=Object.keys(after).filter(k=>!Object.hasOwn(before,k))
  const matches=(a,b)=>a.id || b.id ? a.id===b.id : same(a,b)
  const result=[]
  for(const old of removed) {
    const candidates=added.filter(key=>matches(before[old],after[key]))
    if (candidates.length===1 && removed.filter(k=>matches(before[k],after[candidates[0]])).length===1)
      result.push([old,candidates[0]])
  }
  return result
}

// Only the read-by-single-key pattern used in this fixture is implemented.
function generatedOperations(doc) {
  const out={}
  const quote=s=>'"'+s.replaceAll('"','""')+'"'
  for(const [key,t] of Object.entries(doc.tables)) for(const action of t.actions||[]) {
    const pk=Object.values(t.constraints||{}).find(c=>c.kind==='primaryKey')
    if(action!=='read'||pk?.fields.length!==1)throw Error('Unsupported action '+key+'.'+action)
    const field=pk.fields[0], id=key+'.read'
    if(Object.hasOwn(doc.operations||{},id))throw Error('Operation collision '+id)
    const relation=[t.namespace??doc.database.defaultNamespace,t.name??key].map(quote).join('.')
    const projection=Object.entries(t.properties).map(([k,col])=>quote(k)+(col.nativeType==='bigint'?'::text AS '+quote(k):''))
    out[id]={reads:['#/tables/'+token(key)],command:{language:'sql',parameters:['$inputs.'+field],
      statement:'SELECT '+projection.join(', ')+' FROM '+relation+' WHERE '+quote(field)+' = $1'},
      result:{cardinality:'zeroOrOne'}}
  }
  return out
}
module.exports={normalizePostgres,resolve,expression,renames,generatedOperations}

// Adapt the pinned viewer's native folders and usage panel before rendering.
// Keep entry ids intact for history, keyboard navigation and deep links.
export function sidebar(code){
  const patch=(anchor,replacement)=>{
    if(code.split(anchor).length!==2)throw Error('Review api-doc-viewer sidebar integration: '+anchor)
    code=code.replace(anchor,()=>replacement)
  }
  // Entity operation rows remain open through keyboard and bulk collapse.
  patch('expandable(e) {\n\t\tlet t = this.s.role[e];',
    'expandable(e) {\n\t\tlet t = this.s.role[e]; if(t===Z.operation)return false;')
  patch('if (this.s.role[e] === Z.caption) return !0;',
    'if (this.s.role[e] === Z.caption || this.s.role[e] === Z.operation) return !0;')
  patch('let t = e.shape ?? "object";','if(e.dbKind)return [e.dbKind,"kind",e.dbKind.toLowerCase()]; let t = e.shape ?? "object";')
  patch('va[t] ?? "OBJ"', 't==="object" ? "TABLE" : va[t] ?? "TYPE"')
  patch('`schema (${t})`','t==="object" ? "table" : t')
  patch('g = "definitions";',`g = "entities";
    if(i==="jsonschema"){
      const buckets=new Map()
      for(const leaf of f){
        const kind=leaf.e.dbKind||leaf.badge
        if(!buckets.has(kind))buckets.set(kind,[])
        buckets.get(kind).push(leaf)
      }
      const order=["TABLE","VIEW","ENUM"]
      const priority=k=>order.includes(k)?order.indexOf(k):3
      for(const [kind,leaves] of [...buckets].sort(([a],[b])=>priority(a)-priority(b)||a.localeCompare(b))){
        const title=kind[0]+kind.slice(1).toLowerCase()
        const plural=title==="Database"?title:title.endsWith("index")?title+"es":title.endsWith("family")?title.slice(0,-1)+"ies":title+"s"
        m.push(Ta("kind:"+kind,plural,leaves.sort(wa)))
      }
    }else{`)
  patch('for (let t of Oa(e, d, wa)) y.add(t.id), m.push(t);','for (let t of Oa(e, d, wa)) y.add(t.id), m.push(t); }')
  patch('kind: no(n.kind, a),','kind: n.kind==="schema" ? a : no(n.kind, a),')
  patch('usedInOperations: {\n\t\ttitle:', 'references:{title:"References",dir:"out"},incoming:{title:"Referenced by",dir:"in"},enums:{title:"Uses enums",dir:"out"},\n usedInOperations: {\n\t\ttitle:')
  patch('title: "Uses schemas"', 'title: "References tables"')
  patch('title: "Used in schemas"', 'title: "Referenced by tables"')
  patch('this.usage = e, this.failed',`
    const sections=[]
    for(const section of e.sections){
      const groups={uses:[],enums:[],references:[],usedInSchemas:[],incoming:[]}
      for(const item of section.items){
        const kind=this.o.describe(item.entry)?.kind
        const group=section.link==="uses"?(kind==="enum"?"enums":kind==="table"?"uses":"references"):(kind==="table"?"usedInSchemas":"incoming")
        groups[group].push(item)
      }
      for(const [link,items] of Object.entries(groups)){
        if(items.length)sections.push({...section,link,items,
          added:items.filter(i=>i.change==="added").length,
          removed:items.filter(i=>i.change==="removed").length})
      }
    }
    e={...e,sections:sections.filter(s=>s.items.length)}
    this.usage = e, this.failed`)
  patch('r += this.sectionHtml(e.link,','if(t.some(row=>row.link===e.link))r += this.sectionHtml(e.link,')
  return code
}

import {readFileSync} from 'node:fs'
import {sidebar} from './sidebar.mjs'
const read=p=>readFileSync(p,'utf8')
// The pinned api-doc-viewer has no public field token hook. Extend the
// bundled type phrase and native child captions, keeping its reference traversal and side selection.
export const columnTokens={name:'dbapi-columns',setup(build){
  build.onLoad({filter:/api-doc-viewer\/dist\/api-doc-viewer\.js$/},({path})=>{
    const code=sidebar(read(path))
    // Use the native 7px name inset even under shifted operation rows.
    // Table captions instead use their own text inset (see style.css).
    const indent='(i === Z.detail || p) && !_ && f >= 0 && t.depth[f] === v - 1 && (t.role[f] === Z.field || t.role[f] === Z.part) ? 12 + t.depth[f] * this.step + 7'
    if(code.split(indent).length!==2)throw Error('Review detail alignment')
    return {contents:code.replace(indent,`
      (i === Z.detail || p) && f >= 0 && t.depth[f] === v - 1 && (t.role[f] === Z.field || t.role[f] === Z.part)
        ? 12 + t.depth[f] * this.step - t.shift[f] + (this.tokens(f)[0]?.kind==="caption" ? -11 : 7)`)}
  })
  build.onLoad({filter:/api-doc-viewer\/dist\/jsonschema-.*\.js$/},({path})=>{
    const code=read(path),anchor='shape: s(t[i][o])'
    if(code.split(anchor).length!==2)throw Error('Review DBAPI outline kinds')
    const title='title: o,'
    if(code.split(title).length!==2)throw Error('Review DBAPI outline titles')
    return {contents:code.replace(title,'title: t[i][o]?.dbTitle??o,').replace(anchor,'dbKind:t[i][o]?.dbKind, '+anchor)}
  })
  let applied=false,layout=false
  // Keep the caption typography but lay the title out as the first child.
  // Standard group captions sit outside their frame and own a separate block.
  build.onLoad({filter:/api-doc-viewer\/dist\/sample-.*\.js$/},({path})=>{
    const code=read(path),role='t?.kind === "caption" ? "caption"'
    if(code.split(role).length!==2)throw Error('Review nested title layout')
    const optional='>optional</span>"'
    const render='function Xn(e, t, n, r) {'
    if(code.split(optional).length!==2||code.split(render).length!==2)throw Error('Review column status rendering')
    // Keep operation descriptions in place. Indent the field tree and
    // its connectors together, including all descendant rows.
    const shift='e.shift = t && e.depth > 0 ? 24 : 0'
    if(code.split(shift).length!==2)throw Error('Review entity tree indentation')
    const token='if (e.kind === "switch") return Kn(e.switch, r);'
    if(code.split(token).length!==2)throw Error('Review SQL action integration')
    const clamp='if (e.filter((e) => e.kind === "chip" || e.kind === "code").length > 3)'
    if(code.split(clamp).length!==2)throw Error('Review index wrapping')
    // Index predicates wrap onto another line. Keep the complete rule visible
    // even when a diff side or a source without SQL has no SQL action.
    layout=true
    return {contents:code.replace(clamp,'if (!["Index","Unique index","Unique"].includes(e[0].text) && e.filter(v=>v.kind==="chip"||v.kind==="code").length>3)').replace(token,token+`
      if(e.kind==="note" && e.text.startsWith("dbsql:")){
        const [name,sql]=JSON.parse(e.text.slice(6))
        return '<button type="button" class="db-sql" data-sql="'+encodeURIComponent(sql)+'" title="'+z(name)+'" aria-label="Show SQL for '+z(name)+'">SQL</button>'
      }
    `).replace(shift,'e.shift = t && e.depth > 0 ? (n==="detail" && e.depth===1 ? 24 : 4) : 0').replace(render,render+`
      const nullable=token=>token.kind==="note" && token.text==="nullable"
      const related=e.some(t=>t.kind==="note"&&t.text==="db-related")
      if(related)e=e.filter(t=>t.text!=="db-related")
      const allowsNull=e.some(nullable)
      if(allowsNull)e=e.filter(token=>!nullable(token))
    `).replace(optional,'>" + (related?"":allowsNull?"nullable":"optional") + "</span>"').replace(role,'t?.kind === "caption" && !e.dbTableHeader ? "caption"')}
  })
  build.onLoad({filter:/api-doc-viewer\/dist\/lines-.*\.js$/},({path})=>{
    const code=read(path)
    const anchor='if (a.cycle) return [e("label", a.cycle)];'
    const children='return {\n\t\tout: s,\n\t\tkids: l\n\t};'
    if(code.split(children).length!==2 || !code.includes("Ye[v] ?? v") || code.split(anchor).length!==2 || !code.includes('let { s: o, ref: s } = U(t, a, r)'))
      throw Error('Review api-doc-viewer field token integration')
    const title='let i = U(t, n.row, r).s?.title, a = $t(t, n.row, r).deprecated;'
    if(code.split(title).length!==2)throw Error('Review entity title integration')
    const field='s = $t(t, c, n).tokens;'
    if(code.split(field).length!==2)throw Error('Review field identity')
    applied=true
    return {contents:code.replace(field,field+' a=F(t,T(c.ptr,"dbName"),n)??a;').replace(title,title+`
      const entity=U(t,n.row,r).s
      if(entity?.dbKind)return [e("method",entity.dbKind),e("name",entity.dbTitle)]
    `).replace(anchor,`
      // Resolved references carry the target's schema. Read the local
      // property from this side of the diff for the actual SQL type.
      const schema=U(t,a,r).s
      const column=schema?.dbColumnType ? schema : P(t,A(t.doc,a.ptr),a.ptr,r)
      if(column?.dbColumnType)return [
        e("type",column.dbColumnType),
        ...(column.dbRelated?[e("note","db-related")]:[]),
        ...(column.dbNullable?[e("note","nullable")]:[]),
        ...(column.dbColumnFormat?[e("type","<"+(Ye[column.dbColumnFormat]??column.dbColumnFormat)+">")]:[]),
        ...(column.dbPrimaryKey?[e("chip","PK")]:[]),
        ...(column.dbColumnLinks??[]).map((link,index)=>e("chip",(column.dbLinkKinds?.[index]??"FK")+" "+link))
      ]
      ${anchor}`).replace(children,`
      // Local details stay on the field. Referenced rules fold with the table.
      function addDetails(ptr,depth){
        const rules=side=>R(n.row,side)?[]:F(t,ptr,side)??[]
        const before=rules("before"),after=rules("after")
        for(let index=0;index<Math.max(before.length,after.length);index++){
          const line=z(depth,side=>{
            const rule=(side==="before"?before:after)[index]
            if(!rule)return []
            // Keep ordered provider tuples atomic during structural comparison.
            const values=rule.tuple?JSON.parse(rule.tuple).map(v=>typeof v==="string"?(v||"empty string"):JSON.stringify(v)):rule.fields??[rule.value]
            return [e("detailLabel",rule.label),...values.map(v=>e("chip",v)),
              ...(rule.include?[e("note","include"),...rule.include.map(v=>e("chip",v))]:[]),
              ...(rule.where?[...(rule.wrap?[e("break","")]:[]),e("note","where"),e("chip",rule.where)]:[]),
              ...(rule.sql?[e("note","dbsql:"+JSON.stringify([rule.name,rule.sql]))]:[])]
          },{inh:i,sev:Fe(t,T(ptr,String(index)))})
          if(line)s.push(line)
        }
      }
      addDetails(T(n.row.ptr,"dbColumnDetails"),r)
      const target=n.row.dataPtr??n.row.ptr
      const nested=target!==n.row.ptr
      if(A(t.doc,target)?.properties && (!nested || (l.length && !n.row.cycle))){
        const table=side=>R(n.row,side)?undefined:U(t,n.row,side).s
        if(nested){
          const header=z(r,side=>{
            const title=table(side)?.dbTitle
            return title ? [e("caption",title)] : []
          },{inh:i})
          if(header){
            header.dbTableHeader=true
            s.push(header)
          }
        }
        addDetails(T(target,"dbRules"),r+Number(nested))
      }
      ${children}`)}
  })
  build.onEnd(()=>{if(!applied||!layout)throw Error('Missing DBAPI column renderer')})
}}

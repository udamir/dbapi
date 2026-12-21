"""Reconcile the current, unmodified matrix against the 0.1 audit register."""
import json,zipfile,math,hashlib
from pathlib import Path
from collections import Counter
import xml.etree.ElementTree as ET
here=Path(__file__).resolve().parent
book=here.parents[3]/'compatibility/DBAPI-0.1.0-three-measures.xlsx'
rows=json.loads((here.parent/'pairs.json').read_text())['pairs']
rules={}
for line in (here.parents[1]/'remediation/work-rules.txt').read_text().splitlines():
    k,sev,route,title,paths,why,fix,test=line.split('|')
    rules[k]=dict(title=title,severity=sev,test=test)
def read(z,name):
    root=ET.fromstring(z.read('xl/worksheets/sheet%d.xml'%(names.index(name)+1)))
    cells={}
    for c in root.findall('.//{*}c'):
        v=c.findtext('{*}v')
        if c.get('t')=='s':v=ss[int(v)]
        cells[c.get('r')]=v
    return cells
with zipfile.ZipFile(book) as z:
    names=[s.get('name') for s in ET.fromstring(z.read('xl/workbook.xml')).findall('.//{*}sheet')]
    ss=[''.join(t.itertext()) for t in ET.fromstring(z.read('xl/sharedStrings.xml'))]
    w,s,d,g=[read(z,k) for k in ['Weights','Summary','Discovery','Generation']]
providers={}
def score(t,c):
    topics=set()
    failed=set()
    for i in range(3,481):
        a=t[c+str(i)]
        if a=='NA':continue
        topic=t['AT'+str(i)]
        if topic=='Entity':topic=t['A'+str(i)]
        topics.add(topic)
        if a=='Not fit':failed.add(topic)
    return len(topics),failed
def result(k):return [a for a in rows if a['rule']==k]
for i in range(37):
    j=str(i+2)
    name=w['A'+j]
    c=chr(69+i) if i<22 else 'A'+chr(65+i-22)
    sub=[a for a in rows if a['provider']==name]
    weight=float(w['G'+j])
    p=providers[name]=dict(weight=weight)
    for t,col,scope,idx,stage in [(d,'I','Y',1,'discovery'),(g,'J','AH',2,'generation')]:
        assert t[c+'1']==name
        n,bad=score(t,c)
        assert n==int(w[scope+j]) and math.isclose(1-len(bad)/n,float(w[col+j]))
        assert bad=={a['path'] for a in sub if a['current'][idx]=='Not fit'}
        p[stage]=dict(total=n,failed=len(bad),fit=1-len(bad)/n)
        for a in sub:
            a[stage+'PP']=weight*100/n if a['current'][idx]=='Not fit' else 0
assert math.isclose(sum(p['weight'] for p in providers.values()),1)
def pp(group,stage='discovery'):return sum(x[stage+'PP'] for x in group)
for i,stage in enumerate(['discovery','generation'],4):
    assert math.isclose(100-pp(rows,stage),100*float(s['B'+str(i)]))
groups=[
('Release metadata','01','Exporter and reviewed release'),
('Stable identity','02','Verified prior identity map'),
('Operations and permissions','04 05 06 07 08','Operation definitions, action allowlist and bindings'),
('Schema registry and encoding','03 09 10 11','Published schemas, codecs and validation links'),
('Implementation artifacts','12','Module, registration or service configuration'),
('Key contracts','13 14','Key conventions and expiry policy'),
('Open properties','15','Declared subset and observed evidence'),
('External enforcement','16','Validator and trusted write paths'),
('Sparse values','17','Operation semantics and behavior tests'),
('Runtime state','18','Exclude live instances from schema checks')]
out=['# Workload and impact by provider','', 'The denominator is the count of applicable scoring topics after grouping shared paths. Impact is the maximum contribution to the project shortfall in percentage points (pp), with current weights and denominators held fixed. No scores have been changed.','', '## Sources of missing facts','', '| Source | Rules | Pairs | Discovery pp | Generation pp | Evidence needed |','|---|---|---:|---:|---:|---|']
for title,ids,how in groups:
    selected=[a for a in rows if a['rule'][1:] in ids.split()]
    for a in selected:a.update(source=title,evidence=how,acceptance=rules[a['rule']]['test'])
    out.append(f"| {title} | {' '.join('W'+i for i in ids.split())} | {len(selected)} | {pp(selected):.4f} | {pp(selected,'generation'):.4f} | {how} |")
assert all('source' in a for a in rows)
out+=['','## Each provider','', 'D and G give failed topics divided by applicable topics. Rule IDs link to the [repair plan](README.md#repair-plan). The last two columns measure each provider’s contribution to the respective project shortfall.','', '| Provider | Weight | D | G | Discovery rules | D pp | G pp |','|---|---:|---:|---:|---|---:|---:|']
for name,p in providers.items():
    sub=[a for a in rows if a['provider']==name]
    def counts(k):return str(p[k]['failed'])+'/'+str(p[k]['total'])
    out.append(f"| {name} | {p['weight']:.3%} | {counts('discovery')} | {counts('generation')} | {' '.join(sorted(set(a['rule'] for a in sub)))} | {pp(sub):.4f} | {pp(sub,'generation'):.4f} |")
out+=['','## Each path','', '| Path | Rule | D gaps | G gaps | D pp | G pp |','|---|---|---:|---:|---:|---:|']
for path in sorted(set(a['path'] for a in rows)):
    sub=[a for a in rows if a['path']==path]
    out.append(f"| `{path}` | {sub[0]['rule']} | {len(sub)} | {sum(a['current'][2]=='Not fit' for a in sub)} | {pp(sub):.4f} | {pp(sub,'generation'):.4f} |")
for k in rules:
    group=result(k)
    rules[k].update(count=len(group),discoveryPP=pp(group),generationPP=pp(group,'generation'))
(here/'impact.md').write_text('\n'.join(out)+'\n')
(here/'analysis.json').write_text(json.dumps(dict(workbookSHA256=hashlib.sha256(book.read_bytes()).hexdigest(),stages=['Representation','Discovery','Generation'],providers=providers,rules=rules,pairs=rows),indent=2)+'\n')
for n in [1,8,11,15,17]:
    selected=[a for a in rows if int(a['rule'][1:])<=n]
    print(n,len(selected),pp(selected),100-pp(rows)+pp(selected))
print('format',pp([a for a in rows if a['path']=='dbapi']))
print('PG',providers['PostgreSQL 17'])

"""Build the read-only design review from the verified 0.1 compatibility baseline."""
import json, runpy, re
from pathlib import Path
from collections import Counter
base = Path(__file__).resolve().parent
data = runpy.run_path(str(base.parent/'verify.py'))
tables,names,cols,weights = [data[k] for k in ('tables','names','cols','weights')]
roots = set(json.loads((base.parent.parent/'dbapi.schema.json').read_text())['properties'])
def classify(path):
    p=path.split(' [')[0].replace('.*','')
    root=p.split('.')[0]
    if '[G19]' in path: return 'Exclude','Caller assertions stay in the application workflow.'
    if root=='extensions': return 'Grouped','Use $definition on a grouped resource. Include target for attachments.'
    if p.endswith('.additionalProperties'): return 'Default','Closed when omitted. Set true for an open record.'
    if p.endswith('.$keys[]'): return 'Expression','Keep all ordered native terms and their modifiers together.'
    if p.endswith('.collation') or p.endswith('.owner'): return 'Keep','Preserve named dependencies and distinguish literal names from global references.'
    if p.endswith(('.layout.primaryKey','.deleteFields','.lifecycleOrder','.temporal.history','.temporal.period','.partitionOf.bounds','.deferrable / initially','.foreignKeys.match')):
        return 'Protect','Order, target selection or integrity is visible in review and generation.'
    if p.endswith(('.layout.orderBy','.layout.shardBy','.layout.clusterBy','.partitioning.terms')):
        return 'Short','Permit local strings in term lists. Preserve ordered expressions and options.'
    if p.endswith('.materialization.storage') or p.endswith('.materialization.refresh') or p.endswith('.materialization.$schedule'):
        return 'Flatten','Promote refresh and storage to materialized view. Preserve separate storage scope.'
    if p.endswith(('.address.template','.rowSecurity.mode','.document.schema','.message.schema')):
        return 'Short','Offer a scalar only for the single-member case.'
    if p.endswith('.properties.type') and '[' not in path: return 'Short','Use a type string when no other fields exist.'
    if p.endswith('.indexes') or 'indexes.*.keys [simple property]' in path:
        return 'Short','Use a simple index list when no index options are present.'
    if p.endswith('.enum'): return 'Short','Use a label array. Resolve ordinal pointers after expanding enum.'
    if p.endswith('.name'): return 'Omit default','Omit only when the physical name and key are identical and the name is derivable.'
    if p.endswith('.$ext'):return 'Local $ext','Existing native clause slot. Do not copy standalone DDL here.'
    if '.$' in p:return 'Expression','Keep the expression role visible. Use language overrides sparingly.'
    if p.endswith('.parameterOrder'):return 'Protect','Required for positional signatures with multiple arguments.'
    if p.endswith('.returns'):return 'Short','Allow scalar type for exactly one scalar return.'
    if p.endswith('.properties'):return 'Short','Compact type-only children. Keep keys, identity and order.'
    if p.endswith('.checks'):return 'Short','Only simple unnamed checks may use string entries.'
    if p.endswith('indexes.keys[].field'):return 'Keep','Simple local property strings already exist. Objects carry options.'
    return 'Keep','Retain the shared declaration or test. See the entity analysis for conditions.'
rows=[]
for i,row in enumerate(tables['Representation'][2:],2):
    p=row['A']
    root=re.split(r'[. ]',p)[0]
    a,b=classify(p)
    masks=[''.join({'Fit native':'N','Fit via expression':'E','Fit via extension':'X','Not fit':'!','NA':'-'}[tables[stage][i][c]] for c in cols) for stage in ['Representation','Discovery','Generation']]
    rows.append([root,p,a,b,masks,row["D"]])
assert set(r[0] for r in rows)==roots
assert len(rows)==461
template=(base/'template.html').read_text()
payload=json.dumps([names,weights,rows],ensure_ascii=False).replace('<',r'\u003c')
(base/'matrix.html').write_text(template.replace('/*DATA*/',payload))
print(len(rows),Counter(r[2] for r in rows))

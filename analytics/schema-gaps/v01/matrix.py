from pathlib import Path
from xml.etree import ElementTree as ET
import json,zipfile
base=Path(__file__).resolve().parent
book=base.parents[2]/'compatibility/DBAPI-0.1.0-three-measures.xlsx'
with zipfile.ZipFile(book) as z:
    sheets=[s.attrib['name'] for s in ET.fromstring(z.read('xl/workbook.xml')).findall('.//{*}sheet')]
    strings=[''.join(t.itertext()) for t in ET.fromstring(z.read('xl/sharedStrings.xml'))]
    def data(name):
        sheet=ET.fromstring(z.read('xl/worksheets/sheet%d.xml'%(sheets.index(name)+1)))
        def value(cell):
            t=cell.attrib.get('t')
            v=cell.findtext('{*}v')
            if t=='s': return strings[int(v)]
            if t=='inlineStr': return ''.join(cell.itertext())
            return v
        return {cell.get("r"):value(cell) for cell in sheet.findall(".//{*}c")}
    b={s:data(s) for s in ['Representation','Discovery','Generation','Gaps','Summary']}
for name in ['Representation','Discovery','Generation']:
    tab=b[name]
    assert tab['A137']=='extensions.securityLabels.* [target collations.*]'
    assert all(tab[c+'137']=='NA' for c in ['E','S','AO'])
register=json.loads((base/'pairs.json').read_text())
stages=['Representation','Discovery','Generation']
r=b[stages[0]]
cols=[chr(i) for i in range(69,91)]+['A'+chr(i) for i in range(65,80)]

ratings={}
for i in range(3,481):
    for c in cols:
        assert all(b[s]['A'+str(i)]==r['A'+str(i)] and b[s][c+'1']==r[c+'1'] for s in stages)
        scores=[b[s][c+str(i)] for s in stages]
        if 'Not fit' in scores:ratings[r['A'+str(i)],r[c+'1']]=scores
g=b['Gaps']
assert ratings=={(g['A'+str(i)],g['B'+str(i)]):[g[c+str(i)] for c in 'CDE'] for i in range(2,553)}
for a in register['pairs']:
    assert ratings.pop((a['path'],a['provider']))==a['current']
assert not ratings
assert register['counts']==[sum(a['current'][i]=='Not fit' for a in register['pairs']) for i in range(3)]
print('Verified all DBAPI 0.1.0 matrix gaps:',register['counts'])

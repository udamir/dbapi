"""Read-only cross-check of the saved 0.4.0 workbook, using the standard library."""
from pathlib import Path
from xml.etree import ElementTree as ET
import json,zipfile,collections
root=Path(__file__).resolve().parent
book=root/'../../../compatibility/DBAPI-0.4.0-three-measures.xlsx'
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
        return {cell.get('r'):value(cell) for cell in sheet.findall('.//{*}c')}
    a=data('Gaps')
    print([a.get(c+'1') for c in 'ABCDEFG'])
    pairs=[[a[c+str(i)] for c in 'ABCDEFG'] for i in range(2,553)]
    print(collections.Counter((p[3],p[4]) for p in pairs))
    print(collections.Counter(p[0] for p in pairs))
    print(collections.Counter(p[5] for p in pairs))
    cols=[chr(i) for i in range(69,91)]+['A'+chr(i) for i in range(65,80)]
    found={}
    for k in ['Representation','Discovery','Generation']:
        m=data(k)
        for i in range(3,201):
            for col in cols:
                key=(m['A'+str(i)],m[col+'1'])
                found.setdefault(key,[]).append(m[col+str(i)])
    assert len(found)==37*198
    failed={k:v for k,v in found.items() if 'Not fit' in v}
    assert len(failed)==len(pairs)==551
    assert {tuple(row[:2]):row[2:5] for row in pairs}==failed
    print('All scores reconciled.')
    (root/'source.json').write_text(json.dumps(pairs,ensure_ascii=False,indent=1)+'\n')

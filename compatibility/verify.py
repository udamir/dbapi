"""Validate the saved compatibility workbook against its source inventory."""
from collections import Counter
import json
from pathlib import Path
from xml.etree import ElementTree as ET
import zipfile

base = Path(__file__).parent
dbs = json.loads((base.parent / 'analytics/inventory.json').read_text())['databases']
names = [db['name'] for db in dbs]
book = zipfile.ZipFile(base / 'DBAPI-0.1.0-compatibility.xlsx')
assert book.testzip() is None
sheets = [s.get('name') for s in ET.fromstring(book.read('xl/workbook.xml')).findall('.//{*}sheet')]
strings = [''.join(t.itertext()) for t in ET.fromstring(book.read('xl/sharedStrings.xml'))]
assert len(sheets) == 14 and "Scopes" in sheets

def sheet(name):
    doc = ET.fromstring(book.read(f'xl/worksheets/sheet{sheets.index(name)+1}.xml'))
    assert len(doc.findall('.//{*}pane')) == 1
    tags = [t.tag.split('}')[-1] for t in doc]
    order = ['sheetPr','sheetViews','sheetFormatPr','cols','sheetData','mergeCells','conditionalFormatting','hyperlinks','printOptions','pageMargins','pageSetup','drawing','tableParts']
    assert [order.index(t) for t in tags] == sorted(order.index(t) for t in tags)
    result = []
    for row in doc.findall('.//{*}row'):
        out = {}
        for cell in row.findall('{*}c'):
            typ = cell.get('t')
            val = cell.findtext('{*}v')
            assert typ != 'e', (name,cell.get('r'),val)
            if cell.find('{*}f') is not None:
                assert val is not None
            out[cell.get('r').rstrip('0123456789')] = strings[int(val)] if typ == 's' else val
        result.append(out)
    return result

tables = {name: sheet(name) for name in sheets}
catalog = Counter((db['name'],role,v) for db in dbs for role,vs in db['entities'].items() for v in vs)
assert catalog == Counter((r['A'],r['B'],r['C']) for r in tables['Inventory'][1:])
print('Inventory',sum(catalog.values()),'terms across',len(names),'profiles')
weights = [float(r['E']) for r in tables['Weights'][1:]]
assert abs(sum(weights)-1)<1e-10
cols = [chr(i) for i in range(69,91)]+['A'+chr(i) for i in range(65,80)]
failed = {}
rules = {r['A'] for r in tables['Findings'][1:]}
for stage,letter in zip(['Representation','Discovery','Generation'],'EFG'):
    rows = tables[stage]
    assert [rows[0][c] for c in cols] == names
    paths = [r['A'] for r in rows[2:]]
    assert paths == sorted(set(paths))
    assert all(r['D'] and '.$expr' not in r['A'] and '.shape' not in r['A'] for r in rows[2:])
    assert {'tables.*.additionalProperties', 'collections.*.additionalProperties',
            'tables.*.indexes.*.$keys[]', 'extensions.<kind>.*.$definition',
            'tables.*.properties.*.generation.$compute'} <= set(paths)
    assert paths == [r['A'] for r in tables['Representation'][2:]]
    for r in rows[2:]:
        assert all(r[c] in {'Fit native','Fit via extension','Fit via expression','Not fit','NA'} for c in cols)
        for c,db in zip(cols,names):
            if r[c]=='Not fit':
                failed.setdefault((r['A'],db),set()).add(letter)
    for scope in ('Schema','Contract','All'):
        total = misses = 0
        score = 0
        for c,w in zip(cols,weights):
            values = [r[c] for r in rows[2:] if (scope=='All' or r['AP']==scope) and r[c]!='NA']
            total += len(values)
            misses += values.count('Not fit')
            if values:
                score += w*(1-values.count('Not fit')/len(values))
        summary = next(r for r in tables['Summary'] if r['A']==stage)
        if scope=='All':
            assert abs(float(summary['B'])-score)<1e-9
            assert (int(summary['D']),int(summary['E']))==(total,misses)
        else:
            assert int(summary['F' if scope=='Schema' else 'G'])==misses
        print(stage,scope,misses,'gaps in',total,'pairs',f'{score:.2%}' if scope!='Contract' else '')
for r in tables['Gaps'][1:]:
    assert r['A'] in rules
    assert failed.pop((r['D'],r['C'])) == {c for c in 'EFG' if r[c]=='Not fit'}
assert not failed
print('All failed cells reconciled to findings.')

# Check the published crosswalk against every provider, path and stage.
published = Counter()
examples = (base / 'gap-examples.md').read_text()
for line in examples.split('## 4. Complete failed-cell crosswalk')[1].splitlines():
    if not line.startswith('| ['):
        continue
    label, path, stages, count, providers = (v.strip() for v in line.split('|')[1:-1])
    rule = label[1:4]
    assert f'id="{rule.lower()}"' in examples
    assert f'[{rule}](#{rule.lower()})' == label
    group = names if providers == 'All 37 profiles' else providers.split(', ')
    assert len(group) == int(count)
    for db in group:
        published[rule, path.strip('`'), stages, db] += 1
actual = Counter((r['A'], r['D'], ''.join(k for k,c in zip('RDG','EFG') if r[c]=='Not fit'), r['C'])
                 for r in tables['Gaps'][1:])
# The original audit is immutable. Reconcile all 48 original discovery cells
# and remove only those actually resolved in the scored retest.
baseline = json.loads((base/'discovery-baseline.json').read_text())
results = json.loads((base/'discovery-results.json').read_text())
assert len(results)==len(baseline)==len(tables['Retest'])-1==48
discovery = {r['A']:r for r in tables['Discovery'][2:]}
for old,record,row in zip(baseline,results,tables['Retest'][1:]):
    rule,provider,path = old
    assert old == [record[k] for k in ('rule','provider','path')]
    assert [row[c] for c in 'ABCDEFGHI']==[record['id'],rule,provider,path,'Not fit',record['rating'],record['basis'],record['reason'],record['assistance']]
    assert discovery[path][cols[names.index(provider)]] == record['rating']
    assert published[rule,path,'D',provider] == 1
    if record['rating']!='Not fit':
        assert record['rating']=='Fit native'
        del published[rule,path,'D',provider]
assert published == actual, (published-actual,actual-published)
for stage in ('Representation','Discovery','Generation'):
    for r in tables[stage][2:]:
        if any(r['A'].endswith('['+key+']') for key in ('G01','G02','G03','G04','G20','G21','G22')):
            assert {r[c] for c in cols} == {'NA','Fit native'}
        if r['A'].endswith('[G09]'):
            assert sum(r[c]=='Not fit' for c in cols) == (4 if stage=='Discovery' else 0)
print('Crosswalk verified for',sum(actual.values()),'pairs across',len({k[0] for k in actual}),'findings.')

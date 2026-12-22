"""Regenerate the three-scope assessment from the verified baseline, without editing it."""
from collections import Counter
import re
import sys
from verify import base, cols, names, tables, weights, results

STAGES = ('Representation', 'Discovery', 'Generation')
SCOPES = ('Schema', 'API', 'Deployment')
# The workbook tests different provider behavior on a few shared paths.
# Define these cases independently of the cell's current pass/fail grade.
external_functions = {'Apache Cassandra', 'Datomic', 'DuckDB', 'H2', 'Neo4j', 'Redis', 'SQLite', 'Valkey'}
deployment_cases = {
    'functions': external_functions,
    'functions.*.$body': external_functions - {'Redis', 'Valkey'} | {'Microsoft SQL Server'},
    'aggregates': {'H2', 'Microsoft SQL Server', 'Neo4j', 'SQLite'},
    'collections.*.document.validation': {'Amazon DynamoDB', 'Azure Cosmos DB for NoSQL', 'Qdrant'},
    'tables.*.properties.*.document.validation': {'Apache Cassandra', 'Apache HBase'},
    'tables.*.properties.*.nullable': {'Apache Cassandra', 'Apache HBase', 'InfluxDB 3 Core'},
}

def scope(row, provider, stage):
    path = row['A']
    if path.endswith('[G19]'):
        return 'Caller'
    if stage == 'Discovery' and path in ('dbapi', 'info'):
        return 'Metadata'
    if path.startswith('extensions.validators.') or provider in deployment_cases.get(path, ()):
        return 'Deployment'
    if path.startswith('keyPatterns') or row['AP'] == 'Contract':
        return 'API'
    return 'Schema'

counts = Counter()
failures = Counter()
rules = Counter()
original = Counter()
gaps = {(r['D'], r['C']): r['A'] for r in tables['Gaps'][1:]}
for stage in STAGES:
    for row in tables[stage][2:]:
        for col, provider in zip(cols, names):
            rating = row[col]
            if rating == 'NA':
                continue
            group = scope(row, provider, stage)
            key = group, stage, provider
            counts[key] += 1
            original[stage, rating] += 1
            if rating == 'Not fit':
                failures[key] += 1
                rules[group, gaps[row['A'], provider], stage] += 1

def total(counter, group, stage):
    return sum(counter[group, stage, p] for p in names)

def fit(group, stage):
    eligible = [(w, (group, stage, p)) for w, p in zip(weights, names) if counts[group, stage, p]]
    denominator = sum(w for w, _ in eligible)
    if not denominator:
        return 'NA'
    return f"{sum(w*(1-failures[k]/counts[k]) for w,k in eligible)/denominator:.2%}"

for stage in STAGES:
    groups = SCOPES + ('Caller','Metadata')
    assert sum(total(counts, g, stage) for g in groups) == sum(n for (s,_),n in original.items() if s==stage)
    assert sum(total(failures, g, stage) for g in groups) == original[stage,'Not fit']
assert total(counts,'Metadata','Discovery') == 74
assert total(counts,'Caller','Discovery') == total(counts,'Caller','Representation') == 37
assert {r for (g,r,_),n in rules.items() if g=='Deployment' and n} == {'G17','W12','W16','W17'}
assert total(failures,'Deployment','Generation') == 13
assert total(failures,'Deployment','Discovery') == 38
assert set(r for g,r,s in rules if g in SCOPES) == {f'W{i:02}' for i in range(2,18)} | {'G05','G09','G17'}

# Keep both worked-example views aligned with the actual provider cells.
md = (base/'architecture-c-options.md').read_text()
html = (base/'architecture-c-options.html').read_text()
cases = re.findall(r'### ([GW]\d\d[abc]?) — [^\n]+\n[\s\S]*?\n(\w+) · (\d+) discovery · (\d+) generation', md)
assert cases == re.findall(r'<article id="([^"]+)" data-scope="(\w+)" data-d="(\d+)" data-g="(\d+)"', html)
assert len(cases) == len({case[0] for case in cases}) == 23
examples = Counter()
for key, group, d, g in cases:
    assert f'id="{key.lower()}"' in md
    examples[group,key[:3],'Discovery'] += int(d)
    examples[group,key[:3],'Generation'] += int(g)
# Worked examples retain the input audit. Subtract the retested passes.
for item in results:
    if item['rating']!='Not fit':
        examples['Schema',item['rule'],'Discovery'] -= 1
assert +examples == Counter({k:v for k,v in rules.items() if k[0]!='Caller'})

for i, group in enumerate(SCOPES):
    for j, stage in enumerate(STAGES):
        row = tables['Scopes'][1 + i*len(STAGES) + j]
        assert (row['A'], row['B']) == (group, stage)
        assert int(row['C']) == total(counts, group, stage)
        assert int(row['D']) == total(failures, group, stage)
        assert f"{float(row['E']):.2%}" == fit(group, stage)

lines = [
    '# DBAPI 0.1 compatibility by scope', '',
    '[Specification](../SPEC.md#discovery-from-approved-declarations) · [Decision examples](architecture-c-options.html) · [Compatibility workbook](DBAPI-0.1.0-compatibility.xlsx)', '',
    'This view assigns the existing tests to the scope they check. The [48-case retest](discovery-48.html) updates 18 grades. The other 30 require evidence outside the original input. The percentages estimate design fit for applicable cells. They do not measure verified converters or live deployments.', '',
    '| Scope | Stage | Applicable pairs | Failed pairs | Weighted fit |',
    '|---|---|---:|---:|---:|',
]
for group in SCOPES:
    for stage in STAGES:
        lines.append(f'| {group} | {stage} | {total(counts,group,stage):,} | {total(failures,group,stage):,} | {fit(group,stage)} |')
lines += [
    '', '## Reading the results', '',
    '- Each applicable provider contributes its passing fraction weighted by its project share. PostgreSQL has 60% of the overall allocation. The calculation renormalizes over applicable providers in each scope and stage. NA contributes no weight.',
    '- Schema covers physical definitions. API covers the baseline contract paths and key patterns, including their declared expiry policies. An observed TTL remains a diagnostic. Snapshot-only discovery cannot recover missing API intent.',
    '- Deployment is a focused set of exceptional cases. It includes external registrations (W12), existing enforcement (G17 and W16) and provider write semantics (W17). The applicable sample is intentionally difficult. A generation fit here describes a representable binding, never proof of a running installation. No live deployment success rate is available.',
    '- All 13 historical generation failures remain visible in Deployment. Physical DDL alone cannot demonstrate write behavior or universal enforcement. Moving these tests changes denominators and resolves zero implementation failures.',
    '- G19 contributes 37 representation and 37 discovery cells to the baseline only. W01 contributes 74 discovery cells outside the three discovery scopes. The exporter supplies the output format, and optional release metadata is checked only when supplied. Neither exclusion adds a pass. Representation of dbapi and info remains in API.',
    '- Review all 21 adopted decisions, including W01, in the linked examples. Acceptance of a rule does not establish independent recovery. Keep evidence-assisted and database-only results separate. The retest includes assisted controls for the 48 original schema gaps. It does not measure assisted fit across every database feature.',
    '', '## Failed checks by requirement', '',
    '| Scope | Finding | Representation | Discovery | Generation |',
    '|---|---|---:|---:|---:|',
]
for group in SCOPES + ('Metadata','Caller'):
    for rule in sorted({r for g,r,_ in rules if g==group}):
        link = 'gap-examples.md#g19' if rule=='G19' else 'architecture-c-options.md#'+rule.lower()+('a' if rule=='W17' else '')
        lines.append(f'| {group} | [{rule}]({link}) | ' + ' | '.join(str(rules[group,rule,s]) for s in STAGES) + ' |')
lines += ['', '## Provider breakdown', '', 'Each entry shows failed / applicable tests. A dash means no applicable test.']
for group in SCOPES:
    lines += ['', '### '+group, '', '| Provider | Representation | Discovery | Generation |', '|---|---:|---:|---:|']
    for p in names:
        keys = [(group,s,p) for s in STAGES]
        lines.append('| '+p+' | '+' | '.join(f'{failures[k]} / {counts[k]}' if counts[k] else '—' for k in keys)+' |')
lines += ['', 'Run `python3 compatibility/scopes.py --check` to verify this file against the workbook. Regenerate with `python3 compatibility/scopes.py`.']
report = '\n'.join(lines)+'\n'
path = base/'scopes.md'
if '--check' in sys.argv:
    assert path.read_text()==report, 'Regenerate scopes.md'
else:
    path.write_text(report)
print('Verified all scope totals and exclusions across',len(names),'providers.')

# DBAPI 0.1.0 gap reassessment

[Discovery and generation repair plan](discovery/README.md)

[52 cases](cases.md) · [Results and acceptance criteria](cases.json) · [551 reconciled pairs](pairs.json) · [Baseline](../remediation/README.md) · [Current spec](../../../SPEC.md) · [Workbook](../../../compatibility/DBAPI-0.1.0-three-measures.xlsx)

The reassessment covers 46 findings and six controls across 37 providers. The case counts, systemic risks and workbook pairs overlap. The [current regression suite](../../../tools/regression01.cjs) tests the local fixes. The historical 0.4.0 probe still uses a preserved generator and two old snapshots.

## Current disposition

| Cases | Assessment | Remaining verification |
|---:|---|---|
| 9 | Regression tested | C04, C05, C38–42, C45 and C46 passed bounded structural or engine checks. See below. |
| 2 | Shared temporal declaration | C07–08 now have temporal mode, period and history references. Verify history semantics on each provider. |
| 20 | Inline vendor logic | Bind the grammar to the correct declaration and verify behavior on the provider. |
| 10 | Named vendor entity at root | Verify identity, dependencies, target when attached and resource behavior. |
| 4 | Evidence needed | C21, C29, C36 and C43 require an explicit contract, observed order or diagnostics for unknown facts. |
| 1 | Outside schema | C47 requires historical row verification. |

## Fixes and test evidence

- **C04** accepts [Redis indexes](https://redis.io/docs/latest/commands/ft.create/) with multiple dependencies. Attached targets must identify a declaration. Missing references, nested groups and collection maps fail validation.
- **C05** accepts a nullable TEXT key on a regular SQLite rowid table. The exception excludes INTEGER, STRICT and WITHOUT ROWID in [the tested profile](https://www.sqlite.org/lang_createtable.html#the_primary_key).
- **C38–C42** cover physical names, included fields, local check dependencies, validation state, literals and selective SET NULL. A PostgreSQL parser rejects cross-column and unverifiable property predicates. Use owner-level constraints for those cases. PGlite catalog replay retained the included column and the deletion test preserved tenant 2 while clearing customer_id.
- **C45–46** accept LowCardinality(Nullable(String)) with nullable enabled, reject mismatched Array semantics and block unknown settings languages. This is a bounded type check.
- **C07–08** use [temporal fields](../../../SPEC.md#coverage-and-temporal-tables). The [SQL Server example](../../../examples/sqlserver/temporal.dbapi.yaml) has structural tests only.
- **Critical follow-up**. C42 passed the delete test. C10 still needs mask activation and role tests, C15 service exposure, C23 inherited authorization, C25 actual API authorization and C33 alias routing. The C25 serializer preserved null and empty strings separately.

## Migration evidence

[Flyway](../../../poc/flyway/README.md) reproduced the PostgreSQL and ClickHouse fixtures through fresh installs and upgrades on local servers. [Liquibase](../../../poc/liquibase/reverse/README.md) rendered offline plans and replayed them in PGlite and chDB. Both reverse comparisons matched normalized catalogs. Removing a generated change caused both fault checks to detect drift. ClickHouse incremental history still requires separate treatment. The test recovered a sum of 30 after an explicit backfill, compared with 20 before it.

## Workbook reconciliation

All 478 scored paths × 37 providers × three stages were scanned for Not fit. The separate runtime rows are excluded. The resulting union matches the Gaps sheet and all 551 prior pairs after mapping six channel and large-object entries to their new root paths. No pairs were added or removed. Only two stage ratings changed within this set. Redis and Valkey key-pattern actions changed from Fit native to NA for generation. Both still fail discovery.

| Measure | Not fit pairs | Interpretation |
|---|---:|---|
| Representation | 0 | A design estimate that includes opaque vendor definitions. |
| Discovery | 551 | Requires information the profile cannot fully infer. PostgreSQL 17 accounts for 17. |
| Generation | 9 | All nine also fail discovery. |

The nine generation gaps are constraint validation for DynamoDB, document validation for DynamoDB, Cosmos DB and Qdrant, property document validation for Cassandra and HBase, and property nullability for Cassandra, HBase and InfluxDB 3 Core. Separate database enforcement from application contracts. Refuse an unsupported enforcement promise.

**Scoring correction applied.** All three sheets mark PostgreSQL 17, Supabase and TimescaleDB security labels on collations NA. [PostgreSQL 17 SECURITY LABEL](https://www.postgresql.org/docs/17/sql-security-label.html) lists 16 other target categories represented in rows 136–152 but omits collations. Collations themselves remain valid entities. New audit fields appear in a separate worksheet without assumed scores.

## Five cross-cutting risks

| ID | Current rule and remaining action |
|---|---|
| X01 · Critical | Comparison requires equivalent complete scope. The coverage field records status, scope and visibility. Withhold removals without comparable inventory evidence. |
| X02 · High | One expression per position is intentional. Use a valid compound expression or enclosing definition. Block generation if grammar or placement is ambiguous. |
| X03 · Critical | The PoCs require stable identity or a reviewed rename pair. Liquibase drops require comparable complete scope plus explicit approval. |
| X04 · High | Missing pointers can fail resolution. Distinguish invalid kinds, excluded objects and valid late bindings. The map target regression now passes. |
| X05 · High | Verify historical population independently of materialization DDL. |

## Reproduce

From the dbapi directory with dependencies installed, run the following. The two audit scripts write only local JSON and Markdown results.

```sh
npm test
npm run test:viewer
node analytics/schema-gaps/probe.cjs
python3 analytics/schema-gaps/v01/matrix.py
node analytics/schema-gaps/v01/check.cjs
```

Run npm run test:flyway:offline for saved SQL, npm run test:viewer and npm run test:browser for viewer checks. See the linked migration guides for engine dependencies and fresh replay. The other 35 database profiles have no equivalent two-way migration verification. ClickHouse parsed the detailed example with EXPLAIN AST. Its hot_cold storage policy was not provisioned. The live replay used the separate migration fixture.

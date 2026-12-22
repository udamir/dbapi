# DBAPI diff to Liquibase

[DBAPI format](../../../SPEC.md) · [Forward conversion](../README.md) · [Generator](generate.cjs) · [Liquibase entry point](migrations/root.yaml)

**Nine changesets reproduced both target schemas. Two data issues remain.** The ClickHouse materialized view missed the historical amount of 10, and dropping a column removed its stored value of 42. The original migrations produced the same outcomes. An empty schema diff alone would have missed both.

| Artifact | PostgreSQL 17.5 | ClickHouse 26.11.1.1 |
|---|---|---|
| DBAPI versions | [Before](versions/postgresql.v1.yaml) → [After](versions/postgresql.v2.yaml) | [Before](versions/clickhouse.v1.yaml) → [After](versions/clickhouse.v2.yaml) |
| Planned operations | [4 changes](generated/postgresql.plan.json) | [5 changes](generated/clickhouse.plan.json) |
| Generated Liquibase | [PostgreSQL YAML](migrations/postgresql.yaml) | [ClickHouse YAML](migrations/clickhouse.yaml) |
| Liquibase update-sql | [Rendered SQL](generated/postgresql.sql) | [Rendered SQL](generated/clickhouse.sql) |
| Reconstructed DBAPI | [PostgreSQL](generated/postgresql.reconstructed.yaml) | [ClickHouse](generated/clickhouse.reconstructed.yaml) |
| Evidence and rejected scenarios | [Check results](generated/postgresql.check.json) | [Check results](generated/clickhouse.check.json) |
| Differences in exported catalog after normalization | 0 | 0 |
| Differences in DBAPI tree | 0 | 0 |
| Deliberately omitted changeset detected | buyer_idx | totals |

## What the generator recovered

The before and after documents use the same DBAPI format, `0.1.0`. The filenames identify the two checkpoints. PostgreSQL starts immediately after pg-orders. ClickHouse starts after ch-base. The target is the full prod fixture from the forward PoC. No user database or deployed changelog was used.

| Change | Source of intent | Verification |
|---|---|---|
| Both rename memo to note | Unique identical definition in the same table. Stable IDs take precedence when supplied. | Existing string “before” survived on both engines. |
| PG buyer_idx | Key expression, B-tree method and partial predicate | Catalog matched, including native expression and filter. |
| PG payload_idx | Local field, GIN and jsonb_path_ops | Catalog matched. The existing nested buyer ID survived. |
| Both create paid | Query text and table dependencies | PG paid total was 30. CH returned both paid rows. |
| CH drop obsolete | Explicit fixture-only approval for `#/tables/orders/properties/obsolete` | Without this approval the generator refuses to emit a changelog. |
| CH add payload | Native String and a literal default | Old row reads `{}`. This is a string, with no proved JSON contract. |
| CH totals | Query and storage layout with engine and settings clauses | SummingMergeTree definition matched. Historical rows required separate treatment. |

The generator takes two DBAPI documents, reviewed rename pairs, verified inventory scopes and approved drop pointers. When snapshots include `propertyOrder`, it appends new columns in the declared order and blocks a reorder of existing columns. It builds provider-specific SQL inside Liquibase YAML changesets. It does not read the original migrations. The fixture builder and verifier use the original SQL separately to obtain the starting database and the reference outcome.

## What was missing after generation

### Data and operational intent

1. **Historical aggregates.** A row worth 10 existed before the view. A second row worth 20 arrived after it. The source summed to 30 and the view to 20 in both migration paths. [The isolated probe](rows.py) inserted the known historical aggregate once and observed 30. The generated plan excludes this repair. In a real deployment identify the historical range, control concurrent writes, track completion and test retries. Repeating this fixture repair would double count.
2. **Recovery after DROP.** The removed UInt8 column contained 42. The operation has no automatic rollback. Recreating the column would not restore 42. Define an archive or restore plan before approving a real drop.
3. **Rename confidence.** Matching shapes cannot prove continuity. A removed text field and a different new text field can look identical. Check the recorded basis and supply stable IDs when names or meanings change.
4. **Original Liquibase history.** Generated IDs are deterministic hashes of engine, version labels, path and SQL. Author, checksum, file identity, original grouping, contexts, labels, preconditions, rollback logic and deployment history cannot be recovered from endpoint declarations. Use this as a new delta on the matching baseline. Never run it alongside the original delta on the same database.

### Coverage boundaries and improvements

| Gap | Current behavior | Next requirement |
|---|---|---|
| Data transformations | No inferred casts, business defaults, data cleanup or backfills | Explicit transition instructions keyed by source and destination pointers. Include verification queries and retry rules. |
| Unsupported DDL | Blocks table creation or removal, type changes, modified constraints, enum changes, existing index edits and view replacement | Add dependency ordering and per-engine transition rules with preflight checks. |
| Ambiguous or destructive changes | Duplicate IDs, ambiguous shape matches and unapproved drops block output | Bind approvals to baseline and target digests before deployment. Review name reuse and physical collisions. |
| ClickHouse storage | The totals view uses structured ordering and query fields with engine and settings fragments. | Replay against a fresh target and verify any required historical backfill separately. |
| Schema blind spots | The forward extractor does not enumerate every role, routine, policy, trigger, partition or distributed object | Inventory scope independently and gate publication on unclassified objects. |
| API-only changes | Actions and unsupported collections are blocked. Input metadata, view output declarations and type annotations may have no SQL translation. | Review the API contract separately. Report unresolved differences even when SQL succeeds. |
| Execution | Offline Liquibase renders SQL. Embedded PGlite and chDB execute the batches. | Verify real JDBC updates, locks, failure recovery, online index creation, replication and transaction boundaries on target versions. |

## How the checks work

[Fixtures](fixtures.cjs) capture the earlier catalogs and the existing target documents. [Verification](check.cjs) matches rendered changeset IDs and runs two independent paths, one from the full reference SQL and one from the earlier checkpoint plus the generated delta. It compares all exported catalog facts and the entire reconstructed DBAPI tree. For the sole generated CH inner table it normalizes the UUID in the name, owner links and CREATE text. Raw differences are listed in each report. Database versions, other native SQL, column ordering in the catalog and view definitions remain in the comparison.

The verifier removes one real changeset per provider and checks that drift appears at the expected location. It also checks no-op diffs, false flag omission, stable-ID renames and rejected changes. Seeded tests replay the generated and original deltas independently. The known CH gap is an expected assertion, so a passing test confirms the issue was reproduced. These checks cover the supplied snapshots and the catalog subset exposed by the forward extractor.

## Run locally

Follow the [Java, Node and Python setup](../README.md#reproduce). From the dbapi directory run

```sh
npm run test:reverse
```

[verify.sh](verify.sh) regenerates both migration files, renders them with Liquibase, runs the checks and compares all saved artifacts in a temporary copy. It leaves the published examples unchanged.

For the generator alone, install the Node dependencies from dbapi and run

```sh
cd poc/liquibase/reverse
node generate.cjs versions/postgresql.v1.yaml versions/postgresql.v2.yaml \
  '#/tables/orders/properties/memo->#/tables/orders/properties/note' > pg.delta.yaml 2> pg.review.json
node generate.cjs versions/clickhouse.v1.yaml versions/clickhouse.v2.yaml \
  '#/tables/orders/properties/memo->#/tables/orders/properties/note' '--verified-scope=#/tables/orders/properties' '#/tables/orders/properties/obsolete' > ch.delta.yaml 2> ch.review.json
```

Use only trusted, resolved, single-namespace catalog exports from this profile. Native expressions and DDL are executable input. Exit 2 indicates a blocked plan with no changelog on stdout. Invalid inputs can also raise errors. Check the process status before using redirected files. The approved pointer above applies only to the disposable fixture. For a new pair, replay independently against a copy of the exact baseline and compare it with the intended target before deployment.


## DBAPI 0.1.0 safeguards

Catalog exports retain the observed server version. The input file and replay diagnostics identify the migration revision. The exporter omits release metadata and sandbox database names. Look for coverage and unresolved details in the report.

The key gives the physical name unless `name` overrides it. An entry such as `customer_id: UInt64` expands to `customer_id: {type: UInt64}`. Local property lists use those keys. Cross-table foreign keys point to their target with a global pointer. Physical primary key names live in `constraints.primaryKey`. ClickHouse sorting stays in `layout` and implies no uniqueness.

Literal defaults stay in `default`. SQL formulas use `$default`, `$compute`, `$check`, `$where` or `$query` according to purpose. ClickHouse partitions use `terms` or `$terms`, and time-based expiry uses `$at`. Use `$keys` for the whole index list if any term requires SQL, including an operator class. A local clause such as `GRANULARITY 4` uses `$ext`. Independent vendor resources live in root `extensions` and fall outside these sales catalogs.

A unique identical match proposes a rename. Pass the reviewed source and destination as one quoted `#/path/from->#/path/to` argument, or retain an identical stable ID. A Liquibase column removal requires a verified inventory of both revisions and separate approval for the specific column. Pass `--verified-scope=#/tables/orders/properties` only after independently verifying both lists for the same database and visibility context.

The ClickHouse materialized view accumulates new inserts. Its creation does not reconstruct historical rows. Verify population independently. The detailed ClickHouse schema in examples requires a configured hot_cold storage policy with a cold volume. The portable migration fixture uses the local default storage environment.

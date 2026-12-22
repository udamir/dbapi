# Flyway SQL ↔ DBAPI 0.1.0

This proof of concept applies trusted versioned and repeatable SQL with Flyway, reads the resulting sales catalog and exports a [DBAPI schema](../../SPEC.md). A separate generator reads only the serialized DBAPI documents. One snapshot produces a fresh installation. Two snapshots produce an upgrade from the original V1.

For example, PostgreSQL's `recent_paid` index uses a plain column, an ordered term, an included column and a partial predicate.

```yaml
indexes:
  recent_paid:
    method: btree
    keys: [customer_id, {field: id, direction: desc, nulls: last}]
    include: [total]
    $where: (status = 'paid'::sales.status)
  payload_idx:
    method: gin
    $keys: [payload jsonb_path_ops]
```

## Results from local servers

| Engine | Source | Snapshots | Generated SQL | Evidence |
| --- | --- | --- | --- | --- |
| PostgreSQL 17.5 | [V1, V2, repeatable](inputs/postgresql/) | [V1](results/postgresql/v1.dbapi.yaml) · [Head](results/postgresql/head.dbapi.yaml) | [Fresh](results/postgresql/fresh/) · [Upgrade](results/postgresql/upgrade/) | [Report](results/postgresql/report.json) |
| ClickHouse 26.3.81.11 | [V1, V2, V3, repeatable](inputs/clickhouse/) | [V1](results/clickhouse/v1.dbapi.yaml) · [Head](results/clickhouse/head.dbapi.yaml) | [Fresh](results/clickhouse/fresh/) · [Upgrade](results/clickhouse/upgrade/) | [Report](results/clickhouse/report.json) |

Each path ran on its own empty server. Both generated paths matched the original head for every captured catalog field and the complete exported DBAPI document. Each second generated Flyway migrate applied zero scripts. An empty array in a report's steps records that run. The comparison excludes Flyway history and normalizes the UUID of ClickHouse's private backing table. Generated Flyway numbering is independent.

| Query or behavior | Original | Fresh | Upgrade |
| --- | --- | --- | --- |
| Both engines, paid view sum | 30 | 30 | 30 |
| Both engines, generated tax | 2 and 4 | 2 and 4 | 2 and 4 |
| PostgreSQL currency on both rows | EUR | EUR | EUR |
| ClickHouse payload on both rows | {} | {} | {} |
| ClickHouse materialized sum | 20 | 30 | 20 |

**Why the aggregate differs.** Original and upgrade insert a 10-unit order under V1 and a 20-unit order after the materialized view is installed. Only the second insert reaches the view. Fresh installs the entire schema before both inserts. The same final schema can produce different historical data. Decide separately whether old rows need backfill. The generator never assumes one. The two staged paths also check that the value written into memo survives the rename to note.

## Reproduce

Use Node 24+, Java 21 with JAVA_HOME set, and the following executables on PATH. The tested environment used macOS arm64, PostgreSQL 17.5 (initdb and postgres), the single clickhouse binary 26.3.81.11 and [Flyway CLI 10.22.0](https://repo.maven.apache.org/maven2/org/flywaydb/flyway-commandline/10.22.0/). Use the CLI's bundled PostgreSQL and ClickHouse plugins. Place [clickhouse-jdbc-0.9.0-all.jar](https://repo.maven.apache.org/maven2/com/clickhouse/clickhouse-jdbc/0.9.0/clickhouse-jdbc-0.9.0-all.jar) in its drivers directory. See [Flyway ClickHouse driver guidance](https://documentation.red-gate.com/flyway/reference/database-driver-reference/clickhouse-database). The runner sets clickhouse.jdbc.v1=true and compress=0 because the default JDBC compression failed during schema inspection here.

Run as a non-root user on a trusted single-user machine. Temporary servers allow passwordless loopback connections. SQL runs with local database administrator rights. The runner isolates data directories and ports, without isolating the host from untrusted code. Only use reviewed inputs. No production URL is accepted.

From the dbapi directory, install dependencies and run the checks.

```sh
npm install
npm run test:flyway:offline
npm run test:flyway
```

The offline check regenerates all eight SQL files in memory, compares bytes and verifies the recorded probes and rejection cases. The live test updates results after each successful engine run. It uses six temporary servers in sequence and removes their directories on normal completion or caught failures.

To convert a trusted fixture independently, start in dbapi/poc/flyway. Replace postgresql with clickhouse for the second engine.

```sh
engine=postgresql
out=$(mktemp -d)
node extract.cjs "$engine" "inputs/$engine" "$out/head.yaml"
node generate.cjs "$out/head.yaml" "$out/fresh"
node generate.cjs "$out/head.yaml" "$out/upgrade" "results/$engine/v1.dbapi.yaml" '#/tables/orders/properties/memo->#/tables/orders/properties/note'
```

Use **one** generated directory per migration lineage. Fresh stands alone. For upgrade, retain the exact original V1__orders.sql in the Flyway location and add the two generated files. Never mix them with the original later migrations. ClickHouse source V2 and V3 are combined into one upgrade. The generated repeatable owns the ordinary view. Review the printed rename and historical coverage warnings before use.

## Scope and gaps

- PostgreSQL covers enums, identity sequence options, generated columns, primary and foreign keys, checks, JSONB, expression and partial indexes, GIN operator classes, ordering, included columns and an ordinary view. A JSON object check and an indexed path cannot establish a full JSON Schema.
- ClickHouse covers MergeTree, partitioning, sort and primary keys, TTL, settings, a skipping index, array and nullable types, defaults, materialized columns, a check, an ordinary view and one owned SummingMergeTree materialized view.
- [Discovery](discover.cjs) uses the [PostgreSQL queries](../../tools/pg-catalog.cjs), ClickHouse system tables and a [shared catalog mapper](../liquibase/convert.cjs). No Liquibase runtime is involved. It is scoped to sales and simple dependencies. Objects outside the selected queries can be invisible. API actions, stable IDs and application contracts require separate declarations.
- [Generation](generate.cjs) targets these fixtures with simple lowercase identifiers, native expressions and a V1 baseline. Delta supports unique identical column renames, appended columns with defaults or nullability, added PostgreSQL indexes and the example views. Unique matching can mistake a replacement for a rename. Ambiguous matches, drops and many unsupported edits fail. The checks do not exhaustively validate arbitrary nested settings. Test unfamiliar schemas on a disposable server.
- Snapshots do not recover original scripts, checksums, callbacks, placeholders, undo operations, Java migrations, data transformations, sequence progress or deployment order. Flyway placeholder replacement is disabled. Preserve the original migration repository for historical replay. Catalog equality here applies only to the selected fields.


## DBAPI 0.1.0 safeguards

Catalog exports retain the observed server version. The input file and replay diagnostics identify the migration revision. The exporter omits release metadata and sandbox database names. Look for coverage and unresolved details in the report.

The key gives the physical name unless `name` overrides it. An entry such as `customer_id: UInt64` expands to `customer_id: {type: UInt64}`. Local property lists use those keys. Cross-table foreign keys point to their target with a global pointer. Physical primary key names live in `constraints.primaryKey`. ClickHouse sorting stays in `layout` and implies no uniqueness.

Literal defaults stay in `default`. SQL formulas use `$default`, `$compute`, `$check`, `$where` or `$query` according to purpose. ClickHouse partitions use `terms` or `$terms`, and time-based expiry uses `$at`. Use `$keys` for the whole index list if any term requires SQL, including an operator class. A local clause such as `GRANULARITY 4` uses `$ext`. Independent vendor resources live in root `extensions` and fall outside these sales catalogs.

A unique identical match proposes a rename. Pass the reviewed source and destination as one quoted `#/path/from->#/path/to` argument, or retain an identical stable ID. The Flyway upgrade profile rejects column drops.

The ClickHouse materialized view accumulates new inserts. Its creation does not reconstruct historical rows. Verify population independently. The detailed ClickHouse schema in examples requires a configured hot_cold storage policy with a cold volume. The portable migration fixture uses the local default storage environment.

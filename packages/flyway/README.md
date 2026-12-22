# @dbapi/flyway

Import a PostgreSQL or ClickHouse migration directory into a validated DBAPI 0.1.0 document, then generate SQL files in memory. Node.js 24+ supports both ESM and CommonJS entry points.

## Inspect SQL without execution

```ts
import { fromFlyway, toFlyway } from "@dbapi/flyway";

const { document, diagnostics } = await fromFlyway("./migrations", {
  engine: "postgresql",
  mode: "static",
});
const { files } = toFlyway(document);
console.log(Object.keys(files), diagnostics);
```

Static import reads one flat directory of regular SQL files. Numeric versions run first, then repeatable descriptions in lexical order. The reader rejects colliding versions, placeholders, callbacks and unknown files. Use `flywaySql(directory)` to inspect just the ordered SQL. The static DDL parser rejects unsupported statements. It cannot evaluate procedural code or infer effects of data changes.

## Replay a reviewed migration history

```ts
const { document, diagnostics, coverage } = await fromFlyway("./migrations", {
  engine: "clickhouse",
  namespace: "sales",
  trusted: true,
});
const initial = toFlyway(document);
console.log(initial.files, initial.reviews, coverage, diagnostics);
```

Catalog import runs Flyway against a disposable local database and reads one lowercase namespace. The return value also includes the captured catalog. Coverage and warnings remain separate from the document. For already rendered SQL, `replaySql(sql, { engine, namespace, trusted: true })` uses the same local servers without invoking Flyway.

Use a dedicated non-root, single-user worker with trusted executables and reviewed migrations. The servers listen on passwordless loopback ports. Migration code can access host resources with the worker's privileges. Temporary directories isolate database files only. No production connection string is accepted.

Install the relevant commands on PATH. PostgreSQL uses `initdb` and `postgres`. ClickHouse uses the `clickhouse` binary. Catalog import also needs `flyway`, Java, and the engine's JDBC plugin and driver. The test setup used Java 21, Flyway 10.22.0, PostgreSQL 17.5, ClickHouse 26.3 and clickhouse-jdbc 0.9.0. Engines may add their own storage defaults. The default Flyway history table is excluded from discovery in PostgreSQL public and ClickHouse default.

## Generate a reviewed upgrade

```ts
const result = toFlyway(nextDocument, {
  previous: previousDocument,
  version: "2026.12.1",
  approvals: ["#/tables/orders/properties/memo->#/tables/orders/properties/note"],
});
```

The version defaults to 1 for an installation and 2 for an upgrade. Choose the next unused version for an existing history. Ordinary catalog views are rendered as a repeatable script. File contents are returned to the caller for review and persistence.

Deltas require a shared default namespace. The planner supports appended nullable or defaulted columns, validated renames, new PostgreSQL indexes and selected view additions. A unique inferred rename requires the exact approval string. Unsupported drops, ambiguous renames, type changes and reordered properties abort generation. Initial catalog generation supports a broader set of entities, including PostgreSQL identities and ClickHouse MergeTree layouts. Incremental views do not backfill historical rows. Check review messages and replay generated migrations on representative data before deployment.

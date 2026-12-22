# @dbapi/liquibase

Render a trusted Liquibase changelog and discover a DBAPI 0.1.0 schema for PostgreSQL or ClickHouse. Generate a fresh YAML changelog or a reviewed upgrade in memory. Requires Node.js 24+.

## Import

```ts
import { fromLiquibase, liquibaseSql, toLiquibase } from "@dbapi/liquibase";

const options = {
  engine: "postgresql",
  namespace: "sales",
  contexts: "prod",
  trusted: true,
} as const;
const { document, diagnostics, coverage } = await fromLiquibase("./root.yaml", options);
const { yaml, notes } = toLiquibase(document);
console.log(yaml, notes, diagnostics, coverage);
```

Set `LB_CP` to an absolute Java classpath containing Liquibase, its dependencies and the selected database plugin, or supply `classpath` in the options. Use `java` to select an executable. The default is the JAVA environment variable or the java command. The reader runs Liquibase offline update-sql in the changelog directory with a temporary history file. Liquibase handles includes, changeset ordering, DBMS selection and context filters. `liquibaseSql(file, options)` returns rendered SQL only.

The default mode applies this plan on a disposable local server and inspects the selected namespace. Use `mode: "static"` to parse the rendered SQL without starting a database server. That mode still executes Java and requires trusted changelogs and plugins. Unsupported DDL fails static conversion. Neither mode reconstructs conditional behavior against an existing production database. Coverage, catalog evidence and diagnostics are separate from the schema.

For catalog replay, install PostgreSQL's `initdb` and `postgres` or the `clickhouse` binary on PATH. No Flyway executable is required. Run on a dedicated non-root, single-user worker. The temporary servers use passwordless loopback ports. Changelogs, native SQL and plugins can access host resources. Review them before setting `trusted: true`.

## Generate

```ts
const { changelog, yaml } = toLiquibase(nextDocument, {
  previous: previousDocument,
  approvals: ["#/tables/orders/properties/memo->#/tables/orders/properties/note"],
});
```

Fresh generation uses the same schema renderer as @dbapi/flyway, then creates one deterministic changeset per SQL statement. ClickHouse changesets disable transactions. A supplied previous document selects delta planning, which requires matching database metadata and a single default namespace. The planner supports selected column additions and renames, new indexes and new views. Unsupported changes throw before any partial plan is returned. A `BlockedMigration` exposes the list of blockers.

To authorize a column drop, separately verify the complete inventories on both sides. Include the exact column pointer in `approvals` and its parent properties pointer in `verifiedScopes`. Omitting either blocks the change. These inputs are attestations by the caller. The planner cannot recover dropped data, infer historical backfills or reconstruct rollback scripts from a schema snapshot. Inspect `notes` and test the generated changelog before deployment.

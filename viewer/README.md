# DBAPI 0.1.0 viewer

The viewer has 31 profiles including six operation migration examples. Open Operation migrations to inspect validation scopes, validator links and provider-specific commands.

The selector includes Flyway and Liquibase histories for PostgreSQL and ClickHouse, both Liquibase catalogs, SQL Server temporal tables and Redis search. Compare revisions to see when missing objects require investigation.

Grouped extensions are addressed by their collection and declaration key. Native payloads are displayed without following embedded DSL strings as DBAPI links.

[Open the offline viewer](index.html) · Desktop screenshots · [PostgreSQL](postgresql.png) · [ClickHouse](clickhouse.png) · [Operation](split-orders.png) · [Comparison](review.png)

The viewer expands single-property constraints into the owner map before resolving links or comparing revisions. YAML shows the composed authoring form, retaining nested constraints. A move between equivalent forms has no effect on comparison. Single-field primary keys, foreign keys, checks, unique and not-null constraints appear under their fields. Composite foreign keys link each participating property to its target. Composite primary and unique keys, covering constraints and checks without explicit dependencies stay with the owner.

The viewer preserves vendor type strings and resolves enum, domain and named type pointers. Schemaless fields with no type show “undeclared”. Embedded JSON Schemas retain their own syntax.

The initial screen opens PostgreSQL orders. The selector includes both detailed schemas, all 13 Orders documents, split SQLite, PostgreSQL and ClickHouse Flyway snapshots and a separate PostgreSQL change demo. The comparison demo derives a simulated 2.2.0-preview from 2.1.0. Select **Compare previous** for the projected diff or **DB impact** for the underlying declaration changes. A single snapshot has no predecessor.


The builder discovers documents named `*.dbapi.yaml`, `*.dbapi.yml` or `*.dbapi.json` under `examples/<provider>/`, plus the split SQLite entry. The reader runs at build time. The resulting HTML opens offline.

## Build

Run from the DBAPI package root with Node.js 24 or later. All code, fixtures and pinned dependencies are local to the package.

```sh
npm ci --ignore-scripts --legacy-peer-deps
npm run viewer
npm run test:viewer
```

To build a separate local report, pass one or more files in chronological order. File paths are relative to the current directory.

```sh
npm run viewer -- poc/flyway/results/postgresql/v1.dbapi.yaml poc/flyway/results/postgresql/head.dbapi.yaml
```

Open [local/index.html](local/index.html). Use distinct info.version values or distinct file names when release metadata is absent. Only use snapshots of the same API with comparable scope. The next local build overwrites this separate report. The generated page embeds the supplied declarations, including command text and native settings. Keep sensitive catalogs private.

## Scope

[The reader](reader.mjs) uses the existing local include resolver and flag rules. It maps declarations into api-doc-viewer definitions at build time. Commands are displayed as data. YAML shows the composed document. External schema references in the YAML still require their source files. Unsupported details may appear as generic values. Generated examples are illustrative.

The host uses api-smart-diff for structural differences and a separate projected comparison. Stable IDs identify entities and properties in their respective groups. DB impact shows original paths with normalized flags. It does not infer ambiguous renames, prove physical compatibility, or execute migrations.

[Browser smoke tests](browser.cjs) require Playwright and local Chrome. Run `npm run test:browser` after rebuilding. This visits the gallery, checks selected field and reference values, exercises both comparison modes and refreshes the screenshots.

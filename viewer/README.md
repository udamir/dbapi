# DBAPI 0.1.0 viewer

The viewer includes 37 provider schemas, Orders workflows and six operation migration examples. Open Operation migrations to inspect validation scopes, validator links and provider-specific commands.

The selector includes Flyway and Liquibase histories for PostgreSQL and ClickHouse, both Liquibase catalogs, SQL Server temporal tables and Redis search. Compare revisions to see when missing objects require investigation.

Grouped extensions are addressed by their collection and declaration key. Native payloads are displayed without following embedded DSL strings as DBAPI links.

[Open the offline viewer](index.html) · Desktop screenshots · [PostgreSQL](postgresql.png) · [ClickHouse](clickhouse.png) · [Operation](split-orders.png) · [Comparison](review.png)

Open **YAML** and choose **Source YAML** to see the composed authoring form or **Expanded YAML** to inspect the paths used in review. Both views support downloading. Comparisons use expanded declarations so compact and expanded spellings compare equally. Primary-key markers, foreign-key links and checks on known individual fields appear with those properties. Named keys and multi-property constraints stay with their owner. A composite foreign key displays its ordered mapping under the first source field and links each participating field to its target. An implicit reference resolves in target primary-key order. Index terms display local names, paths, ordered native `$keys` and options. A check uses `$check`, a computed property uses `$compute` and a grouped resource uses `$definition`. Routine parameters follow their declared order. Default values and default expressions have separate labels. Operation inputs use their binding keys.

The viewer preserves vendor type strings and resolves enum, domain and named type pointers. Schemaless fields with no type show “undeclared”. Embedded JSON Schemas retain their own syntax.

The initial screen opens PostgreSQL orders. The selector includes the detailed schemas, Orders documents, split SQLite, PostgreSQL and ClickHouse Flyway snapshots and a separate PostgreSQL change demo. The comparison demo derives a simulated 2.2.0-preview from 2.1.0. Select **Compare previous** for the projected diff or **DB impact** for the underlying declaration changes. A single snapshot has no predecessor.


The builder discovers documents named `*.dbapi.yaml`, `*.dbapi.yml` or `*.dbapi.json` under `examples/<provider>/`, plus the split SQLite entry. The reader runs at build time. The resulting HTML opens offline.

## Build

Run from the DBAPI package root with Node.js 24 or later. All code, fixtures and pinned dependencies are local to the package.

```sh
pnpm install --frozen-lockfile
pnpm run viewer
pnpm run test:viewer
```

To build a separate local report, pass one or more files in chronological order. File paths are relative to the current directory.

```sh
pnpm run viewer -- poc/flyway/results/postgresql/v1.dbapi.yaml poc/flyway/results/postgresql/head.dbapi.yaml
```

Open [local/index.html](local/index.html). Use distinct info.version values or distinct file names when release metadata is absent. Only use snapshots of the same API with comparable scope. The next local build overwrites this separate report. The generated page embeds the supplied declarations, including command text and native settings. Keep sensitive catalogs private.

## Scope

[The reader](reader.mjs) uses the existing local include resolver and flag rules. It maps declarations into api-doc-viewer definitions at build time. Commands are displayed as data. YAML shows the composed document. External schema references in the YAML still require their source files. Unsupported details may appear as generic values. Generated examples are illustrative.

The host uses api-smart-diff for structural differences and a separate projected comparison. Stable IDs identify entities and properties in their respective groups. DB impact shows expanded paths with normalized flags. It does not infer ambiguous renames, prove physical compatibility, or execute migrations.

[Browser smoke tests](browser.cjs) require Playwright and local Chrome. Run `pnpm run test:browser` after rebuilding. This visits the gallery, checks selected field and reference values, exercises both comparison modes and refreshes the screenshots.

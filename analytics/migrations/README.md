# Building DBAPI from migration history

[37 database profiles](providers.md) · [Source matrix](../../compatibility/DBAPI-migrations.xlsx) · [Rebuilt PostgreSQL document](rebuilt.dbapi.yaml) · [Evidence](evidence.json)

**Recommendation.** Version a small public contract alongside migrations. At each target revision, run the real migration engine against an isolated baseline, inspect the resulting database, and merge the contract. Publish a complete DBAPI document only for a declared scope that passes the checks below. This lets a reviewer start from a checkout without connecting to production.

Migration history can reconstruct native declarations when the starting state, execution inputs and effects are reproducible. Even perfect SQL replay cannot tell whether a bigint is returned as a string, which JSON properties are promised to clients, or which operations the API enables. Two applications can share identical DDL and answer all three questions differently. Store these decisions in the revisioned contract. For a database without a closed schema the contract may describe most of the public interface.

## Coverage and evidence

The [inventory](providers.json) chooses one primary route per database. **21** have a named runner in this assessment, **9** use project-ordered scripts and **7** use archived manifests. These are implementation choices. A supported driver alone makes no guarantee about migration semantics, metadata visibility or DBAPI extraction. Verify the pinned product, edition and connector before implementation. Each profile links to the relevant documentation and gives an acceptance test.

The workbook preserves all 134 Option B paths and 37 columns. Across 1,807 applicable cells, 419 start from a catalog, 701 need mixed evidence, 504 call for a contract and 183 come from build configuration. The other 3,151 cells retain NA. These are design estimates by path, not percentages of a schema that can be generated. For example, a single functions row may stand for hundreds of routines. A partial mapping needs interpretation even when the underlying object is easy to inspect.

Keep one common document. Group independently addressable objects by kind. Nest owned members and place provider details in the owning entity's options. Terms such as layout and temporal in the profiles describe mapping proposals where the current draft lacks a typed field. Keep raw SQL, service responses, migration ledgers, provenance and diagnostics in separate build artifacts. Do not introduce top-level provider collections.

## Specify the question before replay

| Target | Required inputs | Result |
|---|---|---|
| Repository revision | Immutable checkout, selected heads, baseline, environment, runner configuration and contract from that revision | Intended schema at that revision |
| Applied revision | Actual successful execution sequence, original file contents including repeatables and callbacks, parameters, checkpoints, data prerequisites and contract | Reconstructed deployment if evidence is sufficient |
| Live state | Consistent read of the target catalogs and service configuration under a known principal | Observed snapshot within that principal's visibility |
| Change review | Independently build both revisions, then compare normalized declarations and dependency graphs | Public changes and affected tests. Compare applied and live separately for drift |

A baseline marker, stamped head or current version number cannot supply missing objects. Require a reproducible snapshot or all earlier scripts. A current repeatable view definition cannot reproduce an earlier release if its original text was lost. Report that historical target as unresolved. Never silently substitute the latest checkout or a live database.

## How to integrate migration engines

| Adapter | Resolve and execute | DBAPI implications |
|---|---|---|
| [Flyway](https://documentation.red-gate.com/flyway/flyway-concepts/migrations) | Resolve configured locations, versions, target, baselines, placeholders and callbacks. For deployment reconstruction respect installed order, undo and out-of-order runs. Archive [repeatable revisions](https://documentation.red-gate.com/flyway/flyway-concepts/migrations/repeatable-migrations). | A repeatable can replace a view or routine without advancing its version. Bind the last effective body and retain prior digests outside DBAPI. Keep native connector semantics for non-SQL scripts. |
| [Liquibase](https://docs.liquibase.com/oss/user-guide-4-33/what-is-a-changelog) | Resolve includes, logical path, author and id, contexts, labels, parameters, DBMS filters and preconditions. Capture actual execution type and [runOnChange](https://docs.liquibase.com/oss/reference-guide-4-33/changelog-attributes/runonchange). | Structured changes give useful rename and ownership evidence. MARK_RAN can record a skipped change. Verify every effect including custom changes and raw SQL. |
| [Prisma Migrate](https://www.prisma.io/docs/orm/v7/prisma-migrate/understanding-prisma-migrate/shadow-database) | Replay committed SQL against a disposable database with the right provider and baseline. Preserve mapped model names separately. | Read [custom SQL features](https://www.prisma.io/docs/orm/v7/prisma-migrate/workflows/unsupported-database-features) such as triggers from the catalog. A model file alone can omit them. MongoDB schema push needs its own revision archive. |
| [Alembic](https://alembic.sqlalchemy.org/en/latest/api/commands.html) | Resolve the revision graph, dependencies, selected heads and merges using the pinned Python environment. Distinguish stamp from upgrade. | Batch operations may rebuild tables. Preserve explicit rename evidence. Inspect results of execute calls and data-dependent code. |
| [Django](https://docs.djangoproject.com/en/dev/ref/migration-operations/) | Use the migration graph with historical models, routers, aliases, replacement migrations and recorded fake applications. | SeparateDatabaseAndState can deliberately diverge. Inspect RunSQL and RunPython effects. Keep client names in the contract when they differ from physical names. |
| [EF Core](https://learn.microsoft.com/en-us/ef/core/managing-schemas/migrations/) | Pin DbContext, provider and assembly. Execute the chosen migration chain or an idempotent script against its intended starting state. | The model snapshot supports generation. Capture provider annotations, computed fields, filtered indexes and raw SQL effects from the result. |
| [golang-migrate](https://github.com/golang-migrate/migrate/blob/master/README.md) | Pin the source and database drivers. Resolve direction and target. Investigate dirty state and any forced version before replay. | Archive a full execution journal when deployment order matters. A version and dirty flag alone cannot reconstruct edited scripts. |
| [Atlas](https://atlasgo.io/versioned/checkpoint) | Validate the versioned directory and pinned checkpoint. Resolve environment expressions and replay its suffix. | Checkpoint can recover state while losing earlier rename evidence. Retain the prior identity map. |
| [SQL projects](https://learn.microsoft.com/en-us/sql/tools/sql-database-projects/concepts/schema-comparison) | Resolve target baseline, DACPAC, publish options, variables and pre/post scripts. Archive the applied plan. | Desired state and deployed state can differ when additional objects are retained. Classify them by scope. |
| [Supabase](https://supabase.com/docs/guides/deployment/database-migrations), [PocketBase](https://pocketbase.io/docs/js-migrations/) and [Neo4j-Migrations](https://neo4j.com/labs/neo4j-migrations/) | Use native tooling with a pinned platform baseline, hooks and service configuration. | Inspect exposed schemas and policies, collection IDs and API rules, or graph constraints and index readiness respectively. |
| Script and manifest adapters | Record ordered command bodies, service versions, resolved resource IDs, completed jobs, deletions and each deployed manifest. | A template change may affect only future resources. Inspect effective resources, aliases, rules and validation separately. |

## Proposed build protocol

1. **Lock inputs.** Store target, baseline digest, runner and server versions, extension versions, ordered history, content hashes, effective settings, role, namespace search path, deterministic seeds and contract digest. Use credential references. Preserve the runner's own checksums separately from archive hashes.
2. **Replay safely.** Treat scripts and callbacks as executable code. Use disposable isolated resources without production credentials. Block external effects or supply recorded test doubles. If a necessary dependency is unavailable, mark the affected scope unresolved. Use the runner's transaction, delimiter, batch and retry semantics. A failed nontransactional step requires a new clean environment.
3. **Observe final state.** Wait for distributed DDL, service provisioning and index jobs. Capture a consistent catalog snapshot or fence writes. Record which objects the principal can inspect. Distinguish absent, inaccessible, unsupported and intentionally excluded. Retain statement traces or intermediate snapshots if rename lineage is important.
4. **Map and reconcile.** Bind physical scope, name, kind and overload signature to declaration keys. Reject collisions and stale contract references. A contract may narrow the public surface but cannot rewrite observed native facts. Record weaker database enforcement honestly. Normalize expressions only with a dialect-aware parser. Preserve opaque bodies with their language and digest.
5. **Resolve identity and dependencies.** Match stable IDs first, then explicit rename evidence and scoped keys. For remaining unmatched objects pair a unique identical canonical definition as a rename. Keep ambiguous candidates separate. Explicit drop and recreation takes precedence over similarity. Preserve nested member paths, SQL references and unresolved dynamic dependencies. Use local keys where unambiguous and JSON Pointer elsewhere.
6. **Publish and review.** Validate schema, references and coverage. Compare deterministic clean builds and the previous-version upgrade path. Execute opted-in actions and custom operation tests with representative good and bad inputs. Emit a snapshot, evidence, coverage findings and a separate change report. Use [ASpec specification migrations §§17–20](../architecture/04-aspec-migrations.md) for pure document changes. Applying a document diff must never execute database scripts.

### Conversion rules

| Observed effect | Destination | What the mapper must retain |
|---|---|---|
| CREATE, ALTER, DROP, conditional DDL | Final object in its group or absence | Last effective state. Keep dropped names and skipped steps only in history. |
| Schema move, rename, overloaded function | Entity scope, name, id and signature | Map quoted names and argument types. Never use an engine-local object ID as a portable ID. |
| Column, enum, domain, composite, JSON document | properties, types, domains and components.schemas | Preserve order, native type, nullability, missing vs null, generated expression, default and validation boundaries. A JSON check is evidence for specific rules only. |
| Key, index, constraint, partition | Nested keys, indexes and constraints or tables.*.partitionOf | Preserve key order, predicates, included columns, opclasses, validation and enforcement. Derive backing indexes and identity sequences under owners. Keep independently managed sequences separate. |
| View, materialization, procedure, trigger | views, materializedViews, functions, procedures or owner.triggers | Capture definition, result shape, security mode, refresh strategy and dependencies. Keep a materialization's destination distinct from its source. |
| Role, grant, policy, service rule | roles, memberships, grants and nested policies | Preserve principal scope, grant options, policy inheritance and default privileges. Keep authorization distinct from workflow actions. |
| Search mapping, alias, vector index, key prefix | collections, aliases, nested indexes and keyPatterns | Record analyzer, dimension, distance and routing where available. Author key grammar and open payloads. Samples cannot establish requiredness. |
| DML, backfill, runtime setting | Evidence, or declarations if there is a lasting metadata effect | Exclude row values, offsets and counters. Reproduce writes that create dynamic fields or determine conditional DDL. |
| Client query, input binding, codec | operations, actions, serialization and reusable schemas | Require explicit exposure. A routine or grant alone does not authorize generating a workflow action. |

### When the word complete is justified

Use a coverage ledger keyed by scope and kind. For every in-scope native object or member record a declaration pointer, owner-derived status, or an explained exclusion. Record the reverse mapping for each emitted declaration, including the source revision of every authored field. Reject unknown kinds, hidden bodies, unsupported required options, conflicts, orphaned pointers and unresolved dependencies on the strict path. Keep a partial draft for diagnosis. A successful runner exit is only one check.

A **native snapshot** requires a verified baseline, replay and catalog coverage within scope. A **public snapshot** additionally requires a version-matched contract, resolved client bindings and passing compatibility tests. A **deployment match** additionally requires a drift comparison against an independently observed target. These are separate claims. A CI build may establish the first two without access to a deployment.

## Executable PostgreSQL 17 example

[Input plan](example/plan.json) · [V1](example/V1__orders.sql) · [V2](example/V2__indexes.sql) · [Repeatable view](example/R__receipts.sql) · [Contract](example/contract.yaml) · [Builder](rebuild.cjs)

Run from this directory with Node.js and the following isolated dependencies.

```sh
deps=$(mktemp -d)
npm install --prefix "$deps" --ignore-scripts --no-audit --no-fund @electric-sql/pglite@0.3.14 yaml@2.9.1 ajv@8.20.0
NODE_PATH="$deps/node_modules" node rebuild.cjs --verify
```

The example reads an explicit Flyway-style file order in PGlite. It does not invoke Flyway. V1 creates the enum, table, generated column, primary key and JSONB check. V2 drops a transient column and renames an expression index. The repeatable installs the receipts view. The builder reads [PostgreSQL catalogs](https://www.postgresql.org/docs/17/catalogs-overview.html) with [deparser functions](https://www.postgresql.org/docs/17/functions-info.html), then attaches the contract. The companion supplies API metadata, stable ID, read opt-in, bigint encoding, the JSON Schema and both operations. Logical keys, dependency edges and the mapping from this particular JSONB field to object are fixture conventions in the mapper.

The verification run compared 15 catalog rows against an independent replay of [the reference DDL](../postgres.sql). It compared visible column order after a drop, checked two clean builds for identical documents, validated the grouped [0.1.0 schema](../declarations.schema.json), checked unresolved references, exercised createOrder and byBuyer, and rejected a missing buyer ID in both JSON Schema and PostgreSQL. It also checked missing contract, incorrect order and corrupt digest failures.

**Limits.** This is a fixed sales example. It emits the repository's executable grouped draft with native expressions. The broader Option B matrix is a design proposal. The example uses known object names, one primary key and single-term indexes. It does not enumerate every PostgreSQL kind, prove general JSON Schema equivalence, implement an engine history resolver or test any live deployment. The other 36 database routes are analysis and proposed acceptance checks. For production, expand the catalog mapper and coverage ledger before treating arbitrary migrations as complete.

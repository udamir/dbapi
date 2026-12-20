# DBAPI Option B improvements

[Option D reference syntax](../../SPEC.md) uses quoted `#/…` fragments, named parameters and external files. See the [split example](../../examples/split/dbapi.yaml). The original Option B examples below are comparison fixtures.

The 13 examples use `required` and `nullable` for storage and separate JSON Schemas for operation inputs. See the [37-database review](../field-semantics/README.md) for exceptions. The original comparison workbook uses the earlier field names.

[Comparison workbook](../../compatibility/DBAPI-format-options.xlsx) · [Migration research](../migrations/README.md) · [Example index](#example-index) · [Run the checks](#verification)

**Recommend B3 for the authoring workflow and B2 for the shared entity vocabulary.** A reviewer gets one resolved DBAPI snapshot per revision. A migration adapter owns the physical declarations. The API author owns the meaning of exposed operations, the promised payload and the representation on the wire. The two inputs can live in separate files. Consumers need only the resolved document.

## Decision matrix

| Question | B1 • Validate Option B | B2 • Add shared semantics | B3 • Assemble and test contracts |
|---|---|---|---|
| What changes? | Stricter validation, no new fields | B1 plus typed declarations for semantics shared across providers | B2 plus typed operation effects and results, with an explicit composition process |
| Main benefit | Smallest upgrade cost | Reviewers can compare the same guarantee across providers | A replayed schema and authored public API can be reviewed and tested together |
| Main risk | Meaning stays hidden in provider code | More fields, incomplete evidence for runtime behavior | A stale binding can attach an operation to the wrong entity |
| Migration output | Candidate document for manual review | Generated typed declarations | Generated declarations plus reviewed contract → single published file |
| Single-record operation | Validate the request syntax | Check uniqueness, enforcement and null rules | Also require safe addressing, preconditions, completion and decoding |
| Full fits across 1,807 applicable cells | 1,282 (70.9%) | 1,312 (72.6%) | 1,329 (73.5%) |
| Unresolved partial fits | 525 | 495 | 478 |

The three options are cumulative. The workbook preserves the 134 original paths and 37 databases so the denominator stays comparable. Each option has its own sheet. A fit covers the specific example in the earlier assessment. Partial and not receive zero credit. NA is excluded. The summary divides total fits by applicable cells, so common paths have more weight. The Fields sheet maps new subfields to the original paths. Decisions lists the original example, limitation, evidence source and verification for every partial, including the 47 proposed upgrades. The estimates measure representability. They do not measure extraction success.

For example, B2 gives a sparse unique index an explicit membership rule, so a missing field can be excluded. B3 can describe an update that requires a revision token. Neither can prove which policies are active in a live session. Those cases stay partial. Separating contract inputs does not earn automatic coverage credit.

## Shared format

Keep independent collections such as tables, views, functions, types, collections and keyPatterns. Use database.defaultNamespace with entity overrides and ordered scope when needed. Nest owned indexes, constraints, triggers and policies. Keep independently addressable partitions under tables with partitionOf. Derive a primary key's backing index under its owner. Vendor fields stay in entity or member options. Keep engine execution history and credentials outside DBAPI.

| Field | Declaration rule | Review consequence |
|---|---|---|
| shape, required and nullable | Open or closed shape. A required member must exist. A nullable member can store null. Both flags default to false. Column existence follows from the SQL row shape. | Compare omission and explicit null separately. Check defaults and operation inputs before classifying a write change. |
| properties.*.enum.values | Ordered entries have a key, label and optional native code. Ordinal follows sequence order. | Compare codes and ordering as well as added and removed labels. |
| keys.* | Ordered fields, purpose identity or layout, unique and validation.mode. Use source for system fields or template parameters. | A layout key or informational primary key cannot justify a generated single-row mutation. |
| validation | native, conditional, informational, external, none or unknown. Link via to named declarations, require conditions for conditional enforcement. | No inference from mere existence of a check. Verify relevant predicates and settings. |
| indexes.*.membership | Declare scope, NULL comparison and excludedWhen separately from unique. | Include partition scope and any sparse predicate when evaluating a lookup. |
| serialization | Record encoding, envelope, byte order or codec reference. | Compare the actual client representation, including byte-oriented data. |
| document | Link a reusable JSON Schema and its enforcement evidence. | Check missing and explicit null independently at the database and application boundaries. |
| materializedViews.*.refresh | Identify producer, target, trigger and optional refresh window. | A synchronous view and a periodically refreshed projection have distinct freshness guarantees. |
| operations.*.effect | Declare mode, completion and, when needed, expected matches and preconditions. | Require revision tokens or existence checks before conditional writes. |
| operations.*.result | Declare cardinality, schema, decode and optional cursor or delivery mode. | Treat a list, a page, a stream and a single value differently. Validate each decoded row. |

Local keys resolve inside unambiguous collections. Use JSON Pointer elsewhere, including for nested members. For example, `#/tables/Orders/properties/payload` points to storage and `#/components/schemas/Payload/properties/channel` to the public member. Endpoints of the same dependency can have different owners. Preserve native expressions when a structured representation would lose information.

### Composition and migration rules

1. Replay a pinned revision and capture native facts. The example native.yaml files are authored fixtures showing the expected adapter output. The [PostgreSQL migration proof](../migrations/rebuild.cjs) demonstrates actual replay for a separate sales schema.
2. Resolve a stable ID first when available, otherwise use collection, parent and declaration key. Reconcile moves before merging. Treat a unique identical unmatched definition as a rename during review. Never guess between multiple candidates.
3. Recursively merge disjoint object members. Identical leaves are allowed. Conflicting leaves or ordered arrays stop the build. Require an explicit binding for new native entities. Contract-only patterns such as Redis keys need no table. Keep per-pointer provenance and unknowns in build evidence.
4. Link references and check every claimed guarantee. Enforce the public contract before binding inputs. Generate no CRUD actions by default. In these examples actions is empty and only saveOrder and findOrder are callable.
5. Compare resolved snapshots, select tests through reads and writes, then verify the affected paths. A missing migration, partial catalog or hidden body must remain visible as an unresolved build finding.

### Storage and operation inputs

The examples use **0.2.0-proposal**, an experimental format distinct from the existing 0.1.0 validator. Keep declaration keys, stable IDs and defaults when converting an older draft. Derive stored existence from the database or contract. A write that supplies a default can still produce a required, non-null field. Leave unverified facts unresolved during import.

| Example | Stored field | Write behavior |
|---|---|---|
| PostgreSQL and Supabase payload | Fixed column, non-null | saveOrder omits payload. The database supplies the channel default. |
| MongoDB buyer | required true, nullable false | The BSON validator and the public input both require a string. |
| Redis buyer | required false, nullable false | A hash field may be absent. The public writer supplies UTF-8 bytes. |
| DynamoDB buyer and Elasticsearch buyer | required false, nullable true | The public writer requires a non-null string even though storage permits a missing or null member. |

JSON Schema components and BSON validators retain their object-level required arrays. The saveOrder input requires order_id, buyer and state on every provider. The findOrder input requires only order_id. The [patch example](../field-semantics/README.md#suggested-declaration) illustrates how an update can omit unchanged fields. No additional actions are enabled.

## Example index

The [2026 Stack Overflow database survey](https://survey.stackoverflow.co/2026/technology/data/databases) supplies the first twelve environments by reported developer use. ClickHouse is included from the original project scope. Each link opens a complete contract for the same orders use case. Scope includes setup, store, fields, access key, applicable checks and indexes, two operations, input and result schemas and a workflow. For a broader catalog of PostgreSQL kinds see the [existing comprehensive 0.1.0 example](../postgres.complete.dbapi.yaml).

| Resolved example | Setup and binding | What to verify | Reference |
|---|---|---|---|
| [PostgreSQL 17](examples/postgresql/orders.dbapi.yaml) | [Setup](examples/postgresql/setup.sql) · Run in an empty trading database as schema owner. JSONB has a channel default, a check and a GIN index. | A missing channel fails the check. Adding required properties to Payload also needs new enforcement evidence. | [Vendor](https://www.postgresql.org/docs/17/datatype-json.html) |
| [SQLite](examples/sqlite/orders.dbapi.yaml) | [Setup](examples/sqlite/setup.sql) · Use main on a STRICT-capable build. Explicit NOT NULL and PRIMARY KEY secure the single-row lookup. | Removing NOT NULL on an ordinary non-STRICT rowid table can undermine that guarantee. | [Vendor](https://www.sqlite.org/stricttables.html) |
| [MySQL 8.4](examples/mysql/orders.dbapi.yaml) | [Setup](examples/mysql/setup.sql) · Create sales first. Use strict SQL mode, InnoDB, positional parameters and utf8mb4_bin. | Check duplicate rejection, truncation policy and actual check enforcement. | [Vendor](https://dev.mysql.com/doc/refman/8.4/en/create-table-check-constraints.html) |
| [Redis](examples/redis/orders.dbapi.yaml) | [Setup](examples/redis/setup.yaml) · Select DB 0 on standalone Redis. No DDL. Reserve the orders prefix. HSET merges fields and HMGET returns an ordered pair. | Raw writers can bypass validation. Repeated save replaces buyer and state without clearing unknown fields. | [Vendor](https://redis.io/docs/latest/commands/hmget/) |
| [SQL Server](examples/sqlserver/orders.dbapi.yaml) | [Setup](examples/sqlserver/setup.sql) · Connect to trading with dbo available. Bind named varchar parameters using a driver or sp_executesql. | Changing collation can change key equality. Confirm constraints remain enabled and trusted. | [Vendor](https://learn.microsoft.com/en-us/sql/t-sql/statements/create-table-transact-sql) |
| [MariaDB](examples/mariadb/orders.dbapi.yaml) | [Setup](examples/mariadb/setup.sql) · Create sales first. Use strict SQL mode and enable check_constraint_checks. Bind the three positional values. | Disabling checks changes accepted writes without changing the table definition. | [Vendor](https://mariadb.com/docs/server/reference/sql-statements/data-definition/constraint) |
| [MongoDB](examples/mongodb/orders.dbapi.yaml) | [Setup](examples/mongodb/setup.yaml) · Run the commands against sales in order. The server validates BSON. A unique index protects the public order ID. | Default _id is independent. Check the writeErrors array even when the command itself succeeds. | [Vendor](https://www.mongodb.com/docs/manual/core/schema-validation/specify-json-schema/) |
| [Elasticsearch](examples/elasticsearch/orders.dbapi.yaml) | [Setup](examples/elasticsearch/setup.yaml) · Create the index with the mapping. Use the same input for _id and order_id with default routing and real-time GET. | Strict mapping rejects additional fields. It does not enforce required fields or equality between _id and order_id. | [Vendor](https://www.elastic.co/docs/api/doc/elasticsearch/operation/operation-create) |
| [Oracle 21c](examples/oracle/orders.dbapi.yaml) | [Setup](examples/oracle/setup.sql) · Connect as SALES. Use positional VARCHAR2 binds and commit before reading on another session. | Unquoted identifiers fold to uppercase. Empty strings can become NULL. Normalize result labels. | [Vendor](https://docs.oracle.com/en/database/oracle/oracle-database/21/sqlrf/CREATE-TABLE.html) |
| [DynamoDB](examples/dynamodb/orders.dbapi.yaml) | [Setup](examples/dynamodb/setup.yaml) · Bind account and region externally. Remove action from the SDK request and wait for ACTIVE. Use a strongly consistent base-table read. | Conditional PutItem rejects replacement. Other writers can supply missing or ill-typed non-key attributes. | [Vendor](https://docs.aws.amazon.com/amazondynamodb/latest/APIReference/API_PutItem.html) |
| [Supabase](examples/supabase/orders.dbapi.yaml) | [Setup](examples/supabase/setup.sql) · Use direct PostgreSQL as the table owner on an empty test project. RLS is enabled with no client policies. | The owner workflow succeeds. A normal reader with SELECT sees no rows. No hosted REST exposure is implied. | [Vendor](https://supabase.com/docs/guides/database/postgres/row-level-security) |
| [BigQuery](examples/bigquery/orders.dbapi.yaml) | [Setup](examples/bigquery/setup.sql) · Substitute the sandbox project in setup and commands together. Precreate sales and bind STRING parameters. Wait for query jobs. | The key is informational. Validate uniqueness before ingestion. Duplicate rows violate optimizer assumptions. | [Vendor](https://cloud.google.com/bigquery/docs/primary-foreign-keys) |
| [ClickHouse](examples/clickhouse/orders.dbapi.yaml) | [Setup](examples/clickhouse/setup.sql) · Precreate sales. Use synchronous inserts and typed String placeholders. MergeTree orders records by order_id. | A second insert with the same ID is another row. The result is many and callers must not assume a single match. | [Vendor](https://clickhouse.com/docs/engines/table-engines/mergetree-family/mergetree) |

### Reading the bundles

Each directory has setup.sql or setup.yaml, native.yaml, contract.yaml, orders.dbapi.yaml, workflow.yaml and source.txt. Run only on a fresh isolated target. Service aliases and example project names are placeholders. YAML setup files describe requests for the corresponding service adapter. Redis has no DDL. The workflow is a lightweight test fixture inspired by Arazzo, with no claim of Arazzo conformance.

The input order is `{"order_id":"o7","buyer":"b2","state":"paid"}`. Validate before substituting any input. Bind SQL parameters using the specified slots and driver. Positional placeholders retain array order. Replace structured input tokens as typed values and path segments with escaped strings. Never concatenate them into SQL. Acknowledge a write only after checking service errors and any required job completion. The public write returns no data.

Normalize reads to a row list for workflow comparisons. rows uses returned SQL records. lowercaseColumnNames folds Oracle labels. cursor.firstBatch projects the three MongoDB fields. _sourceOr404 treats a missing document as zero rows and other service failures as errors. Item.S unwraps DynamoDB string attributes and returns no row for an absent Item. hashTupleWithInputId pairs the requested ID with buyer and state in HMGET order. Two absent values count as missing under the reserved-prefix invariant. A partial tuple is invalid. If raw writers can create an unrelated hash at that key, establish existence and shape atomically instead. Decode failures must stop the workflow.

## Verification

Run from the proposal directory with Node.js 24 or later.

```sh
deps=$(mktemp -d)
npm install --prefix "$deps" --ignore-scripts --no-audit --no-fund @electric-sql/pglite@0.3.14 yaml@2.9.1 ajv@8.20.0
export NODE_PATH="$deps/node_modules"
node verify.cjs
```

[build.cjs](build.cjs) regenerates all example files from fixture definitions. [validate.cjs](validate.cjs) implements the example merge and selected semantic checks. [verify.cjs](verify.cjs) checks the written documents, references, parameter coverage, JSON Schema fixtures, invalid input, orphaned links and merge conflicts. Run build.cjs only when intentionally regenerating examples.

All 13 passed document checks. SQLite and embedded PostgreSQL ran the setup, column comparison, write/read flow, duplicate and invalid-state tests. PostgreSQL also tested JSONB defaults and invalid documents. The Supabase SQL variant ran on embedded PostgreSQL including a restricted role check. Hosted Supabase and the other ten services were not exercised. This fixture validator does not implement full provider schemas, automatic migration discovery, generic rename handling or a production workflow engine.

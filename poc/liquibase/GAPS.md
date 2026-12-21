# Conversion findings

The initial investigation below is historical. See the [0.1.0 reassessment](../../analytics/schema-gaps/v01/README.md) for updated status. Current snapshots use provider types and DSL extensions. Selective foreign-key actions and primary-key INCLUDE fields are read from PostgreSQL catalogs.

[Reproduce the experiment](README.md) · [PostgreSQL output](generated/postgresql.dbapi.yaml) · [ClickHouse output](generated/clickhouse.dbapi.yaml)

**Decision.** Use catalog replay to draft a reviewable physical schema. Require a versioned API contract and a coverage check before publishing a complete API. For example, the same database accepts both an application that requires a buyer identifier and one that never supplies it. Migration history cannot decide which contract clients rely on.

The tables below distinguish observed behavior, implementation limits and untested risks. The [PostgreSQL](generated/postgresql.report.json) and [ClickHouse](generated/clickhouse.report.json) sidecars list location-specific warnings. Their counts measure review locations, not compatibility percentages. These findings cover the supplied migrations only.

## Observed during execution

| Case | Evidence | Consequence for conversion |
|---|---|---|
| Missing ClickHouse driver | A minimal formatted changeset with `dbms:clickhouse` returned success with zero DDL. INFO logging showed a missing ClickHouseDriver. Loading the JDBC jar with the adapter selected the change. | Reject empty plans. Compare all expected identities because a partly filtered plan can still be nonempty. |
| Context and DBMS | The prod run selected four PG and three CH changesets. Both dev debug tables were absent. | Keep target selection, root path and changeset order with the evidence. |
| Change history | Both final tables have `note` and no `memo`. Obsolete columns disappeared. | A snapshot loses rename intent and intermediate objects. Retain the plan and an explicit ID mapping for cross-revision review. |
| PostgreSQL JSONB | The object check rejected an array and the column rejected SQL NULL. An empty object and an object with `buyer: false` both succeeded despite an index on `buyer.id`. | Map only the proven object shape. Obtain the nested schema and property requirements separately. |
| PostgreSQL keys | Duplicate customer ID, missing customer and invalid enum failed. Deleting a customer deleted its order. | Capture validated PK, FK, cascade and enum order. Suppress PK backing indexes and identity sequences as independent API members. |
| PG expression index | The catalog inserted casts in the JSON path and enum predicate. The GIN index retained `jsonb_path_ops`. | Preserve expression, condition, operator class and full index SQL. Text diffs can be noisy. |
| PostgreSQL view | The paid view projects a non-null primary key. Catalog flags for both view columns allow null. | Conservative output loses certainty. Require a proof or contract before tightening the result. |
| ClickHouse layout | Two rows with equal customer and order IDs persisted. The negative amount failed the check. | Sorting and sparse primary keys describe layout. Never generate a unique lookup, upsert or zero-or-one response from those keys. |
| CH materialization | Two inserted amounts of 10 produced a summed value of 20. The catalog also exposed a UUID-named inner table. | Keep the materialized view. Exclude its generated storage and avoid treating the view as a refreshable PG snapshot. |
| Defaults and computed columns | PG supplied draft, an empty object and calculated tax. CH supplied draft, a null note and calculated tax. | Nullability, input omission, generated values and writable fields are independent. Omitted DBAPI flags remain false. |
| Repeatability | A clean rerun reproduced both plans, documents and reports byte for byte. | Determinism holds for these versions and fixtures only. Pin versions and detect engine drift. |

## Coverage and remaining losses

| Area | PostgreSQL | ClickHouse | Required follow-up |
|---|---|---|---|
| Logical types | Bigint and numeric retain native types. JSONB object inference recognizes one exact validated check. | UInt64, Decimal, DateTime, LowCardinality and Array keep native spelling. Nested elements have no structured declaration. | Specify lossless wire codecs, time zones, precision and nested types before generating clients. |
| Expressions | Catalog SQL retains casts, default expressions, predicate and generated values. | Native CREATE preserves TTL, settings and partition expressions, including engine-added defaults. | Separate explicit intent from effective settings. Normalize parsed expressions for diffs. |
| Keys and enforcement | FK targets outside sales fail conversion. Deferred state, INCLUDE columns, collations and sort behavior are incompletely structured. | A terminal simple comparison maps to CHECK. Other checks remain SQL. Skipping indexes carry type and granularity. | Parse complex checks and index terms. Distinguish invalid, deferred and unvalidated constraints. |
| Dependencies | Catalog identifies view relations inside sales. No column lineage or routine traversal. | Simple FROM/JOIN recognition misses aliases, quoting, CTEs, external sources and dynamic SQL. | Resolve against the catalog and flag unresolved edges before impact review. |
| IDs and names | Keys use physical names. No separate schema disambiguation or independent stable IDs. | Inner storage detection uses a prefix heuristic. Explicit target tables require ownership analysis. | Use namespace-qualified identity, explicit rename bindings and catalog ownership evidence. |
| Less common objects | Routines, triggers, policies, grants, domains, standalone sequences, partition bounds and extension objects lack full extraction. | Dictionaries, projections, codecs beyond column metadata, distributed tables, named collections, policies and cluster topology lack full extraction. | Inventory every visible object by kind, record omissions and stop publication on uncovered objects. These omissions can currently be silent. |
| API behavior | No CRUD actions, parameters, examples, result decoding or wire schemas inferred. | No consistency, deduplication, asynchronous insert or replica guarantees inferred. | Merge a reviewed operation contract. Keep actions empty by default. |
| Validation | Global pointers and fixture semantics checked. | Same checks plus native fallback tests for tuple and complex CHECK. | Add a normative Option D schema and provider validation. The older 0.1.0 schema is unsuitable. |

## Untested deployment risks

* **History and selection.** Offline rendering starts empty. Checksums, applied tags, baselines, contexts other than prod, labels, properties, runAlways, runOnChange, preconditions, MARK_RAN and rollback branches need tests against actual recorded history. A final SQL hash cannot establish which changes ran in production.
* **Execution semantics.** Batch replay does not reproduce Liquibase locks, transaction boundaries, failOnError, custom Java changes or native executors. Test failure midway, recovery and idempotent reruns with direct JDBC updates in disposable servers.
* **Environment.** PGlite and chDB are embedded engines. Production extensions, privileges, server defaults, cluster DDL queues, replicas and background mutations can change the observed schema. Capture target settings and wait for convergence before comparing catalogs.
* **Completeness.** Per-plan SQL hashes identify inputs, not object-level provenance. An expression or a native CREATE statement may conceal dependencies or secrets. Preserve restricted raw evidence separately and review what can be published.

## Proposed changes in priority order

1. **Gate publication outside the spec.** Use a sidecar manifest with target revision, include graph, parameters, selected and skipped changesets, checksums, baseline, engine versions and per-kind counts. Require every scoped object to be mapped, derived or explicitly excluded. Refuse unresolved references and unclassified omissions.
2. **Keep the common entity tree.** Standardize generated values, key purpose, validation state, index expressions and predicate fields. Keep provider implementations under entity options. The PoC uses provisional spellings such as `options.generation`, `options.createSQL` and `options.order`. Agree on these before making them normative.
3. **Separate physical and public facts.** Supply stable IDs, JSON schemas, write permissions, serialization, operation parameters and results through a versioned overlay addressed by global pointers. Reject contradictory guarantees. Preserve unknown evidence in diagnostics instead of inventing a third boolean value.
4. **Verify at two revisions.** Replay baseline and head separately, compare structural changes, then compare the deployed catalog to the intended head. Exercise at least one successful and one failing operation per published guarantee.

# Single-property constraints in DBAPI 0.4.0

**Option D is supported.** Write single-property constraints under the declaring property and keep composite rules at the owner. The loader expands both forms to the same canonical map. Existing public constraint pointers remain valid after expansion.

Run `node tools/expand.cjs examples/postgresql/schema.dbapi.yaml` from the dbapi directory to print canonical YAML. The command composes includes and preserves external references. Keep the same base directory when saving a document that uses relative references.

[DBAPI 0.4.0 rules](../../SPEC.md#constraints) · [Examples](../../examples/README.md) · [Existing assessment](../../compatibility/DBAPI-0.4.0-three-measures.xlsx) · [Experiment](probe.cjs)

## Design comparison

| Criterion | Current owner map | Property flags only | Named property map only | Optional shorthand plus owner map |
|---|---|---|---|---|
| Find rules for one property | Requires lookup | Direct | Direct | Direct for local rules |
| Named rules, stable IDs, multiple checks | Yes | Loses identity or multiplicity | Yes | Yes |
| Composite keys and ordered pairs | Yes | No | Arbitrary owner or duplicated rule | Yes |
| Cross-field and constant checks | Yes | No | No natural owner | Yes |
| Existing pointers and external consumers | Unchanged | Breaks | Moves paths | Unchanged after expansion |
| Single representation for reviews | Yes | Incomplete | Yes for local rules | Requires normalization |
| Implementation cost | None | Missing semantics | Readers and references change | Authoring parser plus conflict checks |

## Example and boundaries

Authoring example from [PostgreSQL](../../examples/postgresql/schema.dbapi.yaml).

```yaml
properties:
  customer_id:
    type: bigint
    constraints:
      customer_fk:
        kind: foreignKey
        references:
          table: "#/tables/Customers"
          fields: ["#/tables/Customers/properties/id"]
        match: simple
        onDelete: CASCADE
        onUpdate: NO ACTION
        deferrable: true
        initially: deferred
        validation: {mode: native, state: validated, enforcement: enabled}
```

The only structural saving is the local fields array. Placement under customer_id supplies it. The target pointer, action, timing, name and state still matter. The published document retains `#/tables/Orders/constraints/customer_fk`. A standard JSON Pointer reader must consume the expanded document to use that path.

| Rule | Placement | Reason |
|---|---|---|
| Nullability and defaults | Property | Already present. Preserve independent names and settings where supported. Required means presence. |
| Named notNull | Local candidate | Retain its identity. Reject contradictions with nullable. |
| Single-field primaryKey, unique or foreignKey | Local candidate | Require one local field, one target for an FK and no other local participants. Keep validation, index ownership and actions. |
| Single-property check | Local after verification | An expression can refer to other columns, routines or no columns. Preserve native expression and dependencies. |
| Composite primaryKey, unique or foreignKey | Owner | Field order and FK pairings belong to the rule. Separate uniqueness on tenant and email is stronger than uniqueness on the pair. |
| Exclusion, multi-field and constant checks | Owner | Terms, operators, predicates or scope can span the row. |
| Domain, graph and collection validators | Original owner | Moving rules to a field can lose reuse, object scope or validation settings. |
| Logical keys and indexes | Separate maps | Lookup, sort order and physical enforcement are independent. |

Reject duplicate rule keys across both locations within an owner, conflicting stable IDs, local fields overrides and invalid target arity. Never create a unique constraint from a layout key or turn an informational key into an enforced one. If a check gains a second participating column, publish it on the owner with its identity intact. A move alone should produce no migration. Never rewrite a pointer-looking literal inside SQL, native payloads or application data.

## Compatibility with the 37-profile matrix

The groups below summarize the existing **Representation** rows 21–23, 55, 78, 88 and 132–143. They describe the assessment’s scope. They do not establish exhaustive engine capabilities. No rating or denominator was changed.

| Profiles | Count | What prevents a property-only model |
|---|---:|---|
| PostgreSQL, Supabase, TimescaleDB | 3 | Exclusion terms, domain rules, composite keys and deferred timing |
| SQLite, Oracle, H2 | 3 | Ordered multi-field relationships and timing metadata |
| MySQL, MariaDB, SQL Server, Db2, DuckDB, Access, CockroachDB, Snowflake, Databricks SQL | 9 | Owner-level checks, ordered FKs and enforcement metadata where supported |
| BigQuery, Redshift | 2 | Relationship and enforcement metadata. The BigQuery example has an informational primary key. |
| ClickHouse | 1 | A check can be local or row-wide. Sorting does not imply uniqueness. |
| Cassandra | 1 | Keep ordered partition and clustering declarations separate from field flags. |
| MongoDB, DynamoDB, Firestore, Cosmos DB, PocketBase, Couchbase, CouchDB, Qdrant, Milvus | 9 | Document rules and provider-specific validation can apply to the entire object. A non-key field may lack a declared type. |
| Redis, Valkey | 2 | Key-pattern application contracts cannot be derived from a stored field. |
| Neo4j | 1 | A node key can span a combination of properties. |
| Firebase Realtime Database, HBase, Datomic, Elasticsearch, OpenSearch, InfluxDB | 6 | These matrix rows offer no direct evidence. Leave their original declarations untouched. |

The matrix currently marks the collection constraints row applicable only for DynamoDB, although the MongoDB fixture stores its validator in a native collection constraint. The document validation row covers MongoDB. Reconcile this distinction before using the matrix for a percentage of constraints that can move.

## Experiment

Run `node analytics/constraint-placement/probe.cjs` from the dbapi directory with dependencies installed. The probe reads 15 current example documents and four Flyway snapshots. Split SQLite duplicates the single-file example and is excluded. It expands the examples, places eligible rules under properties, serializes and reads YAML, then compares expanded documents and resolves the original validation pointers.

| Corpus | Constraint occurrences | One field after loading | Additional reviewed predicates | Remain on owner | Stable validation links |
|---|---:|---:|---:|---:|---:|
| Examples | 23 | 22 | 0 | 1 | 12 |
| Flyway V1 and head snapshots | 12 | 10 | 2 | 0 | 4 |

The one owner-only example is MongoDB’s validator. All checks in the sample were verified against an explicit list of known predicates. Normalization supplies a single fields pointer for checks that previously omitted it. No arbitrary SQL parser is assumed. The probe also keeps synthetic composite, cross-field, constant, exclusion and opaque cases on the owner.

All eight generated PostgreSQL and ClickHouse SQL files matched the saved fresh and upgrade migrations byte for byte. This is an offline normalization test. It does not test a different native DDL syntax or generalize to all providers. The repeated Orders schema heavily favors single-field constraints. Counts describe these fixtures only. Both directions of a placement-only diff generated zero migration files for all four snapshots.

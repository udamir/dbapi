# Can the grouped DBAPI format travel across databases?

**Recommendation: keep the grouped authoring format. Add versioned provider schemas and a small set of common facts for change review and test selection.** A reviewer needs to know whether a change affects identity, accepted writes, returned values, visibility, freshness or query routing. That answer often depends on the engine, version, table class and runtime settings.

[37 database comparisons](matrix.md) · [Before and after fragments](cases.yaml) · [Measured results](results.json) · [Reproduce](verify.cjs) · [Current schema](../declarations.schema.json) · [PostgreSQL reference](../postgres.complete.dbapi.yaml)

## What the experiment established

We selected one change per environment in the [inventory](../inventory.md), including the PostgreSQL baseline. Each case tests a representative contract boundary, not the database's entire object model. The harness wraps each focused fragment in a DBAPI document and checks both versions against the unchanged schema. Omitted columns and infrastructure are intentional. The cases are illustrations of proposed mappings, not vendor configuration files.

| Route through the current format | Cases | What works | What remains to prove |
|---|---:|---|---|
| Common field | 4 | Nullability, native type spelling, key fields | Whether native semantics match the familiar terminology |
| Existing collection with provider details | 23 | A table, collection or key pattern can own the definition | Meaning and validity of options, runtime assumptions and resulting compatibility |
| Provider collection | 10 | Packages, graph constraints, aliases and independent attributes retain identity | The provider must register kinds, references, comparison rules and supported operations |

The counts describe the **selected encodings**. We counted a path under extensions as a provider collection, options or an untyped pattern as provider detail, and other selected fields as common. Choosing a different feature for a database could change its category. No ranking or estimate of total engine coverage follows from the counts.

**All 74 fragments passed.** The current schema is permissive inside declarations. A pass establishes that the document can carry a shape. It provides little assurance that the shape supports accurate reviews or safe operation generation. Only PostgreSQL and SQLite were executed here. The other engines were evaluated against their documentation, with specific sources and proposed tests in the [matrix](matrix.md).

### Two live counterexamples

Using the same SQL declarations on disposable databases gave the following results. The foreign key test inserted a child with no matching parent. The primary key test used an ordinary table with a single TEXT PRIMARY KEY column and no explicit NOT NULL.

| Experiment | SQLite 3.51.0 | Embedded PostgreSQL 17.5 | Design consequence |
|---|---|---|---|
| Orphan child | Accepted with foreign_keys off, rejected with it on | Rejected with SQLSTATE 23503 | Mark enforcement conditional until the connection setting is observed |
| NULL text primary key | Two NULL rows accepted in an ordinary rowid table | First NULL rejected with SQLSTATE 23502 | Do not infer universal non-nullability or generate a single-row lookup blindly |

SQLite documents the [primary key exceptions](https://www.sqlite.org/lang_createtable.html) and [foreign key setting](https://www.sqlite.org/foreignkeys.html). STRICT tables, WITHOUT ROWID, INTEGER PRIMARY KEY and explicit NOT NULL require separate treatment. Compare [PostgreSQL constraints](https://www.postgresql.org/docs/17/ddl-constraints.html). Store runtime requirements in the profile and observations in test evidence. Keep live connection state out of the desired-state file.

### Fifteen additional schema probes

The [results](results.json) preserve the observed decision and validation errors for each input. Nine were accepted and six rejected. Some are desirable boundaries.

| Current behavior | Interpretation | Best place to address it |
|---|---|---|
| Accepts an empty tables map and an empty operation | Empty maps can be useful for composition. An operation with no binding cannot run | Document composition policy and require an executable binding before invocation |
| Accepts a misspelled nullable field and a duplicate stable ID | A typo silently changes review intent. The PG normalizer already catches duplicate resource IDs | Close common fields after composing the provider schema. Check IDs across resources and nested members |
| Accepts a missing foreign-key target and negative vector dimension | One needs reference resolution, the other needs provider constraints | Semantic linker and typed vector profile |
| Accepts a MergeTree index marked unique and a native MongoDB validator configured to warn | A uniqueness promise may be false. Warning is a valid native behavior but does not reject the write | Provider diagnostics and separate enforcement outcome |
| Accepts an unknown extension collection | Useful for lossless round trips. Unsafe to assume comparison support | Preserve unknown content and report unsupported behavior |
| Rejects a top-level search index and a search action | The extension and custom operation routes already exist | Keep both routes. A universal search action is premature |
| Rejects a path-only index key, a typeRef-only field and a segmented namespace | Existing alternatives require provider notation, duplicate logical type information or a flattened scope | Add path alternatives and structured scope. Decide whether referenced types can infer a logical type |
| Rejects native document enforcement without via | The evidence link is useful | Keep this check and verify coverage and actual rejection semantics |

The fixture also exercised the current [PostgreSQL normalizer](../postgres-normalize.cjs). It rejected a duplicate resource ID. A composite primary key passed the schema while the read generator rejected it. A same-shaped replacement of Cancelled by Shipped was automatically paired as a rename. That pairing follows the agreed identity rule, but the definition alone cannot establish business intent. Show the matching reason and retain removal/addition evidence.

## Where the four initial providers put pressure on the design

| Provider | Keep | First failure to address | Regression to automate |
|---|---|---|---|
| [PostgreSQL](../postgres.complete.dbapi.yaml) | Tables, named types, nested constraints, JSONB component, query operations | A path may be reachable by pointer while the SQL scanner misses its use in an expression. Identity keys and physically generated names can diverge | Rename buyer.id, check the expression index, CHECK, projection, custom operation and old client fixture |
| [ClickHouse](../legacy-examples/clickhouse.dbapi.yaml) | Table plus engine-specific layout in options | Sparse primary key, ordering, partitioning and uniqueness are distinct. An incremental materialized view is also an insert effect | Replay duplicates, late inserts and changes to joined source data. Compare destination rows and freshness. [MergeTree](https://clickhouse.com/docs/engines/table-engines/mergetree-family/mergetree) and [views](https://clickhouse.com/docs/sql-reference/statements/create/view) |
| [MongoDB](../legacy-examples/mongodb.dbapi.yaml) | Collection fields, required members, ordered index keys | A portable JSON Schema cannot be copied directly to a BSON validator. Required, nullable, warning and validation scope differ | Insert missing, null and wrong BSON types. Update an already-invalid document with each supported policy. [Schema syntax](https://www.mongodb.com/docs/manual/core/schema-validation/specify-json-schema/) and [invalid writes](https://www.mongodb.com/docs/manual/core/schema-validation/handle-invalid-documents/) |
| [Redis](../legacy-examples/redis.dbapi.yaml) | External key family and value contract | A key pattern is not a DDL object. HSET can create a hash or update a field. Search may span multiple prefixes | Assert encoded key, wrong-type response, repeated write, expiration and search membership. [HSET](https://redis.io/docs/latest/commands/hset/) and [FT.CREATE](https://redis.io/docs/latest/commands/ft.create/) |

## Challenge to the 13 decisions

| Decision | Keep or revise | Reason and proposed contract |
|---|---|---|
| 1. Grouped collections | Keep | Strong for relational navigation. Use independent provider collections where the object itself is the query target, such as a search index |
| 2. Default namespace and overrides | Extend | A string works for a single SQL schema. Allow ordered, typed scope segments for [Couchbase](https://docs.couchbase.com/server/current/learn/data/scopes-and-collections.html) and nested path templates for [Firestore](https://firebase.google.com/docs/firestore/data-model) |
| 3. Owned objects nested, partitions linked | Keep with an ownership test | A nested object should have one lifecycle owner. A multi-target alias, a Redis search index or a graph constraint with independent scope needs explicit target edges. Physical distribution need not create addressable child tables |
| 4. Local keys and optional stable IDs | Keep | Check uniqueness of explicit IDs across the whole document, including nested fields. Scope physical names by provider, namespace and signature. Match IDs across owners before comparing local keys |
| 5. Short references and JSON Pointer | Keep | Register expected target collections per field. Resolve against the schema, not every string with a matching key name. Report ambiguous and missing references with their source pointer |
| 6. Every member addressable | Keep | A pointer is revision-specific. An enum position and a vector-field name have different stability rules. Distinguish schema addresses from runtime path expressions and escape pointer tokens |
| 7. Structured expressions plus native text | Extend | Add typed member, array-index and wildcard segments. Preserve the language, dialect and exact text of native fragments. Unsupported languages become explicit unknowns |
| 8. Provider options | Strengthen | Validate options using the selected provider and version. Do not treat unknown or misspelled options as a successful semantic review |
| 9. Provider collections under extensions | Keep | Require a provider registry for comparison and generation. Unknown collections remain readable. Preserve authored and installed extension identities separately |
| 10. Derive generated objects | Keep with a visibility rule | Show effects under the owner, but include derived names in diagnostics if a client names them. A named DynamoDB index selected by callers stays addressable |
| 11. Infer unique identical renames | Keep with provenance | Match within one owner and kind after stable IDs. Retain the old and new addresses and show an inferred label. Avoid deriving a destructive migration solely from this heuristic |
| 12. Infer dependencies with explicit overrides | Strengthen | Combine structured paths, parsed source, catalog and explicit evidence. Report a conflict or incomplete scan rather than silently dropping edges |
| 13. Opt-in actions plus custom operations | Keep | Resolve only opted-in actions. Validate addressing, cardinality, actor and write effects before generation. Search, append, upsert, aggregate and traversal can remain named custom operations |

The pending choice about workflow syntax is independent of these changes. The existing example continues to call operations by ID.

## Three implementation options

| Option | Authoring impact | What it solves | Main cost |
|---|---|---|---|
| **A. Keep the current schema and add provider validators** | Smallest. All new semantics live in options and extensions | Fastest path for the first four engines. Provider-specific linters can catch invalid options | Review and test tools need custom logic for each engine. Different providers may describe the same guarantee differently |
| **B. Provider validators plus shared review facts** | Small. Add optional structured scope, key and path fields. Derive the rest | Common diagnostics and test selection with provider-specific validation. Existing declarations can remain readable | Requires a versioned registry, reference resolution and agreement on the normalized facts |
| **C. Make DB families separate authoring profiles** | Largest. Each family has a dedicated grammar for graphs, search, documents, vectors or relations | Strong editor validation and precise modeling of specialized workloads | Duplicated rules and more migration work. Multi-model systems require composition and cross-profile references |

**Choose B in stages.** Implement A's validation layer first. Promote a concept into shared syntax only when two distinct providers benefit and a change-review or automation case needs it. Keep C available for families whose native objects resist the shared grammar. Avoid expanding the top-level list for every vendor object.

### Proposed changes, illustrated

The following fragments are alternatives for a future revision. They have not been applied to the active schema or examples.

**1. Preserve scope without parsing dotted names.** Support the existing scalar namespace as shorthand. If structured scope is supplied, use it in full instead of concatenating it with a default namespace.

```yaml
collections:
  Orders:
    scope:
      - {kind: bucket, name: commerce}
      - {kind: scope, name: sales}
    name: orders
```

**2. Separate lookup keys from guarantees.** A key can identify a row, route a request, order a scan or provide an alternate lookup. Support ordered groups of fields. Keep provider storage settings in options. Retain ordinary primaryKey constraints where they represent integrity.

```yaml
tables:
  Events:
    keys:
      byTenant:
        partition: [tenant, buyer]
        clustering:
          - {field: event_time, direction: desc}
    options:
      defaultTimeToLive: 86400
```

In [Cassandra](https://cassandra.apache.org/doc/latest/cassandra/developing/cql/ddl.html), moving buyer from clustering to partition changes legal queries even when the flattened list is unchanged. For [DynamoDB](https://docs.aws.amazon.com/amazondynamodb/latest/developerguide/SecondaryIndexes.html), preserve whether the caller names the index, projected members and available consistency. A [BigQuery](https://docs.cloud.google.com/bigquery/docs/primary-foreign-keys) key remains informational.

**3. Keep enforcement claims testable.** Derive an internal fact from the source mechanism, policy and observed environment. Do not require authors to duplicate provider-specific settings.

```yaml
subject: "#/collections/Users/required/0"
mechanism: native
outcome: warn
coverage: newWrites
evidence:
  - "#/collections/Users/options/validationAction"
  - "#/collections/Users/options/validationLevel"
```

Separate reject, warn, assume and unknown. Check historical validation independently. For a setting such as SQLite foreign_keys, record a runtime prerequisite. Report unknown when the environment cannot confirm it.

**4. Keep independent targets explicit.** An alias spanning multiple search indices has no single parent. Keep it in the extension and derive reads-from and writes-to edges. An index nested under a table remains an access path.

```yaml
extensions:
  elasticsearch:
    indices:
      Old: {name: orders_v1}
      Current: {name: orders_v2}
    aliases:
      Orders:
        targets:
          - {indexRef: Old}
          - {indexRef: Current, write: true}
```

Changing the write target deserves a write-routing finding even if the read projection is identical. Validate the target count against the provider's [alias rules](https://www.elastic.co/docs/manage-data/data-store/aliases).

**5. Require an execution contract before generating an action.** The provider should return the required address, input shape, result cardinality, mutation behavior, consistency, retry safety and supported assertion types. Leave authorization to the runtime. Missing guarantees disable generation for that action and produce a diagnostic. Handwritten operations remain available.

## Recommended sequence and acceptance checks

1. **Close validation gaps.** Compose a common schema with one provider schema, validate options, stable IDs and reference targets, and distinguish unsupported from invalid. Keep unknown fields on import and flag them in review. Re-run the 15 probes with expected outcomes per layer.
2. **Prove the initial four.** Compare PostgreSQL uniqueness and ClickHouse sorting, MongoDB warn versus reject, and Redis create versus upsert. A review should show the old and new facts, affected operations and a runnable assertion or an explicit reason none is available.
3. **Prove the edge cases before stabilizing syntax.** Add Cassandra key regrouping, DynamoDB projection loss, Elasticsearch write routing, Firestore group scope and Qdrant dimension or metric changes. Exercise at least one multi-target binding and one unknown provider collection. Do not report a passing compatibility check when a needed provider is missing.
4. **Preserve existing behavior.** Re-run the PostgreSQL catalog, JSONB and workflow checks. A same-shaped rename must show its evidence. A failed operation precondition must never invoke a write.

## Reproduce

From this directory use the isolated Node dependencies described in the [PostgreSQL study](../postgres.md#reproduce) and a local sqlite3 CLI. Run in the same shell after defining deps.

```sh
NODE_PATH="$deps/node_modules" node verify.cjs > /tmp/dbapi-portability.json
diff -u results.json /tmp/dbapi-portability.json
```

The recorded run used SQLite 3.51.0 and embedded PostgreSQL 17.5. Local versions and diagnostic wording may differ. The harness builds synthetic fragments and executes only the two local SQL probes. It does not connect to production databases, install an extension or apply migrations.

# Database entities as query APIs

[Current Option D format and 13 examples](../SPEC.md) · [Split-file SQLite example](../examples/split/dbapi.yaml)

Option D uses global URI fragments and named parameters. The earlier 0.1.0 studies below retain their versioned syntax.

[Compare three Option B improvements and explore 13 worked examples](option-b/README.md)

[Building DBAPI from migration history](migrations/README.md) · [37 database profiles](migrations/providers.md) · [Rebuilt sales example](migrations/rebuilt.dbapi.yaml)

Research proposal · 20 December 2026 · Companion to [DBAPI §13](architecture/03-specifications.md)

**Review contract changes first, then replay affected workflows.** Start with PostgreSQL 17 and a typed JSONB column. Use a resource map for objects with independent identity, nested declarations for owned members, and explicit references for relationships. Keep SQL types and JSON Schema components separate. Describe how each resource can be used, where the database enforces its rules and which client operations depend on it.

| Deliverable | Purpose |
|---|---|
| [Cross-database fit report](portability/README.md) · [37-provider comparison](portability/matrix.md) | Schema stress tests, observed behavior and three design options |
| [Complete PostgreSQL catalog](postgres.complete.dbapi.yaml) · [Coverage and tests](postgres.complete.md) | All 42 PostgreSQL 17 CREATE command families and 61 inventory entries |
| [Change review and test replay](review.md) | Baseline versus candidate, affected operations and executable workflow cases |
| [37 database profiles](inventory.md) · [JSON catalog](inventory.json) | Native forms grouped into 13 roles, declaration and use examples, caveats and vendor references |
| [PostgreSQL JSONB study](postgres.md) | Validation choices, path semantics, query design, introspection and change analysis |
| [Draft structural schema](declarations.schema.json) · [Worked YAML](postgres.dbapi.yaml) | Common DBAPI envelope and proposed extensions |
| [DDL](postgres.sql) · [Catalog query](inspect.sql) · [Verification](verify.cjs) | Reproducible checks against embedded PostgreSQL 17.5 |

The inventory covers all 30 named environments in the [Stack Overflow 2026 survey](https://survey.stackoverflow.co/2026/technology/data/databases) and seven additional systems. It inventories query-relevant families and variants. It is not a complete grammar for every edition, extension or administrative command. PostgreSQL is the tested case. Other profiles are documentation research. The schema is experimental and leaves the existing DBAPI draft unchanged.

## 1. What counts as an API?

Start with a client expression. Record the names it resolves, the inputs it accepts, what it returns or changes, and which objects can affect those outcomes. A statement may use several objects in different ways.

| Interaction | Example | Contract to preserve |
|---|---|---|
| Resolve | schema search path, synonym, alias | Binding context, targets, precedence and visibility |
| Read or mutate | table, collection, stream, key family | Address, allowed verbs, keys, shape, write semantics |
| Select a member | column, JSON path, graph property | Path language, presence, type, multiplicity, null behavior |
| Invoke | procedure, function, operator, macro | Signature, overload resolution, defaults, result and side effects |
| Construct or cast | enum, domain, composite | Allowed values, ordering, coercions, checks |
| Select a lookup path | DynamoDB IndexName, Redis FT.SEARCH | Searchable keys, projection, filters and consistency |
| Rely on a guarantee | unique constraint, document validator | Scope, enforcement, timing and treatment of existing data |
| Observe indirect behavior | trigger, policy, TTL, materialization | Role, event, freshness, update and deletion semantics |
| Depend on performance | GIN, sorting key, partition layout | Supported operators, ordering, coverage and physical assumptions |

For example, the worked byBuyer operation reads Receipts. The view projects Orders.payload at buyer.id. PayloadCheck constrains that path. BuyerIndex can accelerate the predicate. Dropping the index changes the available plan. Removing the path can return nulls or silently lose rows. These warrant different diagnostics.

### Same word, different contract

| Native term | Interpretation | Modeling decision |
|---|---|---|
| PostgreSQL [enum](https://www.postgresql.org/docs/17/sql-createtype.html), MySQL [ENUM](https://dev.mysql.com/doc/refman/8.4/en/sql-data-definition-statements.html), ClickHouse [Enum8](https://clickhouse.com/docs/sql-reference/data-types/enum), MongoDB [enum](https://www.mongodb.com/docs/manual/core/schema-validation/) | Named ordered type, column-local ordinal, explicit signed codes, validator restriction | Carry identity, labels, codes and acceptance rules separately |
| [Elasticsearch index](https://www.elastic.co/docs/api/doc/elasticsearch/operation/operation-indices-create), [DynamoDB index](https://docs.aws.amazon.com/amazondynamodb/latest/developerguide/SecondaryIndexes.html), [PostgreSQL index](https://www.postgresql.org/docs/17/sql-createindex.html) | Data target, explicitly selectable alternate read path, planner resource | Assign store, access with explicit selection, or implicit access |
| [ClickHouse](https://clickhouse.com/docs/engines/table-engines/mergetree-family/mergetree), [BigQuery](https://cloud.google.com/bigquery/docs/primary-foreign-keys), [Cassandra](https://cassandra.apache.org/doc/latest/cassandra/developing/cql/ddl.html) primary key | Sparse ordering index, optimizer assertion, distributed row identity | Separate uniqueness, enforcement, partition tuple and clustering order |
| [ClickHouse view](https://clickhouse.com/docs/sql-reference/statements/create/view), [MongoDB view](https://www.mongodb.com/docs/manual/core/views/), [Timescale continuous aggregate](https://www.tigerdata.com/docs/use-timescale/latest/continuous-aggregates/) | Insert-driven or scheduled result, virtual pipeline, windowed refresh | Store query, destination, refresh trigger, lag and ownership |
| [Redis key](https://redis.io/docs/latest/develop/using-commands/keyspace/), [Firestore collection](https://firebase.google.com/docs/firestore/data-model), [Neo4j label](https://neo4j.com/docs/cypher-manual/current/schema/) | Runtime-addressable even without prior DDL | Preserve declared conventions and inferred shapes with provenance |

## 2. Generic declaration model

The [structural schema](declarations.schema.json) accepts the four original examples and the new PostgreSQL example. Treat the following as a proposed semantic layer. Structural validation alone cannot prove provider support, reference resolution, database privileges or truth of enforcement claims.

### Authoring rules

* **Collections.** Use `tables`, `views`, `functions` and other typed collections at the document root. Use `kind` for variants such as enum and range. Put common fields directly on declarations, provider-specific settings under `options` and extra collections under `extensions.<provider>`.
* **Identity.** A key identifies a declaration within its collection and owner. Use an optional document-wide `id` to preserve identity across moves. Physical names default to keys. Namespace-scoped objects inherit `database.defaultNamespace` unless they specify `namespace`. Preserve the input signature for overloads. A unique identical match among removed and added keys in one collection counts as a rename. Ambiguous matches remain separate. Different explicit IDs prevent a match.
* **Ownership.** Nest constraints, indexes, triggers and policies under their owner. Keep partitions in `tables` with a local `partitionOf` key. Show generated sequences, backing indexes and row types under the owning declaration during review. The provider derives functional roles and generated members.
* **References.** Use local keys where the target collection is known, such as `functionRef: RecordChange` or `via: [PayloadCheck]` for a column's table checks. Use JSON Pointer elsewhere. Every member is addressable, including `#/types/OrderState/values/1` and `#/tables/Orders/indexes/BuyerIndex`. Array offsets locate values in a specific revision and can change when reordered.
* **Expressions and dependencies.** Use structured fields and paths for simple extraction. Keep native SQL for advanced expressions. Combine inferred dependencies with explicit `dependsOn` pointers. Flag unresolved targets for review.
* **Representation.** properties maps member names to logical type, nativeType, serialization and optionally typeRef. Use required for presence and nullable for SQL nullability or field value nullability at its layer. document.$ref binds a JSON Schema component inside a stored value. A literal default, expression default, identity and generated expression each have independent write behavior.
* **Enforcement.** native requires a demonstrable provider mechanism, external a named application check, informational an assertion with no promised validation. Missing evidence is unknown. A native document must name its enforcing resources in via. Resolve them and verify scope, predicate coverage and version before advertising support. Partial enforcement belongs on individual rules.
* **Operations.** Only generate actions explicitly enabled by an entity’s `actions` list. Keep custom operations under `operations` with inputs, command, parameters and result. The sample generator implements read by a single primary key. Resolve operations to resources and members for impact analysis. A stored procedure is a resource. An application use of that procedure with particular bindings is an operation.
* **Versioning.** dbapi identifies syntax, info.version identifies the contract, database.version selects dialect semantics. Edition, extension versions and enabled features belong to the provider profile. Migration steps, credentials and observed runtime state stay out of this document.

### Kind-specific profile requirements

These are proposed validation obligations for provider authors. The open envelope intentionally accepts more than this table.

| Role | Minimum semantic information beyond identity |
|---|---|
| scope | Parent path, case and quoting rules, resolution precedence |
| store | Address grammar, lifetime, supported reads and writes, key and row or value shape |
| field | Owner, path or position, logical/native/wire type, presence, nullability, default and generation |
| type | Form, parameters, members or ordered labels, native codes, comparison and coercion |
| rule | Target, predicate or ordered keys, reference actions, timing, enforcement and validation scope |
| access | Owner, method, ordered expressions, direction, collation, operator class, uniqueness, predicate, projection and explicit selection |
| derived | Source bindings, query or pipeline, output signature, updateability, materialization, refresh and destination |
| call | Language, ordered parameter modes and types, defaults, return shape, set cardinality, effects and privilege context |
| generator | Range, step, cycling, owner and generation mode |
| effect | Event, timing, condition, action, affected targets, retention clock or refresh schedule |
| policy | Principal, object, action, predicate, permissive or restrictive combination, masking and bypass conditions |
| binding | External address reference, binding version, capabilities and secret reference only |
| search | Source filter, field paths, tokenization, analyzer chain, dimensions, metric and result projection |

For example, an alternate lookup path may be declared as follows. The provider must additionally check the base key, scalar attribute declarations and projection rules against [CreateTable](https://docs.aws.amazon.com/amazondynamodb/latest/APIReference/API_CreateTable.html).

```yaml
tables:
  Orders:
    properties:
      id: {type: string, nativeType: S}
      buyer: {type: string, nativeType: S}
      created: {type: string, nativeType: S}
    options: {partitionKey: [id]}
    indexes:
      ByBuyer:
        name: by_buyer
        keys: [{field: buyer}, {field: created}]
        options:
          form: globalSecondaryIndex
          partitionKey: [buyer]
          sortKey: [created]
          projection: KEYS_ONLY
          consistentRead: false
```

### Normalized graph and diagnostics

Keep authoring compact. Derive a graph whose nodes have stable IDs, resolved physical identities, roles and preserved provider data. Each edge carries source, relation, target, optional member path and evidence (declared, catalog, parsed or unresolved). Attach source locations to diagnostics.

| Source | Relation | Target | Consequence |
|---|---|---|---|
| Orders.state | typedBy | OrderState | Label changes affect stored values and operation results |
| Orders.payload | conformsTo | OrderPayload | Shape changes propagate to document consumers |
| PayloadCheck | validates | Orders.payload | Dropping it invalidates a native guarantee |
| BuyerIndex | indexes | Orders.payload → buyer.id | Path moves require expression review |
| Receipts | reads | Orders.payload → buyer.id | Changing extraction can break output |
| byBuyer | reads | Receipts.buyer_id | Projection and parameter types must agree |

Resolve local IDs before provider names. Build owner and dependency edges separately. A document's via is evidence, not a reverse creation dependency. Reject ownership cycles. Allow valid recursive types and mutual foreign keys when the provider supports them. Do not treat unresolved dynamic SQL as zero dependencies. Compare ordered lists by position, unordered maps by key and provider expressions through dialect-aware parsing. Preserve raw expressions when canonicalization is uncertain.

Report reader, writer, existing-data, access/security and performance impacts separately. Include unknown when visibility is incomplete. Examples of blocking diagnostics include dangling typeRef, parent from the wrong provider, duplicate resolved overload, unsupported native validation, invalid dimension, incompatible operator class and conflicting declarations. Validate resource names and privileges before emitting any executable SQL.

## 3. Delivery sequence and open questions

Prioritize semantic diffs between two reviewed declarations. Link each finding to affected consumers and replay their existing fixtures using the [workflow example](review.md). Use catalog inspection to corroborate native claims. Then exercise the model against the [ClickHouse](legacy-examples/clickhouse.dbapi.yaml), [MongoDB](legacy-examples/mongodb.dbapi.yaml) and [Redis](legacy-examples/redis.dbapi.yaml) fixtures. Add a graph and explicit-index provider before freezing cross-provider semantics. Publish a tested capability matrix by version for parsing, introspection, comparison, generation and invocation independently.

| Open question | Working assumption in this proposal |
|---|---|
| Who resolves disagreement between the reviewed declaration and the deployed catalog? | Keep authored intent and report catalog drift. Never silently overwrite either source |
| Which PostgreSQL releases, hosts and extensions must work? | PG17 core first. Extension validation is opt-in |
| Which JSONB paths form the supported public API, and how should clients discover them? | Describe every supported path in the component. Promote frequently queried paths to stable projections |
| How should unknown fields and older document versions be handled? | Open objects for the example. Use explicit version branches for incompatible changes |
| Who writes directly to the database, and which invalid writes must fail there? | Enforce the sample invariants in SQL. Label application-only rules separately |
| What compatibility promises cover roles, query latency and materialized-view freshness? | Report them separately and leave thresholds to the service owner |
| How should renamed objects retain identity across imports? | Match stable IDs, then scoped keys and unique identical definitions. Report ambiguous additions and removals separately |

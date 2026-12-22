# A smaller DBAPI 0.1 authoring format

**Authoring guide · DBAPI 0.1 compact declarations and native syntax**

[Interactive path matrix](matrix.html) · [Measured savings](measurements.md) · [Specification](../../SPEC.md) · [37 provider examples](../../examples/README.md) · [Migration evidence](../../poc/liquibase/reverse/README.md)

## Decision

**DBAPI 0.1 supports compact and expanded declarations.** A property such as `customer_id: bigint` expands to `customer_id: {type: bigint}`. References, comparison and generation use the expanded declaration. A short form never changes the declaration key.

The [reproduction script](pilot.cjs) uses the [production implementation](../../tools/compact.mjs). Across 71 files the two forms differ by **6,533 bytes (4.8%)**. All 71 compact serializations expand back to the same parsed declaration trees. This measures the difference between supported formats. Many files already use compact syntax.

| Set | Changed / total | Expanded bytes | Compact bytes | Saved |
|---|---:|---:|---:|---:|
| Profile examples | 32 / 37 | 68,346 | 64,900 | 5.0% |
| Workflow and other examples | 16 / 16 | 32,907 | 31,636 | 3.9% |
| Catalog snapshots | 12 / 12 | 26,647 | 25,389 | 4.7% |
| Writer examples | 6 / 6 | 8,280 | 7,722 | 6.7% |

Type-only properties account for **203 of 240 substitutions** across the 37 profiles. Other savings include 10 ordered terms, 9 simple indexes and 4 unnamed checks. The [file-level measurements](measurements.md) also count routine inputs, returns, row security, result declarations, materialized storage and other matched positions. Counts vary with the examples and do not estimate runtime portability.

| Choice | Author writes | Reader responsibility |
|---|---|---|
| Compact declarations | Type strings, local keys, ordered arrays and schema pointers | Expand only at recognized declaration positions. Preserve literals, provider data and JSON Schema. |
| Direct fields | Materialized view `refresh` and `storage` | Restore `materialization` for reference resolution. Reject mixed direct and wrapped forms. |
| Native syntax | Purpose-specific expressions, local `$ext` and grouped `$definition` | Preserve provider semantics, identity and dependencies. Report unsupported generation instead of dropping a clause. |

### How to read the evidence

The [baseline](../README.md) contains 989 inventory occurrences, 37 profiles and 461 paths **or tests**. Each row of the [matrix](matrix.html) preserves all 37 original cells for representation, discovery and generation, with a design recommendation alongside. This is a review of the format, not a rescore. The historical matrix includes G19, which remains outside the database contract. Use the [current scopes](../scopes.md) for accepted stage boundaries.

**Reach** below is the number of applicable profiles on the exact representation row, including expression and extension mappings. It counts neither production usage nor independent implementations. The parent count can differ from a member count. For example, `enums` has 3 profiles and `enums.*.enum` has 5. The matrix shows project-weighted reach separately using the existing PostgreSQL weight of 60%. Do not use that weight to infer DSL diversity.

For fields with up to five applicable profiles, the review considered shared semantics, reference targets, review value and reconstruction risk. PostgreSQL, Supabase and TimescaleDB often represent a single PostgreSQL grammar. Redis and Valkey similarly need careful treatment. Low counts generate candidates only. A 3-profile field can protect critical behavior. A 16-profile entity may have only 3 native mappings. Matrix rows absent for individual options imply unknown reach. For example, the workbook does not isolate `functions.*.parallel`. The table below distinguishes measured reach from implementation guidance.

## Entity decisions

Each row names one root key. Reach for `types` uses the named-types test and for `components` uses the schema registry. The examples describe supported syntax. Provider-specific alternatives still require a matching adapter. Resolve physical identifiers using provider rules before selecting declaration keys and omit a redundant `name`.

### Document and namespaces

| Root | Reach | Keep generic | DBAPI 0.1 form |
|---|---:|---|---|
| `dbapi` | 37 | Exact version string | Keep `dbapi: 0.1.0`. One scalar already distinguishes format from release. |
| `info` | 37 | Title, version, optional description | Omit entirely when unknown. Keep title and version together. No synthetic import title. |
| `database` | 37 | Dialect, known scope, version and language | Use `database: postgresql` only for `{type: postgresql}`. Keep the object for scope or language. Native tuning goes in `$ext`. |
| `components` | 37 | Reusable schema registry and schema dialect | Keep `components.schemas`. Flattening to `schemas` breaks every external schema pointer for a one-time saving. Never shorten JSON Schema internals. |
| `namespaces` | 19 | Name, owner, dependencies | `sales: {}` uses the physical name default today. Keep maps for stable pointers. Put engine-specific creation clauses in `$ext`. |
| `tablespaces` | 3 | Storage target, owner and logical key | `fast: {}` when all attributes are inherited or externally provided. Keep a direct target for storage references. Use `$ext` for locations and medium clauses. |
| `extensions` | 37 | Kind → key → resource with `$definition` | Keep all three levels. A direct DSL map could be mistaken for metadata. No extra vendor wrapper. A resource with a single owner needs `target`. |

### Data and computed results

| Root | Reach | Keep generic | DBAPI 0.1 form |
|---|---:|---|---|
| `tables` | 21 | Ordered properties, constraint identity, parent, indexes, policies | `id: bigint` for type only. `recent: [customer_id, created]` for a simple index. Retain the details form for name, nullable, generated and option-bearing members. |
| `collections` | 9 | `additionalProperties`, declared properties, document validation and indexes | Use `document: "#/components/schemas/Order"` only for schema-only links. No implied enforcement. Keep BSON validators, index projections and search mappings in local DSL. |
| `keyPatterns` | 2 | Template, template parameters, storage type and serialization | `address: "cart:{buyer}"` replaces `address: {template: "cart:{buyer}"}`. Keep encoding, key derivation and expiry behavior explicit. The API can reference a pattern even without a CREATE command. |
| `foreignTables` | 14 | Exposed columns, server link, identity | Reuse scalar properties. Put remote mapping options in `$ext`. An alias with no row contract may be a grouped synonym. Do not copy connection parameters into each table. |
| `views` | 21 | `$query`, result shape, security, check option | Use `paid: {$query: "SELECT ..."}`. Avoid a raw SQL scalar. The query role, language and map-valued queries need an unambiguous owner. Shorten typed result fields. |
| `materializedViews` | 14 | Refresh mode, owned or external target, dependencies | Use direct `refresh` and `storage`. Shorten an external target to a table pointer. Keep layout and indexes on owned storage. Scheduling DSL can use a refresh-specific fragment. |
| `sequences` | 11 | Start, step, exact bounds, cycle, cache, ownership | `order_seq: {}` for provider defaults. Keep `start: 1000` explicit. Do not interpret a scalar as either type or starting value. Native allocation options use `$ext`. |

### Types and routines

| Root | Reach | Keep generic | DBAPI 0.1 form |
|---|---:|---|---|
| `enums` | 3 | Ordered `enum` array, native codes if present | Use `state: [new, paid]` for labels alone. Keep the object for metadata. Resolve `#/enums/state/enum/1` after expansion. |
| `domains` | 4 | Base type, nullability, collation, defaults and checks | Use `amount: numeric(12,2)` only when type is the sole member. Do not infer the base type's constraints from its spelling. |
| `types` | 13 | Type kind, ordered record members, item descriptors and dependencies | `items: text`, `subtype: date`, `keyType: text` when type-only. Keep `kind` when a record, alias or container would otherwise be ambiguous. No duplicate `items` for `Array(String)`. |
| `collations` | 16 | Named identity and locale | Use `french: {locale: fr}` with provider selection, determinism and tailoring in `$ext`. Retain version as independent evidence when relevant to index review. Do not use a bare locale for a named reference. |
| `functions` | 25 | Signature, overload identity, scalar or record return, language and security | Use `parameters: {gross: numeric}`, `returns: numeric` for one scalar. Retain order for multiple inputs. Keep volatility and null-input behavior reviewable. Move provider-only parallel clauses to routine `$ext`. |
| `procedures` | 16 | Parameter modes, ordering, implementation and security | Share the function parameter shorthand. Keep `out`, `inout`, defaults and variadic parameters expanded. Do not add a scalar return to a procedure. |
| `aggregates` | 10 | Ordered inputs, state type, accumulator, finalizer, typed return | Use `inputs: [numeric]` for positional type-only descriptors. Preserve state-function pointers. Use `$ext` for native planner and transition options. A regular function loses aggregate semantics. |

### Authorization and infrastructure

| Root | Reach | Keep generic | DBAPI 0.1 form |
|---|---:|---|---|
| `roles` | 27 | Membership links, delegation, expiry and privileged attributes | Plain membership can be a role pointer. A membership with delegation remains an object. Move provider session settings to a separately addressable setting when independently managed. Never serialize credentials. |
| `grants` | 30 | Target, grantee, privileges, delegation, grantor and effect | Keep privilege lists even for one value. Prefer existing role pointers. Never replace a principal with a string that may mean a role key. Keep column grants scoped to the target. |
| `defaultPrivileges` | 6 | Creator, future object kind, scope and revocations | Reuse the grant vocabulary. Avoid a second nested grant wrapper. A grant on an existing table has different timing. |
| `servers` | 3 | Preserve named server dependencies | Use `extensions.foreignServers` for vendor-specific implementations with one server definition and links from remote tables. Keep the typed server when a profile cannot resolve that target. |
| `mappings` | 3 | Link server and principal, preserve external secret identity | Use a provider implementation in `extensions.userMappings` targeting a server with a principal dependency. Block conversion if a secret would enter DSL or typed binding would be lost. |
| `modules` | 3 | Installed version, schema, upgrade dependency | The provider-specific form is `extensions.installedModules`. Keep a core module if version comparison and upgrade planning need structured fields. Avoid mixing a database extension with DBAPI's extension mechanism. |
| `jobs` | 6 | Name, schedule, executable body and state when automation consumes them | All six baseline root matches use extensions. Prefer `extensions.jobs` for native schedulers with distinct execution models. Keep a typed job until schedules and enablement can be compared reliably. |
| `publications` | 3 | Member selection, filters, table dependencies and actions | Use `extensions.publications` for opaque provider definitions. Retain the current member map for filtered or column-specific publications until equivalent dependency extraction exists. |
| `subscriptions` | 3 | Source identity, publications, enablement and credential boundary | Use `extensions.subscriptions` only with verified provider support and safe source bindings. Do not derive connection strings from examples or embed them. |

### Events, graphs and application commands

| Root | Reach | Keep generic | DBAPI 0.1 form |
|---|---:|---|---|
| `streams` | 6 | Exposed event shape and retention when shared | Use `message: "#/components/schemas/Event"` for schema only. Provider-specific change tracking and search streams can be grouped resources. Avoid deriving delivery guarantees from the name. |
| `topics` | 1 | Message contract and routing dependencies | Prefer `extensions.topics` when the provider exposes a native binding only. Keep an independently callable message destination if operations rely on its typed message contract. |
| `queues` | 2 | Message contract, delivery and ordering guarantees | Reuse message shorthand. Put independently named delivery infrastructure in grouped resources. Keep queue-specific behavior out of generic table lifecycle. |
| `graphs` | 2 | Graph identity and membership | Keep `nodes` and `edges` as pointer lists. Namespaces can contain several graphs. Group vendor graph creation options under `$ext`. |
| `nodeTypes` | 2 | Typed properties, node identity and constraints | `properties: {sku: STRING}`. Keep node-key meaning. Do not assume a SQL primary key. Use local DSL for provider label predicates. |
| `edgeTypes` | 2 | Endpoints, direction and edge properties | Use a scalar pointer for one endpoint on each side. Expand to arrays for multiple allowed types. Never infer direction from array order. |
| `operations` | 37 | Access lists, binding keys, command, result and write completion | Keep direct argument shorthand. Keep `command` as a boundary for provider payloads. Use `result: none` only for a precisely defined no-output decoder. Do not infer read/write authorization or a result from SQL. |

## Nested members and vendor boundaries

### Mapping decisions

Each count below comes from the nearest stated **baseline test**. For a grammar-specific option without its own test the count is left open. A low row count can also mean the inventory missed a provider. Use the destination column for the current format. Legacy path names identify the original audit question.

| Baseline path or concept | Applicable profiles | Destination and rationale | Required safeguard |
|---|---:|---|---|
| `tables.*.projections.*` | 1 | Root `extensions.projections`. A named ClickHouse projection has its own lifecycle. | Target the owning table. Diff projection changes separately and report any required materialization. |
| `tables.*.rules.*` | 3 | Root `extensions.rules`. PostgreSQL rewrite semantics are specific to its DSL. | Preserve statement order, conditions and linked dependencies. Do not silently convert a rule to a trigger. |
| `indexes.*.keys[].prefixLength` | 2 | Use `$keys: ["name(30)"]` for the whole native term list. | Length attaches directly to the identifier. A prefix can affect uniqueness. Compare decoded length and units. |
| `indexes.*.visibility` | 3 | Use index `$ext: INVISIBLE` for MySQL. | Preserve optimizer visibility separately from uniqueness. Parse the owning provider's grammar. |
| `indexes.*.nullsNotDistinct` | 3 | Keep `nullsNotDistinct` on unique indexes. | Flag changes to uniqueness even when the indexed properties are unchanged. |
| `roles.*.settings` | 3 | Use `extensions.roleSettings` for independently altered per-role configuration. | Preserve database scope and RESET vs SET. Do not put an ALTER statement inside a role's `$ext`. |
| Routine `parallel`, planner cost, implementation settings | Unmeasured individually | Use routine `$ext` for native clauses. | Keep `$body` language separate from the DDL fragment's language. Block unsupported language combinations. |
| Collation `provider`, `determinism`, tailoring | 16 collations, only 3 native root matches | Use `$ext` for engine-specific creation options. | Preserve any change to comparison/equality as review-significant. A collation name alone cannot reconstruct a custom definition. |
| `layout.primaryKey` | 1 | Keep the physical term list. A sparse primary key differs from sorting and uniqueness. | Engine, settings and key clauses can already occupy separate slots. Never overwrite one clause with another. |
| `materialization.schedule` | 4 | Keep schedule intent in refresh details. Use `$schedule` for the native schedule. | Never infer a scheduler from an interval. Preserve timezone and activation state when declared. |
| `properties.*.$onUpdate` | 3 | Keep the expression role. | A column update expression and a foreign-key action have different meanings. Avoid a collision with storage clauses. |
| `policies.*.$using` and `.$check` | 3 each | Keep distinct. Eleven profiles have a policies row. | Row visibility and acceptance of new rows require independent review. |
| `foreignKeys.*.deleteFields` | 3 | Keep the local list. | Omitting a subset can clear extra columns. An extension without parsed links can also break renames. |
| `partitionOf.bounds`, `temporal.history` | 3 and 2 | Keep structured bounds or `$bounds` and history pointers. | Detect overlap, cycles and missing history tables. Use DSL for an exotic bound or period clause. |
| `lifecycleOrder` | 1 on tables | Keep the order list when ordering matters. | A map has no semantic iteration order. A bare TTL cannot preserve multiple actions. |
| `indexes.*.keys[].nulls`, `.collation` | 4 and 5 | Keep sorting options on the term. | Changes affect result ordering and index suitability. A custom collation may be a named dependency. |

### How to choose a destination

1. **Typed field** when a generic reader needs a target, order, enforcement decision, value type, precision rule or significant comparison. Frequency alone cannot justify removal.
2. **Existing expression field** for a distinct job such as `$where`, `$using`, `$check`, `$query`, `$body` or `$default`. The prefix makes the language explicit by inheritance or override. Keep literal data untouched.
3. **Local `$ext`** for one vendor fragment at the smallest owner. Combine clauses only when the adapter can parse and place them correctly. A single opaque string cannot represent disconnected grammar slots safely. If a slot is occupied and composition is ambiguous, keep the typed field or block exact generation.
4. **Grouped `extensions.<kind>.<key>`** for a vendor-specific resource with its own identity, even when it belongs to a table. Require `target` for an attachment and `dependsOn` for other dependencies. Preserve the actual vendor definition in `$definition`. No new root keys or transition documents.

## Worked examples

The pairs show expanded and compact declarations, or a provider statement and its DBAPI mapping. Each fragment assumes the corresponding database and language. The [measurements](measurements.md) count only positions exercised by the checked files.

### 1 · PostgreSQL table and index

```yaml
# Expanded
tables:
  orders:
    properties:
      id: {type: bigint, primaryKey: true}
      customer_id: {type: bigint}
      total: {type: numeric, checks: [{$check: "total >= 0"}]}
      note: {type: text, nullable: true}
    propertyOrder: [id, customer_id, total, note]
    indexes:
      by_customer: {keys: [customer_id, id]}
      covering: {keys: [customer_id], include: [total]}
    rowSecurity: {mode: enabled}
```

```yaml
# Compact
tables:
  orders:
    properties:
      id: {type: bigint, primaryKey: true}
      customer_id: bigint
      total: {type: numeric, checks: ["total >= 0"]}
      note: {type: text, nullable: true}
    propertyOrder: [id, customer_id, total, note]
    indexes:
      by_customer: [customer_id, id]
      covering: {keys: [customer_id], include: [total]}
    rowSecurity: enabled
```

A bare string in an unnamed check expands to `$check`. Use the expanded form for an explicit language or other metadata. Named checks remain under `constraints.checks`. Omit default-false flags when authoring. JSON Schema and vendor booleans retain their own meanings.

An index with a predicate, expression, method, direction, stable ID or included columns requires the object form. Never convert an implicit clustered columnstore index into a list of the current table properties. The existing `primaryKey`, `unique` and first-property foreign key syntax remains intact.

### 2 · ClickHouse materialized view

```yaml
# Expanded fragment
materialization:
  refresh: onInsert
  storage:
    mode: owned
    layout:
      orderBy: [{field: customer_id}]
    $ext: ENGINE = SummingMergeTree
```

```yaml
# Compact flat fragment
refresh: onInsert
storage:
  mode: owned
  layout:
    orderBy: [customer_id]
  $ext: ENGINE = SummingMergeTree
```

```yaml
# Expanded external storage
materialization:
  refresh: onInsert
  storage: {mode: external, target: "#/tables/totals"}
```

```yaml
# Compact external storage
refresh: onInsert
storage: "#/tables/totals"
```

Expand the pointer only in a materialized view. Keep storage mode explicit in the owned object. A scheduled refresh expands to `refresh: {mode: scheduled, schedule: …}` or provider-specific details. Reject a mix of direct and wrapped storage paths. Preserve view-level settings independently. The [ClickHouse replay](../../poc/flyway/README.md) shows why a historical backfill cannot be inferred. The [engine documentation](https://clickhouse.com/docs/sql-reference/statements/create/view) distinguishes destination tables from owned view storage.

### 3 · SQL function and procedure

```yaml
# Expanded function
parameters:
  gross: {type: numeric, mode: in}
  rebate: {type: numeric, mode: in}
parameterOrder: [gross, rebate]
returns: {type: numeric, cardinality: one}
$body: SELECT gross - rebate
```

```yaml
# Compact
parameters: {gross: numeric, rebate: numeric}
parameterOrder: [gross, rebate]
returns: numeric
$body: SELECT gross - rebate
```

```yaml
# Procedure example with an output and a default
parameters:
  customer: bigint
  balance: {type: numeric, mode: out}
  limit_rows: {type: integer, mode: in, default: 100}
parameterOrder: [customer, balance, limit_rows]
```

Expand routine strings to input descriptors only. A single scalar return means exactly one, independent of nullability. A set-returning function, record, named output or nullable result uses an object. Preserve parameter order for overloads. For zero or one parameter the order can be derived only if the set is known complete. Omitted metadata from incomplete discovery is not evidence of zero parameters. See [PostgreSQL function arguments](https://www.postgresql.org/docs/17/sql-createfunction.html) and [aggregate state functions](https://www.postgresql.org/docs/17/sql-createaggregate.html).

### 4 · MySQL index options

```sql
CREATE INDEX by_name ON customer (name(30)) INVISIBLE;
```

```yaml
indexes:
  by_name:
    $keys: ["name(30)"]
    $ext: INVISIBLE
```

The prefix belongs to the [native key term](https://dev.mysql.com/doc/refman/8.4/en/create-index.html). Keep every term in the same ordered `$keys` list. The [visibility clause](https://dev.mysql.com/doc/refman/8.4/en/invisible-indexes.html) applies to the whole index. Prefix changes may affect uniqueness. Block exact generation if the provider cannot preserve either clause.

### 5 · ClickHouse projection and PostgreSQL rewrite rule

```sql
ALTER TABLE sales.events ADD PROJECTION by_customer
(SELECT customer_id, amount ORDER BY customer_id);
```

```yaml
extensions:
  projections:
    by_customer:
      target: "#/tables/events"
      $definition: |
        ALTER TABLE sales.events ADD PROJECTION by_customer
        (SELECT customer_id, amount ORDER BY customer_id)
```

```sql
CREATE RULE guard AS ON DELETE TO sales.orders DO INSTEAD NOTHING;
```

```yaml
extensions:
  rules:
    guard:
      target: "#/tables/orders"
      $definition: CREATE RULE guard AS ON DELETE TO sales.orders DO INSTEAD NOTHING
```

These complete definitions belong to separately identified resources. Never copy them into the table's `$ext`. Infer local column dependencies from the DSL or record global links on the resource before removing structured members. An extension key cannot rename an object inside its body. See [projection operations](https://clickhouse.com/docs/sql-reference/statements/alter/projection) and [rewrite rules](https://www.postgresql.org/docs/17/sql-createrule.html).

### 6 · Document, key template and graph

```yaml
# Expanded
collections:
  orders:
    document: {schema: "#/components/schemas/Order"}
keyPatterns:
  Cart:
    address: {template: "cart:{buyer}"}
    parameters: {buyer: {type: bytes, required: true}}
    storageType: hash
edgeTypes:
  PLACED:
    from: ["#/nodeTypes/Customer"]
    to: ["#/nodeTypes/Order"]
    direction: directed
```

```yaml
# Compact fragments from separate providers
collections:
  orders:
    document: "#/components/schemas/Order"
keyPatterns:
  Cart:
    address: "cart:{buyer}"
    parameters: {buyer: {type: bytes, required: true}}
    storageType: hash
edgeTypes:
  PLACED:
    from: "#/nodeTypes/Customer"
    to: "#/nodeTypes/Order"
    direction: directed
```

The document shorthand cannot imply `validation.mode`, scope or a validator. Keep a document object for enforced validation. Preserve typed template parameters and wire encoding. A singleton endpoint expands to a list containing exactly one node type. The graph remains directed only when specified.

### 7 · Keep rare behavior visible

```yaml
# PostgreSQL
# FOREIGN KEY (tenant, author) REFERENCES users (tenant, id)
# ON DELETE SET NULL (author)
properties:
  tenant:
    type: bigint
    foreignKeys:
      author_fk:
        references:
          - tenant: "#/tables/users/properties/tenant"
          - author: "#/tables/users/properties/id"
        onDelete: SET NULL
        deleteFields: [author]
  author: {type: bigint, nullable: true}
```

**Keep this form.** A rewrite that drops the subset tries to clear the tenant as well. Likewise, keep the index's null equality policy and both row-policy predicates reviewable. The provider documents [selective foreign-key actions](https://www.postgresql.org/docs/17/sql-createtable.html), [null equality in unique indexes](https://www.postgresql.org/docs/17/sql-createindex.html) and [policy predicates](https://www.postgresql.org/docs/17/sql-createpolicy.html). Their low counts do not reduce the impact of a bad migration.

### 8 · Operations and permissions

```yaml
# Expanded binding and no-output result
command:
  language: sql
  statement: DELETE FROM sales.orders WHERE id = $1
  parameters:
    $1: {type: bigint}
writes: ["#/tables/orders"]
effect: {mode: delete, completion: acknowledged}
result: {cardinality: none, decode: discardAfterSuccess}
```

```yaml
# Compact binding and result
command:
  language: sql
  statement: DELETE FROM sales.orders WHERE id = $1
  parameters: {$1: bigint}
writes: ["#/tables/orders"]
effect: {mode: delete, completion: acknowledged}
result: none
```

Keep `result` expanded if a command checks service status, maps errors, returns a count or decodes rows. Never interpret `none` as “ignore failure”. Keep structured arguments as data and require the exact runtime pointer. An explicit `writes` list does not confer privileges. Keep `grantOption`, grantor and `effect: revoke` visible. Keep default privileges distinct from grants on existing targets.

## Reference and migration contract

**Every shorthand is input syntax.** Compose includes, reject duplicates, recognize the owning declaration, expand shorthand, resolve references across expanded documents, validate, then diff and generate. Detect shorthand by its declared position and JSON value type. Never scan arbitrary maps, literals, JSON Schema, driver arguments or provider payloads for similar shapes. Retain the supplied source and a mapping from every expanded path to its original token.

| Public semantic path | Compact source | What the viewer and diff must do |
|---|---|---|
| `#/tables/orders/properties/id/type` | `id: bigint` | Highlight the scalar. Editing the type keeps the property key. A change to `{type: bigint}` alone produces no migration. |
| `#/tables/orders/indexes/recent/keys/1` | `recent: [customer, created]` | Resolve the second element after expansion. Preserve duplicate occurrences and order. |
| `#/tables/orders/checks/0/$check` | `checks: ["a > b"]` | Link to the string and preserve the expression language. An override expands to a marked expression. |
| `#/materializedViews/totals/materialization/storage/target` | `storage: "#/tables/history"` | The direct storage pointer resolves through the expanded storage descriptor. |
| `#/extensions/projections/by_customer/target` | `target: "#/tables/events"` | Follow the owner link. Preserve the separate identity of the projection. |

A plain JSON Pointer resolver on compact **source** cannot find a missing `type` member. DBAPI requires resolution on the expanded tree. For clients without this support, export the expanded form. If raw-source pointers are nonnegotiable, compact only unreferenced subtrees and keep shared external documents expanded. Even a stable ID cannot repair an external pointer by itself.

**Do not auto-move an object if external references are unknown.** Resolve grouped resources through the same include rules as core entities. Refuse mixed representations at one owner, unrecognized DSL or duplicate physical declarations. Keep opaque definitions available for review. Block generation when no handler can preserve the behavior. An adapter failure must not result in a successful migration with an omitted clause.

### Verification checklist

| Step | Scope | Acceptance gate |
|---|---|---|
| 1 | Type-only properties, system fields and items. Simple index lists and local layout terms. | Every fixture expands losslessly. Run abbreviated vs expanded diffs in both directions. No SQL or changesets for syntax-only changes. Test literal property names `type`, `$ext`, `a/b` and `a~b`. |
| 2 | Template-only address and row-security mode. Function arguments and single returns. | Compare exact overloaded signatures, omitted arguments, null defaults and result cardinality. A policy without enabled enforcement must remain distinguishable. |
| 3 | Materialized-view wrapper removal and optional external pointer. | Round-trip owned and external storage, schedule, ordered layout, TTL and dependency links. Confirm that deployment state and historical rows stay separate. |
| 4 | Grouped projections and rewrite rules, MySQL native terms and visibility. | Discover a real object, generate and re-read it, compare definitions and dependencies. Test rename, drop, unsupported grammar, concurrent local options and missing handlers. |
| 5 | Server mappings, replication, schedules and provider-specific resources. | Require a provider-specific comparison with secret redaction, dependency ordering and drift diagnostics. If typed guarantees cannot be matched, retain the existing declaration. |

Regression cases must include a generated or named constraint, repeated FK sources, an implicit composite parent, a name that equals the derived key, an object containing a literal `$check`, an explicitly false flag, a nullable typed value, a structured check payload, an empty SQL result and a real cross-file pointer. Compare discovery, representation and generation separately. Verify authorization, retention and data backfill with behavioral tests. Avoid awarding fit for an unparsed blob.

## Limitations and reproduction

The measurement tests the production syntax transformations and validator. It does not execute migrations or connect to live engines. The [existing Flyway](../../poc/flyway/README.md) and [Liquibase](../../poc/liquibase/README.md) evidence describes the current implementation. The sample set is intentionally uneven. Its 37 full profiles contain 39 tables, 12 collections, 18 views, 41 operations and only one function and one materialized view. The percentage savings should not be extrapolated to all production databases.

For provider-specific definitions, consult the provider's [collation parameters](https://www.postgresql.org/docs/17/sql-createcollation.html), [role settings](https://www.postgresql.org/docs/17/sql-alterrole.html), [user mapping syntax](https://www.postgresql.org/docs/17/sql-createusermapping.html), [module installation](https://www.postgresql.org/docs/17/sql-createextension.html), [publication filters](https://www.postgresql.org/docs/17/sql-createpublication.html) and [subscription options](https://www.postgresql.org/docs/17/sql-createsubscription.html). These illustrate why names, dependencies, defaults and credentials require separate handling.

From the DBAPI repository root with dependencies installed, regenerate the evidence and check the offline matrix.

```sh
node compatibility/simplification/pilot.cjs
python3 compatibility/simplification/matrix.py
node compatibility/simplification/render.cjs
node compatibility/simplification/check.cjs
```

The matrix generator reads the existing workbook through its repository verifier. It never writes to the workbook. The report renderer uses the Markdown parser bundled with the development dependencies. The browser check needs local Chrome. All generated files stay in this analysis directory.

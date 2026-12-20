# DBAPI specification 0.5.0

**Status** · Draft for implementation · YAML or JSON · One document per database API revision

DBAPI describes the database objects an application can address, the physical definitions needed to compare or recreate them, and the operations an application may call. It records the desired state at a revision. The same state can result from different SQL scripts, data changes or deployment histories. Those histories cannot be inferred from this document.

[Document](#document) · [Entity catalog](#entity-catalog) · [Storage](#storage) · [Keys and indexes](#keys-and-indexes) · [Lifecycle and layout](#lifecycle-and-layout) · [Programmable objects](#programmable-objects) · [Native definitions](#native-definitions) · [Grouped extensions](#grouped-extensions) · [Examples](#complete-examples) · [Conformance](#conformance) · [Operations](#operations) · [References](#reference-format)

## Document

```yaml
dbapi: 0.5.0
info:
  title: Orders
  version: "2.1.0"
database:
  type: postgresql
  version: "17"
  name: trading
  defaultNamespace: sales
tables:
  Orders:
    name: orders
    properties:
      id: {type: bigint}
```

The example is complete for a small logical contract. A declaration intended for physical reconstruction must also satisfy the [physical conformance rules](#conformance).

| Field | Cardinality | Meaning |
|---|---|---|
| `dbapi` | Required | Format version string, exactly `0.5.0` for this specification |
| `info` | Required | String `title` and string `version` identify the API revision. Optional `description`. |
| `database` | Required | String `type`, `version` and `name` identify the dialect, engine version and physical database. Optional `defaultNamespace`, `catalog`, `encoding`, `collation`, `owner`, `comment`, `extension`. |
| `coverage` | Optional | Declare the inventory boundary, completeness and visibility context. Omission means unknown. |
| Entity collections | Optional | Maps of declaration keys to declarations. Use only the collections in scope. |
| `extensions` | Optional | Maps of plural kind to declaration maps. The database supplies the default vendor. |
| `components.schemas` | Optional | Named JSON Schemas. Declare the schema dialect with `$schema` when needed. |
| `operations` | Optional | Named application commands. No operation is enabled implicitly. |

Mapping keys must be unique nonempty strings. Reject duplicate keys before parsing into a map. JSON object order has no meaning. Use ordered arrays for semantic order. Values are JSON-compatible. Omit inapplicable members. A null literal is data only in a value position. Numeric values requiring exact precision beyond the reader's range use decimal strings with an explicit type.

### Shared declaration fields

These rules apply recursively to named entities and members. A member can be addressed regardless of whether it has a stable ID.

| Field | Meaning |
|---|---|
| `name` | Physical identifier, defaulting to the declaration key for named database objects. Store unquoted, case-preserving components. Dots in a component are literal. A key for an anonymous expression or rule does not create a physical name. |
| `namespace`, `catalog` | Physical scope. Inherit from the owner, then the database. An independent entity can override defaults. Shared names across namespaces require distinct declaration keys. |
| `id` | Optional nonempty stable string unique across the composed document. Preserve it across a rename or move. It is never a reference shorthand. |
| `description`, `comment` | API documentation and persisted database comment respectively. An empty comment is distinct from an absent comment. |
| `owner` | Role pointer. An external principal without a declaration may be represented by an explicit `{principal: "name"}` value. |
| `dependsOn` | Array of global pointers to prerequisites, including nested members. Combine with dependencies inferred from other fields. |
| `actions` | Explicitly enabled application actions such as `read` or `create`. Omitted or empty enables none. These do not grant database privileges. |
| `extension` | Optional exact definition or fragment under the [native preservation rules](#native-definitions). |

All references in DBAPI fields are global URI JSON Pointers, including references inside ordered lists. Use `"#/tables/Orders/properties/id"` within the document or `"./types.yaml#/enums/Status"` across files. Quote fragments in YAML. Identifiers inside SQL, vendor payloads and JSON Schema follow their own languages. The [reference rules](#reference-format) also apply to runtime bindings.

## Entity catalog

Common collections map declaration keys to entities. The extensions collection groups these maps by kind. Independent entities live at the root. Common owned members live under their parent. Vendor entities always live at the root. A provider must never add a provider-named root section.

| Collection | Declaration fields and interpretation |
|---|---|
| `namespaces`, `tablespaces` | Ownership, encoding, collation, defaults and storage options. Refer to a tablespace using `storage.tablespace`. |
| `tables`, `collections`, `keyPatterns`, `foreignTables` | Stored or externally backed data. Use the common storage fields below. A foreign table adds a `server` pointer and remote `extension`. |
| `views`, `materializedViews` | Query, result properties, dependencies, security and materialization. |
| `sequences` | Independent number generators. Use the identity settings below and optional `ownedBy` property pointer. |
| `enums`, `domains`, `types`, `collations` | Named scalar and structured types, ordered labels, range definitions, domain checks, comparison rules. |
| `functions`, `procedures`, `aggregates` | Signatures, return shapes, bodies and execution attributes. |
| `roles`, `grants`, `defaultPrivileges` | Principals, memberships, object privileges and defaults for future objects. |
| `servers`, `mappings` | External connections and principal mappings. Use secret identifiers for credentials. |
| `streams`, `topics`, `queues` | Message schema, ordering or routing keys, partitioning, retention and delivery settings. |
| `graphs`, `nodeTypes`, `edgeTypes` | Graph membership, properties, label sets, endpoints and constraints. |
| `modules`, `jobs`, `publications`, `subscriptions` | Installed modules, scheduled work and replication objects. |
| `extensions` | Group independently addressable vendor entities by plural kind, then declaration key. See [grouped extensions](#grouped-extensions). |

Use inline `extension` for one vendor expression on a declaration. Use root `extensions` for any named vendor entity, including one attached to a member. Never nest `extensions`.

### Type declarations

- An enum has a `values` map of members with exact `value` literals. Its `order` is a list of pointers to every member exactly once. Label identity and ordering are independent.
- A domain declares its base via `type`. It may specify `nullable`, `default`, `collation` and nested check constraints.
- A type has `kind` such as `composite`, `range`, `array`, `map` or `alias`. Use `properties` and `propertyOrder` for records, `items` for elements, `keyType` and `valueType` for maps and `subtype` for ranges. Each type position accepts a property type descriptor. Preserve native comparison, canonicalization and encoding settings under `extension`.
- Collations may declare `locale`, `provider`, `determinism` (`deterministic` or `nondeterministic`), `version` and native tailoring. A `collation` value is a pointer or a native descriptor such as `{name: "C"}`.

## Storage

Declare `shape: closed` for fixed properties or `shape: open` when further fields may exist. `properties` maps stored or exposed names to descriptors. Use `propertyOrder` for physical ordinal positions. If present it must enumerate every directly declared property exactly once using pointers. A complete physical table must supply this order where relevant. Keep system-assigned fields in `systemFields`.

### Property descriptors

| Field | Rule |
|---|---|
| `type` | One nonempty string. Use the exact provider type expression including modifiers, or a global URI pointer to a declared enum, domain or type. The provider and version determine the meaning of every literal. |
| `charset`, `collation` | Keep independently declared settings. Do not repeat modifiers already encoded in the type. |
| `nullable`, `required` | Allow null and require presence respectively. Both default to false. A non-null column with a default can still be omitted from an insert. |
| `default` | Exactly one of `{literal: value}`, `{expression: text}`, `{sequence: pointer}`. An absent default differs from `{literal: null}`. Optional `name` preserves a named default constraint. |
| `generation` | Identity or computed value. Excludes an independent default. See below. |
| `onUpdate` | Expression descriptor for a value updated automatically by the engine. A foreign key uses a separate action field of the same name on its constraint. |
| `items`, `properties`, `document` | Nested descriptors or `document.schema` pointing to an embedded JSON Schema. Specify `document.validation` independently. |
| `serialization` | API representation including `encoding`, `format` and precision policy. A storage type alone never determines the wire representation. |
| `storage`, `extension` | Persisted codec, compression, generated storage, encryption key reference, masking or physical storage attributes. |

This rule applies to properties, system fields, domain bases, sequence types, routine signatures and nested type descriptors. A pointer such as `"#/enums/State"` or `"./types.yaml#/domains/Email"` resolves to the declared physical name and namespace. Reject a pointer to a non-type. Preserve native composite expressions such as `Array(String)` as a single string. Use explicit dependency pointers when a nested type cannot be linked by parsing. Do not duplicate element types in `items` unless the provider declares separate members.

Omit `type` for schemaless values with no declared database type. An unknown required catalog type blocks physical completeness. Do not invent a default. Keep wire formats and semantic constraints such as email in serialization or referenced JSON Schema. JSON Schema and vendor payloads keep their own syntax. A property using a native type with embedded nullability must agree with the DBAPI flag. A JSON path used by an index does not establish a required property, a type or a complete JSON document schema.

### Identity and generated values

Use `generation.kind: identity` with `mode: always` or `byDefault`. The identity definition owns its generated sequence and may include `name`, `type`, `start`, `increment`, `min`, `max`, `cycle`, `cache` and native options. Use integer values or exact base-ten integer strings. Increment cannot be zero. Preserve negative increments and bounds. Express a native unbounded limit with the string `unbounded` when applicable. Persist declared starting values separately from live counters, which are outside schema state.

Use `generation.kind: computed` with a required `expression` and `mode: stored` or `virtual`. Preserve distinctions such as engine-specific alias or materialized columns under `generation.extension`. Use an independently declared sequence and `default.sequence` when multiple columns share a generator. Never duplicate an automatically owned identity sequence as a second independent object.

### Nonrelational resources

A key pattern declares `address.template`, typed `parameters`, `storageType`, properties and optional expiry. A collection can attach `document.schema`, validation and native mapping options. A stream, topic or queue can declare `message.schema`, `keys`, `partitioning`, `lifecycle` and `delivery`. An edge declares `from` and `to` arrays of node-type pointers plus `direction`. A graph lists `nodes` and `edges` as pointers. Retain native settings for persistence, consistency, delivery guarantees and capacity when those are part of the declared object.

## Keys and indexes

### Keys and enforcement

A key has `purpose` (`identity`, `layout`, `routing`, `partition` or `lookup`), ordered `fields` pointers or ordered `terms`, optional `unique` and `validation`. A key describes use. A physical constraint enforces a rule. Link a key to its enforcer using `validation.via`. Sorting, sharding, sparse primary indexes and deduplication policies do not imply uniqueness.

`validation.mode` is one of `native`, `external`, `informational` or `none`. Where the engine exposes them, declare `state` as `validated`, `unvalidated` or `pending`, and `enforcement` as `enabled`, `disabled` or `newWritesOnly`. A validated historical population and enforcement on new rows are separate facts. `via` lists the specific constraints or validators as pointers.

#### Validation scope

Optional `validation.scope` is `operation` or `database`. The operation scope requires enforcement by the named application writes to that owner. The database scope requires enforcement across all writers, including direct access. An external check with unspecified scope carries no automatic generation guarantee. A generator must block a database-wide guarantee that its target cannot implement. Scope and enforcement state are independent.

An external validator uses `mode: external` and a nonempty `via` list of distinct global pointers to `extensions.validators.<key>`. A validator attached to an owner must target the validated declaration or the containing entity for a constraint. An independent shared validator can omit target. Validate all applicable rules against the decoded final value before sending it. A patch needs the complete resulting value and concurrency protection or must be rejected. Check implementation version and deployment on each authorized writer separately. Never silently omit a validator when generating SQL.

```yaml
collections:
  Orders:
    document:
      validation:
        mode: external
        scope: operation
        via: ["#/extensions/validators/Totals"]
extensions:
  validators:
    Totals:
      target: "#/collections/Orders"
      language: json
      value:
        type: object
        required: [total]
        properties:
          total: {type: integer, minimum: 0}
```

Shared `nullable` and `required` flags describe accepted values and presence. Express an omitted write, an explicit clear, a cell deletion or a duplicate point through the provider command on the declared operation. Preserve the observed read contract independently. Readback alone cannot identify a previous operation when the database merges states.


### Constraints

| Kind | Definition |
|---|---|
| `primaryKey`, `unique` | Ordered nonempty `fields`. Optional `nullsNotDistinct`, `include` and `backingIndex`. A primary key requires non-null fields unless the provider explicitly supports nullable keys. In SQLite, an ordinary rowid table may use `nullable: true` on a non-INTEGER primary key. Exclude STRICT and WITHOUT ROWID tables. Keep unusual cases in exact table SQL. |
| `foreignKey` | Ordered local `fields`, `references.table`, matching ordered `references.fields`, `match` (`simple`, `full`, `partial`), `onDelete`, `onUpdate`. Actions are `NO ACTION`, `RESTRICT`, `CASCADE`, `SET NULL`, `SET DEFAULT`. Use `deleteFields` for a supported subset. |
| `check` | Required `expression`. Optional `fields` names the participating properties by pointer. A table-level constant expression needs no fields. |
| `exclusion` | Ordered `terms` with an operator per term, method and optional `where`. |
| `notNull` | One field pointer when a named or separately managed constraint needs its own identity. The property must agree. |
| `native` | Exact constraint definition when no common kind has equivalent semantics. |

A constraint may declare `validation`, `deferrable` and `initially`. Only a deferrable constraint may specify `initially: immediate` or `deferred`. A backing index created by the constraint uses a nested `backingIndex` descriptor. A previously independent index uses `backingIndex.index` pointing to that declaration. Do not emit both forms.

#### Single-property shorthand (Option D)

A direct property of a table, foreign table, collection, node type or edge type may own a named `constraints` map when the provider supports that rule. The owner-level form remains valid. The two forms may coexist. This shorthand changes only authoring. The canonical DBAPI 0.5.0 document and its pointer paths are unchanged.

- Use `primaryKey`, `unique`, `foreignKey`, `notNull` or `check` for exactly one local property. Omit local `fields`. A foreign key still declares its referenced table and exactly one referenced field via global pointers. Keep names, IDs, backing indexes, timing, validation and actions.
- A nested check asserts that the expression depends on just that local property. Keep uncertain, constant and cross-property checks at the owner. Never guess dependencies by scanning SQL text. A provider that detects a contradiction must reject it.
- Keep composite rules, exclusion terms, rules with `include` or `deleteFields`, opaque validators and domain rules at the owner. Never split one composite rule into separate property rules. Neither `required` nor a lookup key implies an enforcement rule.
- After includes, move each nested entry to the owner's `constraints` map under its original declaration key. Supply a one-element `fields` array pointing to the declaring property. Remove the nested map. Reject repeated constraint keys anywhere within that owner, conflicting stable IDs, explicit local fields, invalid target arity and contradictory nullability.
- Resolve pointers, validate, compare and generate from this expanded document. Always publish the owner path, for example `#/tables/Orders/constraints/orders_pk`. A raw shorthand path is not a public reference. External documents expand separately. A placement-only change has no migration effect. For an unchanged check, adding previously omitted dependency metadata alone does not change the predicate.

In this example, the primary key belongs to one field and uniqueness applies to the pair.

```yaml
tables:
  Customers:
    properties:
      id:
        type: bigint
        constraints:
          customers_pk: {kind: primaryKey}
      tenant: {type: bigint}
      email: {type: text}
    constraints:
      tenant_email:
        kind: unique
        fields: ["#/tables/Customers/properties/tenant", "#/tables/Customers/properties/email"]
```

### Index representation

Each index has a nonempty ordered `keys` array. A term has exactly one `field` pointer or `expression`. A structured extraction can instead use `path: {field: pointer, segments: [buyer, id], result: text}`. Additional term fields include `direction` (`asc`, `desc`), `nulls` (`first`, `last`), `collation`, `prefixLength` and `extension` such as an operator class. Missing ordering fields mean engine ordering for this method. Do not assume B-tree behavior for all methods.

An index may declare `method`, `purpose`, `unique`, `nullsNotDistinct`, `include` (ordered non-key property pointers), `where`, `visibility`, `state`, `storage` and `extension`. Only a unique index can have `nullsNotDistinct: true`. Preserve persisted physical details including index granularity, filter, included-column ordering and access method. A transient build preference such as concurrent execution is outside the entity definition.

## Lifecycle and layout

- `partitioning` specifies a `method` such as `range`, `list`, `hash` or `expression`, plus ordered `terms` or one native `expression`. Keep queryable partitions in `tables`. Each child has `partitionOf.table` and exactly one of `bounds` or `defaultPartition: true`. Bounds can be `{from: [...], to: [...]}` with inclusive lower and exclusive upper bounds, `{values: [...]}`, `{modulus: n, remainder: r}` or `{expression: text}`. A child may partition again. Reject ancestry cycles. Inherited fields are derived unless explicitly overridden in a supported way.
- `layout` can include ordered `orderBy`, `primaryKey`, `clusterBy` and `shardBy` term lists, `distribution` and replica configuration. A physical sorting key can differ from a sparse primary key. Use separate `keys` for application identity.
- `storage` groups `tablespace`, `persistence`, `compression`, `format` and `extension`. `persistence` may be `permanent`, `unlogged` or `temporary`. Preserve a provider's exact engine clause in the entity's `extension`.
- `lifecycle` is a map of named rules on a resource or property. Each rule has `action` (`delete`, `move`, `recompress`, `aggregate` or `expire`) and an `expression` or typed `duration` with `value` and `unit`. Optional `where`, `groupBy`, `assignments`, `destination` and `extension` describe the action. Use `lifecycleOrder` pointers where evaluation order matters. Preserve calendar units without conversion to seconds.
- `projections` contain a `query`, optional output properties, ordering and storage options. A projection belongs to its source. Independently addressable results belong under views or materialized views.

## Programmable objects

| Entity | Contract |
|---|---|
| View | Require `query` or a complete native definition. Preserve `properties`, `propertyOrder`, `dependsOn`, `security` (`invoker` or `definer`), `checkOption`, `extension` and any owned triggers, rules or indexes. Do not strengthen inferred result nullability without evidence. |
| Materialized view | Add `materialization.refresh` (`manual`, `onInsert`, `scheduled` or `onCommit`), optional `schedule` and `storage.mode` (`owned` or `external`). Use `storage.target` for a separately declared target table. Owned storage has its own layout, indexes and options. Preserve persistent population policy if supported. Never infer historical coverage from a populated view. |
| Function or procedure | Declare `language`, named `parameters`, `parameterOrder`, `body` or external implementation, `security`, `volatility`, `nullInput`, `parallel`, `settings` and applicable options. Each argument has a type descriptor, `mode` (`in`, `out`, `inout`, `variadic`) and optional default. Preserve unnamed argument positions with declaration keys. A function declares `returns` with a scalar descriptor or named output properties and `cardinality`. Distinguish overloads by physical namespace, name and ordered input signature. |
| Aggregate | Preserve ordered input descriptors, `stateType`, `initial`, `accumulate`, optional `combine`, `finalize` and return descriptor. Function-valued fields are pointers. |
| Trigger | Under its owning table or view specify `timing`, `events`, `level`, optional `fields`, `when`, `arguments`, `state` and `function` pointer or `body`. Preserve ordering and transition-row aliases in `extension`. |
| Policy | On its owner specify `command`, role pointers or principal descriptors, `mode`, `using` and `check` predicates. Record table-level enforcement independently with `rowSecurity.mode` (`disabled`, `enabled`, `forced`). |
| Rule | Declare the event, optional condition, execution mode and ordered statement bodies. Preserve exact native semantics if the engine rewrites queries. |
| Role | Use `memberships` with target role pointers and delegation options, `attributes`, `settings` and optional expiration. Represent native default-on features by explicit mode values. Omit credentials from declarations. |
| Grant or default privilege | Declare `grantee`, `privileges`, optional `grantor`, `grantOption` and optional column pointers. A grant needs a `target` pointer. A default privilege uses `objectKind`, creator and scope for future objects. Preserve revocations relative to engine defaults as `effect: revoke`. |
| Module, job or replication object | Preserve installed module version and namespace, job schedule and executable body, publication members and filters, or subscription source and publication references. Record durable enablement as `state`. Use native definitions for remaining clauses. |

## Native definitions

Every entity, named member or supported subdeclaration such as an index term may carry **one** `extension` expression. Use common declarations for shared semantics. Keep vendor-specific syntax in its original DSL. The only expression fields are required `language` (nonempty string) and required `value` (one literal payload). There is no expression map, `options` bag or mode discriminator.

```yaml
properties:
  created_at:
    type: DateTime
    extension:
      language: sql
      value: |-
        CODEC(Delta, ZSTD)
        TTL created_at + INTERVAL 30 DAY
```

The provider profile defines the grammar for the database type, version, owner position and language. Multiple clauses for one position use one valid vendor expression. Never concatenate clauses across grammar positions. If disjoint clauses cannot be represented locally, use a complete native definition at the nearest enclosing entity and verify any common projections against it. A provider must distinguish complete definitions from fragments unambiguously by context and syntax. Block generation on ambiguity, conflict or unknown grammar. Emit each fact once.

- A text language such as SQL uses a string. A document language such as JSON accepts its actual native value, including maps, ordered lists, false, null and empty strings where legal. Check presence of the value key independently of truthiness.
- Preserve exact source text when decoding would lose precision, duplicates or order. For binary payloads use a registered language ending in `+base64` with a canonical base64 string as value. The prefix identifies the underlying grammar, for example `bson+base64`.
- DBAPI flags, includes, schema processing and reference rewriting stop at the payload. A pointer may still address `#/tables/Events/properties/created_at/extension/value`. Individual SQL clauses inside a string require a dialect parser. Unknown payloads survive review without being executed.
- Declare dependencies, IDs and comments on the owner. Source provenance belongs to inspection evidence. Existing generic query, check, default and operation fields retain their own grammar.

## Grouped extensions

Use `extensions.<pluralKind>.<key>` only at the document root for both independent and attached resources. Both levels are nonempty maps when present. Resolve a simple plural kind from `database.type` and `database.version`. For third-party modules use a qualified collection key such as `timescaledb.hypertables`. The dot is literal. Resolve the module version from its declaration or the pinned provider context. An unresolved handler blocks generation.

```yaml
extensions:
  securityLabels:
    OrdersPrivate:
      target: "#/tables/Orders"
      language: sql
      value: SECURITY LABEL ON TABLE sales.orders IS 'private'
  synonyms:
    OrderLookup:
      name: ORDER_LOOKUP
      dependsOn: ["#/tables/Orders"]
      language: sql
      value: CREATE SYNONYM SALES.ORDER_LOOKUP FOR SALES.ORDERS
```

A standalone index over multiple key patterns belongs under `extensions.searchIndexes` and lists each pattern in `dependsOn`. It has no single owner. A target must resolve to an individual declaration of an allowed kind. Collection maps, scalar values, DSL payloads and self-references are invalid targets. PostgreSQL security labels cannot target collations.

An attached entity requires a `target` global pointer to its owning declaration. A standalone entity omits it. Resolve the target before generation and include it as an implicit dependency. Use `dependsOn` for other dependencies. A security label on a column can target `#/tables/Orders/properties/amount`. If two targets share a label name, use distinct keys within the group. When upgrading an earlier draft, rename inline `native` to `extension`, lift named entities to the root, set their targets and rewrite references. Preserve vendor payloads verbatim.

An extension embeds the same required `language` and `value` directly. Its value describes one complete resource. Optional common metadata is `id`, `name`, `namespace`, `catalog`, `description`, `comment`, `owner`, `dependsOn`, `actions` and `target`. The group supplies kind. Do not repeat `kind`, `handler`, `version`, `extension` or `Definition`. Allow the same key in distinct kinds. Extension keys identify declarations and never override the physical name in the DSL. Verify name and dependencies before generation.

References use the full grouped path, such as `#/extensions/synonyms/OrderLookup`, `#/extensions/rules/Guard` or `./metrics.yaml#/extensions/timescaledb.hypertables/Events`. Escape each pointer token normally. Moving a declaration changes the pointer even with a stable ID. A grouped member may be supplied by a sole include directive before composition.

### Upgrading from 0.4.0

1. Preserve language and translate text or structured value to value. For bytes retain base64 and qualify the grammar. Record origin, encoding context and any source-only information before dropping wrappers. Refuse lossless conversion if the new grammar cannot recover intent or placement.
2. Convert local options through a verified vendor grammar. Preserve the existing structured facts. Never copy arbitrary option bags into a fabricated DSL. Combine multiple fragments only when the vendor accepts the resulting expression.
3. Map each objects entry through its provider kind registry, flatten its complete native body and rewrite all dependent pointers, including references in other documents. Do not guess pluralization or silently merge collisions. Verify before assigning 0.5.0. Historical 0.4.0 workbooks and PoCs keep their original syntax.

## Coverage and temporal tables

`coverage.status` is `complete`, `partial` or `unknown`. `scope` identifies the inventoried objects. `visibility` identifies the comparable catalog visibility context without credentials. A claim of completeness applies only inside that scope. Block removals unless both snapshots cover the affected path completely under equivalent visibility and database identity. Require separate authorization for destructive changes. An application contract or observed document sample cannot establish database enforcement. Report unknown facts outside the declaration and withhold verification.

```yaml
coverage: {status: partial, scope: sales, visibility: catalogReader}
```

A table with `temporal.mode: systemVersioned` keeps database-managed row history. Optional `period` gives the distinct local start and end properties in order. Optional `history` points to a separate table. Both imply dependencies. Preserve vendor period syntax, generated columns and retention in the relevant inline expressions. History rows require independent evidence.

```yaml
tables:
  Orders:
    temporal:
      mode: systemVersioned
      period: ["#/tables/Orders/properties/start", "#/tables/Orders/properties/end"]
      history: "#/tables/OrdersHistory"
    properties:
      start: {type: datetime2}
      end: {type: datetime2}
  OrdersHistory:
    name: orders_history
```

### Discovery from approved declarations

Discovery may compose an inventory with another reviewed DBAPI revision. Match stable identity and unchanged keys inside the same physical scope. Require explicit reconciliation for a move, an inferred rename, a changed type, changed authorization or conflicting evidence. Preserve inventory visibility and all known physical facts. The exporter supplies the format version. API release metadata, operations, parameter slots, schemas, wire codecs and explicit action allowlists belong to the approved revision. Resolve global pointers after expansion and verify declared dependencies against parsed commands where possible. Never infer authorization from a grant, a query log or an observed key.

Require independent evidence for external implementations, registration, key templates, expiry and dynamic properties. Keep open schemas open. Unknown information stays unresolved in inspection diagnostics. A missing fact in a partial export has no removal authority. Do not treat live listeners, row contents or historical population as DDL. Keep the same DBAPI document structure for every source and revision. See the [combined discovery and operation migration examples](poc/operations/README.md).

## Complete examples

These are self-contained DBAPI documents. They show how to declare a bounded set of objects. Unlisted database objects are outside the examples' scope.

### PostgreSQL with JSONB and a covering index

```yaml
dbapi: 0.5.0
coverage: {status: partial, scope: sales, visibility: catalogReader}
info: {title: Sales, version: "2.1.0"}
database: {type: postgresql, version: "17", name: trading, defaultNamespace: sales}
namespaces:
  sales: {name: sales}
enums:
  State:
    name: order_state
    values:
      New: {value: new}
      Paid: {value: paid}
    order: ["#/enums/State/values/New", "#/enums/State/values/Paid"]
tables:
  Customers:
    name: customers
    shape: closed
    properties:
      id:
        type: bigint
        constraints:
          customers_pk:
            kind: primaryKey
            validation: {mode: native, state: validated}
    propertyOrder: ["#/tables/Customers/properties/id"]
  Orders:
    id: sales-orders
    name: orders
    shape: closed
    properties:
      id:
        type: bigint
        generation:
          kind: identity
          mode: always
          name: orders_id_seq
          start: 1000
          increment: 10
          min: 1
          max: "9223372036854775807"
          cache: 50
        constraints:
          orders_pk:
            kind: primaryKey
            validation: {mode: native, state: validated}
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
      state:
        type: "#/enums/State"
        default: {literal: new}
      created_at:
        type: timestamp with time zone
        default: {expression: CURRENT_TIMESTAMP}
      total: {type: "numeric(12,2)"}
      tax:
        type: "numeric(12,2)"
        nullable: true
        generation: {kind: computed, mode: stored, expression: "total * 0.20"}
      payload:
        type: jsonb
        constraints:
          payload_object:
            kind: check
            expression: "jsonb_typeof(payload) = 'object'"
            validation: {mode: native, state: validated}
        default: {literal: {}}
        document:
          schema: "#/components/schemas/Payload"
          validation:
            mode: native
            via: ["#/tables/Orders/constraints/payload_object"]
      note: {id: order-comment, type: text, nullable: true}
    propertyOrder:
      - "#/tables/Orders/properties/id"
      - "#/tables/Orders/properties/customer_id"
      - "#/tables/Orders/properties/state"
      - "#/tables/Orders/properties/created_at"
      - "#/tables/Orders/properties/total"
      - "#/tables/Orders/properties/tax"
      - "#/tables/Orders/properties/payload"
      - "#/tables/Orders/properties/note"
    keys:
      ById:
        purpose: identity
        fields: ["#/tables/Orders/properties/id"]
        unique: true
        validation: {mode: native, via: ["#/tables/Orders/constraints/orders_pk"]}
    indexes:
      recent_paid:
        method: btree
        keys:
          - field: "#/tables/Orders/properties/customer_id"
          - field: "#/tables/Orders/properties/created_at"
            direction: desc
            nulls: last
        include: ["#/tables/Orders/properties/total"]
        where: "state = 'paid'"
      payload_search:
        method: gin
        keys:
          - field: "#/tables/Orders/properties/payload"
            extension: {language: sql, value: jsonb_path_ops}
      buyer_id:
        method: btree
        keys:
          - path:
              field: "#/tables/Orders/properties/payload"
              segments: [buyer, id]
              result: text
components:
  schemas:
    Payload:
      type: object
      additionalProperties: true
```

The check proves only that the JSONB value is an object. The index can extract a buyer ID from documents that have one. It gives no guarantee that this property exists.

### ClickHouse with retention and materialized storage

```yaml
dbapi: 0.5.0
coverage: {status: partial, scope: sales, visibility: catalogReader}
info: {title: Event totals, version: "1.3.0"}
database: {type: clickhouse, version: "26.11", name: sales, defaultNamespace: sales}
tables:
  Events:
    name: events
    shape: closed
    properties:
      customer_id: {type: UInt64}
      created: {type: "DateTime('UTC')"}
      amount: {type: "Decimal(12, 2)"}
      tags:
        type: Array(String)
      comment: {type: Nullable(String), nullable: true}
    propertyOrder:
      - "#/tables/Events/properties/customer_id"
      - "#/tables/Events/properties/created"
      - "#/tables/Events/properties/amount"
      - "#/tables/Events/properties/tags"
      - "#/tables/Events/properties/comment"
    partitioning:
      method: expression
      expression: toYYYYMM(created)
    layout:
      primaryKey:
        - field: "#/tables/Events/properties/customer_id"
      orderBy:
        - field: "#/tables/Events/properties/customer_id"
        - field: "#/tables/Events/properties/created"
    indexes:
      by_amount:
        purpose: skipping
        method: minmax
        keys: [{field: "#/tables/Events/properties/amount"}]
        extension: {language: sql, value: GRANULARITY 4}
    lifecycle:
      Archive:
        expression: created + INTERVAL 30 DAY
        action: move
        destination: {kind: volume, name: cold}
      Expire:
        expression: created + INTERVAL 365 DAY
        action: delete
    lifecycleOrder: ["#/tables/Events/lifecycle/Archive", "#/tables/Events/lifecycle/Expire"]
    storage:
      extension: {language: sql, value: ENGINE = MergeTree}
    extension:
      language: sql
      value: SETTINGS index_granularity = 4096, storage_policy = 'hot_cold'
materializedViews:
  Totals:
    name: totals
    query: SELECT customer_id, sum(amount) AS total FROM sales.events GROUP BY customer_id
    dependsOn: ["#/tables/Events"]
    properties:
      customer_id: {type: UInt64}
      total: {type: "Decimal(38, 2)"}
    propertyOrder:
      - "#/materializedViews/Totals/properties/customer_id"
      - "#/materializedViews/Totals/properties/total"
    materialization:
      refresh: onInsert
      storage:
        mode: owned
        layout:
          orderBy:
            - field: "#/materializedViews/Totals/properties/customer_id"
        extension: {language: sql, value: ENGINE = SummingMergeTree}
```

This example assumes the engine already has a storage policy named `hot_cold` with a `cold` volume. The primary key is a physical layout attribute. The declaration makes no uniqueness, historical coverage or automatic expiration guarantee for the separate aggregate storage.

## Conformance

A reader must state what it can validate. A syntax-valid document may be incomplete for physical reproduction.

| Level | Acceptance conditions |
|---|---|
| Structural | Recognized format version, required header, unique keys, well-typed fields, valid alternatives and explicit value order where required. |
| Referential | All declared references resolve to the right kinds and scopes. Reject duplicate stable IDs, wrong owners, mismatched foreign-key arity and inconsistent ordering lists. Distinguish legal mutual references from cycles in composition or partition ancestry. |
| Physical | For every in-scope member, the native type, ordered layout, effective defaults, validation, ownership and engine settings relevant to recreation are represented by common fields, pinned provider defaults or complete native definitions. Unknown values block a physical completeness claim. |
| Verified | Compare an independent inventory of the intended scope with the reproduced catalog, including owned objects and opaque definitions. Verify declared behavioral guarantees where applicable. Round-tripping through the same incomplete reader is insufficient evidence. |

### Comparison and preservation

1. Compose the document, resolve references and normalize omitted flags. Keep the distinction between absent fields, empty strings, zero, explicit null data and inherited settings.
2. Match stable IDs first. Match remaining declaration keys inside a matched owner when IDs do not conflict. For unmatched members without IDs, infer a rename only from a single identical match in both directions after excluding the key and its implicit name. Show the inference. A generator must require either a stable ID match or review of the specific inferred source and destination before emitting a rename. Leave ambiguous matches separate.
3. Compare maps independently of their serialization order. Preserve order for terms, signature parameters, foreign keys, positional outputs, enum labels and lifecycle rules. Compare literal values without interpreting them as references. Keep opaque text exact unless a provider proves an equivalent canonical form.
4. Infer dependencies from structured fields and understood expressions. Merge explicit pointers. Report unresolved dependencies, unsupported clauses and partial mappings at the nearest global declaration pointer. An unrecognized value must never disappear silently.
5. Describe generated sequences, backing indexes and private storage under their owner. Ignore generated names only when the provider can prove ownership and the name has no independent public identity. Preserve other physical differences.
6. Treat absence as removal only when both documents cover the same complete scope. A partial export gives no authority to remove unobserved objects. Differences in permissions, comments and settings remain reviewable even if column shapes match.

### Upgrading from 0.3.0

Replace a physical `nativeType` with `type`. For a `typeRef`, emit its pointer as `type` when the resolved physical declaration matches. Reject conflicting declarations. Preserve unrepresentable modifiers in the exact native expression and retain the dependency. Redirect pointers to removed fields. Never reinterpret an old logical `type` as a vendor spelling. Preserve application constraints in the corresponding contract and report missing physical information. Readers must reject legacy `nativeType` and `typeRef` fields in 0.5.0 descriptors.

### Reading earlier Option D documents

The format version is separate from the API revision. An implementation upgrading `0.2.0-option-d` must resolve the original semantics before assigning `0.5.0`.

| Earlier representation | Current representation |
|---|---|
| `options.identity: always` | `generation: {kind: identity, mode: always}` plus any known sequence configuration. Do not invent missing sequence settings. |
| `options.generation` and `options.expression` | `generation.kind: computed`, expression and stored or virtual mode. Preserve native distinctions. |
| Enum labels in `options.order` | Resolve each label to an enum member and emit ordered global pointers in `order`. |
| Constraint `options.validated` | Map a known boolean to `validation.state` of `validated` or `unvalidated`. An unknown state remains unresolved. |
| `options.orderBy`, `partitionBy`, `primaryKey` | Use `layout` terms and `partitioning` when their meaning is established. Keep expressions opaque when necessary. |
| `options.createSQL` or `options.definition` | Use `extension` with a verified grammar and unambiguous placement. A partial index expression cannot stand in for its full definition. |

## Operations

Generate application operations only for enabled actions. Explicit operations remain callable independently. `reads` and `writes` list global pointers. A write's `effect` describes its mode and completion. A result declares `cardinality`, decoding via `decode` and an optional `schema` pointer. A `zeroOrOne` lookup rejects multiple rows. A declaration of the ability to call an operation does not confer database authorization.

Declare each argument once under `command.parameters`. Its key names the caller's argument. Its schema is a global [JSON Pointer](https://www.rfc-editor.org/rfc/rfc6901) to the validation rules. The runner derives the request object from this map. There is no operation-level inputs declaration or separate lookup schema.

## Boolean defaults

Every DBAPI boolean flag defaults to `false`. Write a flag only when it is `true`. Readers also accept explicit `false`. Reject null, strings and numbers in flag positions. The same rule applies to properties, named command parameters, keys, indexes and other DBAPI declarations.

```yaml
properties:
  email: {type: string, required: true}
  nickname: {type: string, nullable: true}
  label: {type: string}
```

In this MongoDB example, `string` is the BSON type. In a document, email must exist and cannot be null. Nickname may be absent or null. Label may be absent but cannot be null. A fixed SQL row always has its declared columns. That physical guarantee is independent of the flag. On a command parameter, omitted `required` allows the caller to omit the argument. Its schema and binding still govern null and omission.

Resolve composition conflicts first. Then treat absent and explicit false flags identically for comparison and serialization. A change from true to omitted disables a flag. Keep unknown catalog facts in import diagnostics until resolved. Never remove literal data, native payloads, or embedded JSON Schema keywords such as `additionalProperties: false`. JSON Schema `required` remains a list.

## Reference format

Use quoted URI fragments such as `"#/tables/Orders"` for every internal DBAPI reference. The leading hash is significant in YAML. Without quotes it starts a comment. A bare slash path, a short resource name and an operation-local path are invalid as DBAPI references. Keep native SQL slots, HTTP routes, Redis templates, JSON Schema and workflow fixture data in their native syntax.

| Purpose | YAML value |
|---|---|
| Refer to the composed document | `"#/tables/Orders"` |
| Read a field from a separate document | `"./shared.yaml#/components/schemas/OrderId"` |
| Insert a declaration from a file | `{include: ./operations/findOrder.yaml}` |
| Refer to a runtime argument | `"#/runtime/operations/findOrder/parameters/order_id"` |

### Splitting a specification across files

A document may compose an operation from an adjacent file.

```yaml
operations:
  findOrder:
    include: ./operations/findOrder.yaml
```

The included operation uses `reads: ["#/tables/Orders"]` and `schema: "./shared.yaml#/components/schemas/OrderId"`.

1. Resolve an include path against the physical file that contains the directive. Replace the whole directive with the declaration. Reject extra sibling fields and include cycles.
2. Expand single-property constraints after composition, then resolve references. An included declaration belongs to its entry document. Its internal fragments start at that document's root. A relative external reference uses the **entry file** as its base, so the example reads shared.yaml beside the entry file. Moving the included operation does not change its references.
3. For an external reference, load the target as its own document and resolve the fragment there. A path without a fragment denotes the whole file. Resolvers must declare their allowed URI schemes and file boundaries. The split example uses a parameter schema in a separate document.
4. Within each fragment, decode URI percent escapes once before JSON Pointer traversal. Encode a literal slash in a key as `~1`, tilde as `~0`, space as `%20` and hash as `%23`. Never apply URI decoding to the resulting data.

Composition is a DBAPI convention applied before [URI fragment traversal](https://www.rfc-editor.org/rfc/rfc6901#section-6). It preserves one global declaration tree across file boundaries. Runtime values belong only to the active execution.

## SQL binding

```yaml
operations:
  findOrder:
    reads: ["#/tables/Orders"]
    command:
      language: sql
      statement: SELECT order_id, buyer, state FROM main.orders WHERE order_id = ?
      parameters:
        order_id:
          schema: "#/components/schemas/Order/properties/order_id"
          required: true
          slot: "?"
    result:
      cardinality: zeroOrOne
      schema: "#/components/schemas/Order"
      decode: rows
```

A caller supplies `{"order_id":"o7"}`. Validate the object and bind the string o7 to the driver slot. SQL uses no runtime reference for this assignment. For repeated anonymous placeholders, specify a one-based position on each parameter. Map order is immaterial. Numbered or named slots retain the driver's syntax. Bind values through the driver and never interpolate them into query text.

## Structured commands

In a request with nested values, the parameter declaration stays the same. A global pointer identifies the value in each required destination. For example, the MongoDB read uses this command.

```yaml
command:
  language: mongo
  parameters:
    order_id:
      schema: "#/components/schemas/Order/properties/order_id"
      required: true
  command:
    find: orders
    filter:
      order_id: "#/runtime/operations/findOrder/parameters/order_id"
    projection: { _id: 0, order_id: 1, buyer: 1, state: 1 }
```

Elasticsearch uses one order ID for both the URL and the body. Redis key templates use explicit global parameter bindings. Native paths, placeholders, patterns, schema keywords and command text are opaque. In mixed value slots wrap a literal path as `{literal: /orders/current}`.

## Resolution and validation

All pointers start at one global root per invocation. The runner attaches an isolated runtime member to the declaration tree for the duration of a call. No implicit root, local lookup, alias or fallback is allowed.

| Target | Pointer |
|---|---|
| Operation | `#/operations/findOrder` |
| Parameter definition | `#/operations/findOrder/command/parameters/order_id` |
| Parameter schema | `#/components/schemas/Order/properties/order_id` |
| Bound parameter value | `#/runtime/operations/findOrder/parameters/order_id` |
| Stored column | `#/tables/Orders/properties/order_id` |
| Workflow result | `#/runtime/workflows/checkout/steps/create/outputs/id` |

Use ~0 for a tilde and ~1 for a slash inside a pointer token. A missing target fails resolution. A resolved null retains its type. Never interpret a bound value as another pointer.

A runner builds a closed JSON Schema object from the parameter schemas and the names marked required. The flag describes caller obligations independently of storage. For example, a Redis hash field can be absent while the save operation requires a value. The workflow's input object contains concrete argument values. It does not declare a schema.

These orders examples have independent parameter constraints. Cross-field requirements cannot be inferred from individual field schemas. Model a related group as one object-valued parameter referencing a complete schema when such validation is needed.


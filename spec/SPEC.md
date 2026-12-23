# DBAPI specification 0.1.0

**Status** · Release candidate · YAML or JSON · One document per database API revision

DBAPI describes the database objects an application can address, the physical definitions needed to compare or recreate them, and the operations an application may call. It records the desired state at a revision. The same state can result from different SQL scripts, data changes or deployment histories. Those histories cannot be inferred from this document.

[Document](#document) · [Compact declarations](#compact-declarations) · [Expressions](#expressions) · [Entity catalog](#entity-catalog) · [Storage](#storage) · [Keys and indexes](#keys-and-indexes) · [Lifecycle and layout](#lifecycle-and-layout) · [Programmable objects](#programmable-objects) · [Native definitions](#native-definitions) · [Grouped extensions](#grouped-extensions) · [Discovery](#discovery-from-approved-declarations) · [Examples](#complete-examples) · [Conformance](#conformance) · [Operations](#operations) · [References](#reference-format)

## Document

```yaml
dbapi: 0.1.0
info:
  title: Orders
  version: "2.1.0"
database:
  type: postgresql
  language: sql
  version: "17"
  name: trading
  defaultNamespace: sales
tables:
  orders:
    properties:
      id: {type: bigint}
```

The example is complete for a small logical contract. A declaration intended for physical reconstruction must also satisfy the [physical conformance rules](#conformance).

| Field | Cardinality | Meaning |
|---|---|---|
| `dbapi` | Required | The format version is independent of the API revision. Use the string `0.1.0` for this specification |
| `info` | Optional | Supply `title` and `version` together for an identified API revision. Omit this block when importing SQL without release metadata. Optional `description`. |
| `database` | Required | Use the dialect string alone or an object with `type` for the dialect. Supply `version` and `name` only when the engine version and physical database name are known. Optional `language` sets the document-wide default for [expressions](#expressions). Optional `defaultNamespace`, `catalog`, `encoding`, `collation`, `owner`, `comment`, `$ext`. |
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
| `dependsOn` | Use local keys for dependencies on properties of this entity and global pointers for other declarations. Combine with dependencies inferred from other fields. |
| `actions` | Explicitly enabled application actions such as `read` or `create`. Omitted or empty enables none. These do not grant database privileges. |
| `$ext` | Optional vendor-specific fragment under the [native preservation rules](#native-definitions). |

Use [local property keys](#local-property-links) for links to properties of the current entity. For other declarations use global URI JSON Pointers, for example `"#/tables/orders/properties/id"` from another table or `"./types.yaml#/enums/Status"` across files. Quote fragments in YAML. Identifiers inside SQL, vendor payloads and JSON Schema follow their own languages. The [reference rules](#reference-format) also apply to runtime bindings.

### Physical names and declaration keys

Use the exact physical name as the default declaration key for every named database entity and member, including grouped vendor resources. Apply this rule within each owning map, from namespaces and tables to routine arguments, properties, indexes and named constraints.

- Use the identifier as resolved by the provider. Apply its rules for unquoted identifiers during SQL import. Preserve the resulting case, punctuation and whitespace without SQL delimiters. Keep namespace and catalog in their own fields. Never split a key at a dot or change its case for display. Quote YAML keys when necessary to preserve strings.
- Omit `name` when the declaration key already supplies the physical name. An explicit identical `name` is equivalent to omission, except where a constraint requires it to distinguish a physical name from a derived key. Use the expanded declaration with the exact `name` for an explicit alias, a namespace collision or a routine overload. Produce SQL from the physical name and scope. Resolve references by declaration key only.
- On fresh discovery, reserve actual names before allocating collision keys. For equal names in one map, order by catalog, namespace, owner and provider identity, including ordered input signature for overloads. Compare strings by Unicode code point. Give the first declaration the physical key and suffix the others with `~2`, `~3` and so on, skipping reserved keys. Preserve existing unambiguous assignments when reconciling an approved revision. Report unresolved collisions rather than overwriting declarations or relying on discovery order. More specific constraint allocation rules take precedence.
- An unnamed constraint, anonymous argument or resource without a physical name keeps its prescribed derived or application key. Never generate a physical identifier from such a key. Operations, reusable schemas and driver bindings keep their application or binding identifiers. A grouped resource's key or `name` cannot override an identifier in its native definition.
- Keep a stable `id` across a rename or move when present. A key change requires updating affected local keys and global pointers, including external consumers. Changing only an alias leaves the physical name unchanged. Never silently rekey an authored document when compacting it.

## Compact declarations

A compact declaration and its expansion describe one entity at the same declaration key. Readers MUST accept both forms below. Writers SHOULD use the compact form when expansion preserves every declared fact. Use the object form for additional options, identifiers, comments or explicit overrides. A compact value can be used as an attachment target when its expanded form is an eligible declaration. Never discard such fields to obtain a short form.

In this table, `T` is a nonempty native type string or a global pointer to an enum, domain or type. `P` is a global pointer of the specified kind. Other letters stand for values at the indicated position. These symbols describe the grammar and are not document fields.

| Declaration position | Compact value | Expansion |
|---|---|---|
| `database` | Dialect string `D` | `{type: D}` |
| Each `enums` entry | Ordered label array `A` | `{enum: A}` |
| Each `properties` or `systemFields` entry, each `domains` entry, or a type descriptor at `items`, `subtype`, `keyType` or `valueType` | `T` | `{type: T}` |
| Each aggregate `inputs` element | `T` | `{type: T}` |
| Each function or procedure `parameters` entry | `T` | `{type: T, mode: in}` |
| Function or aggregate `returns` | `T` | `{type: T, cardinality: one}` |
| Key pattern `address` | Template string `S` | `{template: S}` |
| `document` or `message` | Schema pointer `P` | `{schema: P}` |
| Edge type `from` or `to` | Node type pointer `P` | `[P]` |
| Each role `memberships` entry | Role pointer `P` | `{role: P}` |
| `rowSecurity` | Mode string `M` | `{mode: M}` |
| Each unnamed `checks` element | Nonempty expression string `S` | `{$check: S}` |
| Each `indexes` entry | Nonempty array `A` of local property keys | `{keys: A}` |
| Each `partitioning.terms`, `layout.orderBy`, `layout.primaryKey`, `layout.clusterBy` or `layout.shardBy` element | Local property key `K` | `{field: K}` |
| Operation `result` | The string `none` | `{cardinality: none, decode: discardAfterSuccess}` |

Apply these rules recursively at **declared DBAPI positions only**. A field named `type`, `include`, `$ref`, `$ext` or `properties` in a declaration map is a member key. Do not expand inside literal data, JSON Schema, command payloads, expressions or vendor DSL. A type string always denotes the complete type at that position. Never parse dots, brackets or modifiers as structural shorthand. A descriptor with an unknown type cannot be reduced to a string.

[Materialized views](#materialized-view-declarations), [constraints](#constraints), [index terms](#index-representation), [expressions](#expressions) and [command parameters](#command-parameters) have their own position-specific rules. In particular, command parameters distinguish schema references from native types. Routine and key-template parameters do not acquire command binding semantics.

### Expansion and identity

1. Reject duplicate mapping keys and compose `include` and `$ref` directives. Expand declarations using the containing collection and position, before resolving declaration references, validating dependencies, comparing revisions or generating DDL. Each expansion must be deterministic and idempotent.
2. Resolve global pointers on the **expanded declaration tree**. The expanded object defines the public member paths even when the source has only a scalar or list. Preserve the existing pointer conventions for ordered arrays, index terms, expression payloads and foreign key occurrences. Completion of a compact form must never infer an unknown catalog fact.
3. Tools reporting source locations must map expanded members back to their source scalar, list element or object. For consumers that only traverse serialized JSON, export the expanded form. A change of form alone produces no semantic difference, rename, migration or change of stable identity.
4. Reject conflicting forms at the same declaration, including duplicate facts supplied by a flat field and its wrapper. Apply [boolean defaults](#boolean-defaults) only after checking composition conflicts. Preserve the difference between absent data and explicit null, zero, false or empty values.

## Expressions

A declaration uses an unprefixed field for a literal or structured value and a `$`-prefixed field for the provider expression that supplies the same fact. When both forms exist, choose **one form per field per owner**. Reject both together even if their values appear equivalent. Test presence by key, including null and false. A required choice must have exactly one value. Optional choices may be absent.

Only the positions defined below accept expression fields. An expression-only field such as `$query` has no unprefixed alternative. Never synthesize a prefixed version of an identifier, type, reference, constraint map, permission or operation binding. A `$` in a declaration key, parameter name, JSON Schema or native payload retains its own meaning.

| Structured or literal field | Native field | Position and meaning |
|---|---|---|
| `default` or `defaultSequence` | `$default` | Default value on a property, domain, routine parameter or named default constraint |
| `keys` | `$keys` | Ordered index keys on any index owner |
| `terms` | `$terms` | Ordered partitioning or exclusion terms |
| `bounds` | `$bounds` | One native partition bound on `partitionOf` |
| `orderBy`, `primaryKey`, `clusterBy`, `shardBy` | `$orderBy`, `$primaryKey`, `$clusterBy`, `$shardBy` | Corresponding physical layout lists, including owned materialized view storage. No logical key or uniqueness is implied. |
| `duration` | `$duration` or `$at` | Lifecycle interval or evaluation time respectively. Choose one timing source. |
| `groupBy` | `$groupBy` | Ordered grouping terms of a lifecycle rule |
| `assignments` | `$assignments` | Lifecycle assignments, preserving target and value together in each native term |
| `schedule` | `$schedule` | Scheduled refresh or job schedule in the provider language |

| Expression-only field | Position |
|---|---|
| `$compute` | Formula on a computed generation descriptor |
| `$onUpdate` | Automatic property update, distinct from a foreign key's `onUpdate` action |
| `$check` | Check constraint predicate or policy predicate for proposed rows |
| `$using` | Policy predicate for visible rows |
| `$where` | Index or exclusion predicate, lifecycle filter or publication member filter |
| `$query` | View or materialized view query |
| `$body` | Routine, trigger or job body |
| `$when` | Trigger condition |
| `$definition` | Complete definition of one [grouped vendor resource](#grouped-extensions) |
| `$ext` | Additional [vendor-specific fragment](#native-definitions) with no dedicated field on its owner |

These rules apply at every supported occurrence of a declaration, including nested members. The name identifies the expression's purpose. A generic expression field is invalid. The `expression` member of a language override carries the payload and is valid only as part of that wrapper.

Every expression field accepts the same two forms.

- **Short form** — Supply the native payload directly, as in `$default: CURRENT_TIMESTAMP` or `$where: {active: true}`. Preserve the native type, including ordered arrays, structured documents and scalar values where legal.
- **Expanded form** — A map with exactly the keys `language` and `expression` specifies a nonempty language identifier and one native payload. Validate this shape as an explicit override. Every other shape is a short payload subject to the selected grammar.

Decode the wrapper once. If native data itself has exactly those two keys, put the entire map inside the expanded form's `expression`. Never interpret nested vendor operators, `include` or `$ref` directives or pointer-like strings inside the payload as DBAPI instructions. Recognize expression fields only at defined declaration positions. Names in declaration maps, native type strings, literal data, embedded JSON Schema and operation commands retain their own syntax. In particular, `command.language` selects the operation binding independently.

### Native term lists

`$keys`, `$terms`, `$orderBy`, `$primaryKey`, `$clusterBy`, `$shardBy`, `$groupBy` and `$assignments` take a **nonempty ordered array**. The expanded form wraps the whole array with `language` and `expression`. The chosen language applies to every element. Never split an expression string on commas, infer order from a map or interpret an element as a DBAPI field descriptor or language override.

- Each element represents one complete term in provider syntax, including its modifiers. SQL terms are nonempty strings. A document language can use native structured elements when the provider grammar permits them. Preserve order and repetitions subject to provider rules.
- Prefer the structured list when every term can be represented exactly. If any term requires native syntax, use the native form for **the entire list**, including ordinary column names. A string in a structured property list is a local declaration key. A string in a native list is provider text and uses physical identifiers and provider quoting.
- The owner supplies surrounding keywords, list separators and statement syntax. Keep separate predicates, included columns, index methods and owner options outside the terms. Do not copy a complete statement into a term. Each list on an owner chooses its form independently.
- Keep the chosen field name when expanding compact declarations. A native list is not shorthand for its structured counterpart. A pointer to a short native array element ends with the field and its ordinal. For an explicit language wrapper, traverse `expression` before the ordinal. References into native payloads do not establish database dependencies.

### Language resolution

1. An expanded form overrides the language for that payload alone. Sibling expressions resolve independently.
2. Otherwise inherit `database.language` from the document containing the declaration after composition. Fragments inserted by `include` or `$ref` inherit the entry document's default. References to separate documents preserve the target document's default.
3. If both are omitted, use the provider's unambiguous default for that position. If the language is ambiguous, require an explicit choice. An unknown or incompatible language never falls back to another language. Preserve the payload for review, report the affected path and block exact generation until supported.

Here the parameter default inherits SQL while the routine body selects PL/pgSQL.

```yaml
database: {type: postgresql, language: sql}
functions:
  add_one:
    parameters:
      n: {type: integer, mode: in, $default: "1 + 1"}
    parameterOrder: [n]
    returns: {type: integer, cardinality: one}
    $body:
      language: plpgsql
      expression: |
        BEGIN
          RETURN n + 1;
        END;
```

This MongoDB query fragment inherits MQL. The pipeline stages and nested operators belong to MongoDB.

```yaml
$query:
  - $match: {active: true}
  - $group:
      _id: "$customer_id"
      total: {$sum: "$amount"}
```

## Entity catalog

Common collections map declaration keys to entities. Omit a redundant `name` only when the physical name follows from the key. Where provider defaults suffice, a namespace, tablespace or sequence may use an empty object. An empty object never supplies missing discovery evidence. The extensions collection groups these maps by kind. Independent entities live at the root. Common owned members live under their parent. Vendor entities always live at the root. A provider must never add a provider-named root section.

| Collection | Declaration fields and interpretation |
|---|---|
| `namespaces`, `tablespaces` | Ownership, encoding, collation, defaults and storage options. Refer to a tablespace using `storage.tablespace`. |
| `tables`, `collections`, `keyPatterns`, `foreignTables` | Stored or externally backed data. Use the common storage fields below. A foreign table adds a `server` pointer and remote `$ext`. |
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

Use inline `$ext` for one vendor expression on a declaration. Use root `extensions` for any named vendor entity, including one attached to a member. Never nest `extensions`.

### Type declarations

- A reusable enum accepts an ordered array of exact labels or an object with a required `enum` array. Use the array alone when the key supplies the physical name and no other fields are needed. Use the object for a different `name`, scope override, `id`, owner, documentation, dependencies or `$ext`. Preserve provider codes in `$ext` when required. Never add a separate `values` map or `order` list.
- Preserve label order and exact values. Validate label types, uniqueness and empty sets against the provider. Quote strings where YAML would otherwise change their type. Compare distinct labels by value and report reordering separately. Inline enum types remain native type strings. JSON Schema `enum` keywords retain their own meaning.
- In the default namespace `sales`, `order_state: [new, paid]` under `enums` expands to `order_state: {enum: [new, paid]}`. Both use `#/enums/order_state` for the type and `#/enums/order_state/enum/1` for the second label in this revision. Resolve the latter after expansion. A direct ordinal below the declaration key is invalid. Adding metadata leaves both paths unchanged.
- A domain declares its base via `type`. It may specify `nullable`, a default, `collation` and nested check constraints.
- A type has `kind` such as `composite`, `range`, `array`, `map` or `alias`. Use `properties` and `propertyOrder` for records, `items` for elements, `keyType` and `valueType` for maps and `subtype` for ranges. Each type position accepts a property type descriptor. Preserve native comparison, canonicalization and encoding settings under `$ext`.
- Collations may declare `locale` and `version`. Put native selection and comparison clauses in the [collation fragment](#placement-of-vendor-syntax). A `collation` value is a pointer or a native descriptor such as `{name: "C"}`.

## Storage

Entities and nested records with a property contract are **closed by default**. Set `additionalProperties: true` on the owner to allow additional, undeclared properties. Omission and `additionalProperties: false` are equivalent. This boolean flag applies only to that record level. Inside an embedded JSON Schema, `additionalProperties` follows the schema dialect’s value and default rules. It does not change `required`, `nullable`, embedded JSON Schema rules or database enforcement. Reject `shape` as a DBAPI option.

`properties` maps declaration keys to [type strings or property objects](#compact-declarations). Options such as `nullable`, a physical name override or a default require the object form. Use `propertyOrder` for physical ordinal positions. If present it must enumerate every directly declared property key exactly once. A complete physical table must supply this order where relevant. Keep system-assigned fields in `systemFields`.

### Property descriptors

| Field | Rule |
|---|---|
| `type` | One nonempty string. Use the exact provider type expression including modifiers, or a global URI pointer to a declared enum, domain or type. The provider and version determine the meaning of every literal. |
| `charset`, `collation` | Keep independently declared settings. Do not repeat modifiers already encoded in the type. |
| `nullable`, `required` | Allow null and require presence respectively. Both default to false. A non-null column with a default can still be omitted from an insert. |
| `default` | Literal data, including `default: new`, `default: 0`, `default: false`, `default: []` and `default: {}`. Explicit `default: null` differs from an absent default. |
| `$default` | Computed default, for example `$default: CURRENT_TIMESTAMP`. |
| `defaultSequence` | Global pointer to an independently declared sequence, for example `defaultSequence: "#/sequences/OrderIds"`. |
| `generation` | Identity or computed value. Excludes an independent default. See below. |
| `primaryKey`, `unique` | Optional flag or details object for one unnamed [single-property key](#single-property-keys). Property `unique` also accepts an array for multiple unnamed constraints. |
| `checks` | Optional nonempty array of unnamed [checks](#checks) on this property. |
| `foreignKeys` | Optional nonempty map of [foreign key mappings](#foreign-keys) on a direct property. |
| `$onUpdate` | Expression for an automatic property update. The foreign key action `onUpdate` stays unprefixed. |
| `items`, `properties`, `document` | Nested descriptors or `document.schema` pointing to an embedded JSON Schema. Specify `document.validation` independently. |
| `serialization` | API representation including `encoding`, `format` and precision policy. A storage type alone never determines the wire representation. |
| `storage`, `$ext` | Persisted codec, compression, generated storage, encryption key reference, masking or physical storage attributes. |

Properties, domains, routine parameters and named default constraints accept at most one of `default`, `$default` and `defaultSequence` where supported. Test presence by key, including for null and false. A named default constraint requires exactly one alternative. An identity or computed generation excludes all three. Every `default` value is literal, including objects with keys such as `language`, `expression`, `sequence` or `$default`. Never expand `include` or `$ref` directives or resolve references inside it.

The `type` rule applies to properties, system fields, domain bases, sequence types, routine signatures and nested type descriptors. A pointer such as `"#/enums/order_state"` or `"./types.yaml#/domains/Email"` resolves to the declared physical name and namespace. Reject a pointer to a non-type. Preserve native composite expressions such as `Array(String)` as a single string. Use explicit dependency pointers when a nested type cannot be linked by parsing. Do not duplicate element types in `items` unless the provider declares separate members.

Omit `type` for schemaless values with no declared database type. An unknown required catalog type blocks physical completeness. Do not invent a default. Keep wire formats and semantic constraints such as email in serialization or referenced JSON Schema. JSON Schema and vendor payloads keep their own syntax. A property using a native type with embedded nullability must agree with the DBAPI flag. A JSON path used by an index does not establish a required property, a type or a complete JSON document schema.

### Identity and generated values

Use `generation.kind: identity` with `mode: always` or `byDefault`. The identity definition owns its generated sequence and may include `name`, `type`, `start`, `increment`, `min`, `max`, `cycle`, `cache` and native options. Use integer values or exact base-ten integer strings. Increment cannot be zero. Preserve negative increments and bounds. Express a native unbounded limit with the string `unbounded` when applicable. Persist declared starting values separately from live counters, which are outside schema state.

Use `generation.kind: computed` with a required `$compute` and `mode: stored` or `virtual`. Identity generation forbids `$compute`. Preserve distinctions such as engine-specific alias or materialized columns under `generation.$ext`. Use an independently declared sequence and `defaultSequence` when multiple columns share a generator. Never duplicate an automatically owned identity sequence as a second independent object.

### Nonrelational resources

A key pattern declares `address`, typed `parameters`, `storageType`, properties and optional expiry. The address is a template string or an object with `template`. A collection can attach `document.schema`, validation and native mapping options. A stream, topic or queue can declare `message.schema`, `partitioning`, `lifecycle` and `delivery`. Preserve provider-specific ordering and routing clauses in `$ext` when the shared fields cannot express them. An edge declares `from` and `to` as individual node-type pointers or nonempty arrays of them, plus explicit `direction`. Expand each side independently. Graph membership lists remain arrays. A graph lists `nodes` and `edges` as pointers. Retain native settings for persistence, consistency, delivery guarantees and capacity when those are part of the declared object.

## Keys and indexes

Entity-level `keys` is invalid. Declare primary keys and uniqueness once using the [constraint rules](#constraints). Tools can derive lookup candidates from constraints and unique indexes after checking their scope, null handling and effective enforcement. Sorting, sharding, sparse primary indexes and deduplication policies do not imply uniqueness. Declare callable lookups explicitly in `operations`.

### Document validation

A schema-only `document` or `message` pointer supplies no enforcement, validation scope, delivery policy or wire encoding. Declare such options independently in the expanded form. For document contracts, `validation.mode` is one of `native`, `external`, `informational` or `none`. Use `validation.via` to identify supporting constraints or validators by global pointer. A link identifies the rule and proves only what that rule checks. For example, a JSON object check alone cannot guarantee that all required properties exist. A logical contract cannot override the database's actual behavior.

#### Validation scope

Optional `validation.scope` is `operation` or `database`. The operation scope requires enforcement by the named application writes to that owner. The database scope requires enforcement across all writers, including direct access. An external check with unspecified scope carries no automatic generation guarantee. A generator must block a database-wide guarantee that its target cannot implement. Verify the effective behavior of every referenced rule before claiming that it satisfies the requested scope.

An external validator uses `mode: external` and a nonempty `via` list of distinct global pointers to `extensions.validators.<key>`. A validator attached to an owner must target the validated declaration or its containing entity. An independent shared validator can omit target. Validate all applicable rules against the decoded final value before sending it. A patch needs the complete resulting value and concurrency protection or must be rejected. Check implementation version and deployment on each authorized writer separately. Never silently omit a validator when generating SQL.

```yaml
collections:
  Orders:
    additionalProperties: true
    document:
      validation:
        mode: external
        scope: operation
        via: ["#/extensions/validators/Totals"]
extensions:
  validators:
    Totals:
      target: "#/collections/Orders"
      $definition:
        language: json
        expression:
          type: object
          required: [total]
          properties:
            total: {type: integer, minimum: 0}
```

Shared `nullable` and `required` flags describe accepted values and presence. Express an omitted write, an explicit clear, a cell deletion or a duplicate point through the provider command on the declared operation. Preserve the observed read contract independently. Readback alone cannot identify a previous operation when the database merges states.


### Constraints

Use physical constraint names as map keys for named primary keys, unique constraints and checks. Declare **each foreign key once on its first source property**, including named and composite foreign keys. A table-level foreign key declaration is invalid.

| Constraint | Unnamed | Named |
|---|---|---|
| Single-property primary key | Property `primaryKey: true` | Owner `constraints.primaryKey.<name>` |
| Composite primary key | Owner `constraints.primaryKey` list | Owner `constraints.primaryKey.<name>` |
| Single-property unique | Property `unique` with a flag, details object or array of rules | Owner `constraints.unique.<name>` |
| Composite unique | Owner `constraints.unique.<derivedKey>` | Owner `constraints.unique.<name>` |
| Check | Property `checks` for one known property, otherwise owner `checks` | Owner `constraints.checks.<name>` |
| Foreign key | Property `foreignKeys.<targetKey>` | Property `foreignKeys.<name>` |

Declare each rule once. An entity may have only one primary key. Included columns do not count toward the number of key properties. A SQL importer preserves explicit names and leaves unnamed constraints unnamed. A catalog reader preserves known physical names, including database-generated names.

If the provider permits identical physical names in one map, allocate distinct declaration keys, for example `limit` and `limit~2`. Reserve explicit names first. Put the original physical `name` in the details object whenever the declaration key must differ. Never emit a collision suffix as part of the physical name unless it belongs to that name. Reject duplicate map keys.

#### Single-property keys

Set `primaryKey: true` or `unique: true` directly on a property to declare an unnamed constraint. An omitted or false flag declares no such constraint. For additional metadata on an unnamed key, replace the flag with a details object without `name`. The containing property supplies the field, so omit `fields`. Do not repeat the rule under the table's `constraints`.

When the provider permits multiple unnamed unique constraints on the same property, declare them as an array of at least two entries. Each entry is `true` for one ordinary constraint or an unnamed key details object. Reject `false`, null, nested arrays, `name` and `fields` inside the list. Use the single form for one rule. This array form applies only to property `unique`. Named constraints stay under `constraints.unique`, including known catalog names.

```yaml
# CREATE TABLE rules (id int, UNIQUE (id), UNIQUE (id) DEFERRABLE);
tables:
  rules:
    properties:
      id:
        type: int
        nullable: true
        unique:
          - true
          - deferrable: true
```

Preserve each occurrence and its options in source order. Generate one constraint per entry without inventing names. Never merge entries by property or by equal settings. The second rule above is addressable at `#/tables/rules/properties/id/unique/1`. A change between one rule and multiple rules must preserve the identity of any retained rule with a stable ID.

```yaml
properties:
  id:
    type: bigint
    primaryKey: true
  email:
    type: text
    unique: true
  reference:
    type: text
constraints:
  unique:
    customers_reference_key: [reference]
```

#### Named and composite keys

Declare named and composite primary and unique keys under the entity’s `constraints`. Use the exact local declaration keys in `properties`, including case and punctuation. Preserve key order and reject missing members. Reject repeated members except in unique constraints where the provider permits them. Count occurrences, so SQLite `UNIQUE(a,a)` uses `unique: {a_a: [a, a]}` even though both positions use the same property. A physical column name override affects the SQL identifier only.

- A named `primaryKey` is a map with exactly one entry. Use its physical name as the key. Its value is an ordered list of local property keys or an object with `fields` and additional metadata. An unnamed composite primary key uses the list directly. For an unnamed composite with metadata, use a details object whose `fields` value is a list of property keys. If the physical constraint name is literally `fields`, use the nested object form `primaryKey: {fields: {fields: [id]}}` to distinguish it from an unnamed key.
- `unique` is a nonempty map. Each entry describes one independent constraint. A single-property entry must be named. Its value is an ordered list or a details object with `fields`. Do not use an array of constraints.
- Use the physical name as the map key when known. For an unnamed composite unique constraint, join the ordered property keys with underscores. Reserve known names first and append `~2`, `~3` and so on for collisions. A derived key identifies the declaration only. For composite unique keys, SQL generation omits the constraint name when the key equals the derived spelling or a numbered variant. If the physical name matches such a spelling, preserve it with an explicit `name` in the details object.

For colliding unnamed unique constraints, retain an unambiguous prior assignment from a reviewed revision when its key is still available and valid for that tuple. Allocate the remaining keys deterministically. Compare ordered field lists element by element by Unicode code point, with a shorter equal prefix first. Break ties by the normalized options in canonical JSON order (sorted object keys, preserved array order, no insignificant whitespace). Give each occurrence the first free spelling, beginning with the unsuffixed key. Preserve identical occurrences. Never sort fields within a constraint. For example, on first import `[a, b_c]` gets `a_b_c` and `[a_b, c]` gets `a_b_c~2` regardless of input order. If a physical name reserves `a_b_c`, the derived keys start at `a_b_c~2`.

```yaml
constraints:
  primaryKey:
    customers_pk: [tenant_id, id]
  unique:
    tenant_id_email: [tenant_id, email]
    customers_reference_key:
      fields: [tenant_id, reference]
      include: [created_at]
```

The primary key is named `customers_pk`. The email constraint is unnamed. The reference constraint has the physical name `customers_reference_key`. Its included column does not participate in uniqueness.

Key details may include `name`, `id`, `include`, `nullsNotDistinct`, `backingIndex`, `deferrable`, `initially` and `$ext` where supported. The `include` list also uses local property keys. Only a deferrable constraint may specify `initially: immediate` or `deferred`. A backing index created by a constraint belongs to that constraint. Refer to a separately declared index with a global pointer. Primary key fields must be non-null unless the provider permits nullable primary keys, such as a non-INTEGER key on a SQLite rowid table without STRICT.

#### Checks

Each member of a nonempty unnamed `checks` array is a nonempty string or an object with a required `$check`. The string is always an expression in the inherited language. Use the object for a language override, non-string payload, explicit dependencies or other options. A bare string cannot replace the array or a named check. Preserve the expression in the provider language. A SQL importer must leave unnamed checks unnamed. A catalog reader preserves a physical name reported by the database.

For named checks, `constraints.checks` is a nonempty map keyed by constraint name. Each value is an object with a required `$check`. Omit a redundant `name`. Unnamed checks use `checks` directly on a property or entity. An unnamed check on one known property belongs on that property and omits `fields`. Place unnamed checks spanning properties, constant checks and checks whose dependencies cannot be established on the entity.

On an entity, optional `fields` lists the local properties used by the expression. Omitting it makes no claim about dependencies. Both named and unnamed objects can preserve stable identity and vendor-specific clauses through `id` and `$ext` respectively.

```yaml
constraints:
  checks:
    delivery_window:
      $check: delivery_date >= order_date
      fields: [delivery_date, order_date]
      $ext: NOT VALID
```

Address declarations at their public paths, for example `#/tables/orders/constraints/primaryKey/orders_pk`, `#/tables/orders/constraints/unique/orders_customer_reference_key`, or `#/tables/orders/constraints/checks/payload_object`. Use a stable `id` on an object when identity must survive renaming or reordering. A `validation.via` link to a constraint uses its global pointer. Structured property terms and `propertyOrder` use local keys. Native terms follow the [native list rules](#native-term-lists).

Other named constraints use their physical names as keys in the owner’s `constraints` map with an explicit `kind`. A named default uses `kind: default`, a single local `field` and one default alternative. Omit the corresponding property default. An `exclusion` declares a method, optional `$where` and exactly one of `terms` or `$terms`. Each structured term identifies a property and its operator. Each native term includes its operator and any modifiers. A separately managed `notNull` constraint addresses one property and must agree with its nullability. Use `native` for provider-specific rules without a common equivalent.

#### Foreign keys

Declare a nonempty `foreignKeys` map on the first source property in foreign key order. Declare each constraint once, including its options. Other participating properties are discoverable from that declaration. Never group separate declarations by name.

- Use the physical name as the map key for a named foreign key. For an unnamed one use the decoded target declaration key. Reserve physical names across the source entity first. Allocate suffixes such as `customers~2` for collisions in deterministic order by target, ordered mappings and options. Derived keys never become SQL names. Include `name` when a physical name matches a derived spelling or differs from the map key.
- **Single source** — A string is shorthand for an object with only `references`. Use a bare property key for an explicit self-reference and a global property pointer for another entity. The containing property supplies the source.
- **Explicit composite** — Set `references` to an ordered array of at least two mappings. Each element must contain exactly one local source property key and one target property string. Use the same target syntax as for a single source. The first source must equal the containing property. Each target must belong to the same entity in the same document. Resolve relative external pointers using the global reference rules.
- **Implicit primary key** — Only when the dialect permits omitted target columns, a pointer to the target entity itself means its primary key. For multiple source occurrences supply `fields` in foreign key order, starting with the containing property. For one source omit `fields`. Resolve the target after document composition, including external references. Pair source occurrences with the primary key in its declared order, independently of physical column order. Preserve the implicit entity pointer when serializing. Track this dependency when comparing revisions. A missing parent permits a pending pointer in a draft. Report it and block complete validation and exact generation until resolved. Never guess target columns or infer omitted syntax from a catalog that supplies only resolved pairs.
- Require equal source and target arity and a provider-eligible target key. Preserve every occurrence, including repeated sources or targets where the dialect permits them. Never deduplicate or reorder by map order, table layout or parent key order for explicit mappings. Compare shorthand and expanded single references equally. Compare composite occurrences by ordinal, including after a move to a new first source.
- Reject tuple arrays, multi-entry elements, distributed fragments of a single constraint, `pairs`, `fieldOrder`, `position`, `references.table`, and `fields` alongside explicit targets. Member mappings are data, even when a property is named `include` or begins with `$`. An occurrence is directly addressable, for example `#/tables/orders/properties/tenant_id/foreignKeys/customer_fk/references/1/customer_id`.
- Expanded declarations support `match` (`simple`, `full` or `partial`), `onDelete` and `onUpdate` (`NO ACTION`, `RESTRICT`, `CASCADE`, `SET NULL` or `SET DEFAULT`), deferral, stable identity and a local `$ext`. Where supported, `deleteFields` limits a `SET NULL` or `SET DEFAULT` delete action to a nonempty list of distinct participating source keys.

```yaml
properties:
  author_id:
    type: bigint
    foreignKeys:
      Authors: "#/tables/Authors/properties/id"
  tenant_id:
    type: bigint
    foreignKeys:
      customer_fk:
        references:
          - tenant_id: "#/tables/customers/properties/tenant_id"
          - customer_id: "#/tables/customers/properties/id"
        onDelete: SET NULL
        deleteFields: [customer_id]
  customer_id: {type: bigint, nullable: true}
```

Deleting the referenced customer clears only `customer_id`. If the source instead says `FOREIGN KEY (tenant_id, customer_id) REFERENCES customers`, use this declaration under `tenant_id`.

```yaml
foreignKeys:
  customers:
    fields: [tenant_id, customer_id]
    references: "#/tables/customers"
```

#### Physical constraint behavior

Physical constraints do not accept `validation`, `state` or `enforcement` fields. This applies equally to property declarations and named or unnamed constraints on the owner. Derive defaults from the provider, version, table kind and constraint kind. Omit default clauses from DBAPI. A generator must still emit any mandatory syntax, such as `NOT ENFORCED` for BigQuery primary and foreign keys.

Preserve non-default validation of existing data, enforcement on future writes, trust and optimizer reliance in the constraint's own `$ext`. These settings can vary independently. Expand a flag or list to its object form when needed. Attach a foreign key fragment beside `references` on the single declaration. Combine related clauses in one vendor fragment. Store only the clauses, never a complete statement.

For example, an Oracle primary key can enforce new writes without validating existing rows.

```yaml
constraints:
  primaryKey:
    orders_pk:
      fields: [id]
      $ext: ENABLE NOVALIDATE
```

A generator must place each fragment in a legal statement for its dialect. For the PostgreSQL 17 `delivery_window` example above, create the table first and add the check with `ALTER TABLE … ADD CONSTRAINT … NOT VALID`. PostgreSQL 17 permits this option for checks and foreign keys. Reject it on a primary key. MySQL 8.4 `NOT ENFORCED` on a check disables enforcement on new writes as well.

Omission means the applicable default in an authored declaration. If discovery cannot establish the effective behavior, report the uncertainty at the constraint pointer and block exact generation. Never infer successful validation from missing catalog information. Keep transient session settings and pending operations out of the declaration.

#### Provider compatibility

- Check support against the engine version and table kind. For example, Snowflake standard and hybrid tables differ in primary key enforcement. Preserve informational constraints as declarations without assuming they enforce uniqueness. Preserve restrictions on nulls, partitions, deferral and referential actions.
- Use `layout` for physical ordering, `partitioning` for partition rules and `address.template` for key patterns. Preserve unique indexes as indexes when their scope, predicate or expression matters.
- Use a provider expression for additional clauses or a grouped extension for a distinct vendor resource. Preserve document validators, graph rules and partition-scoped uniqueness in their native scope. Never silently convert a provider-specific policy into a global SQL constraint.
- When a backend cannot reproduce a declaration, report the affected path and block exact generation. A structural match alone does not establish discovery or generation support.

### Index representation

A simple index may be written as a nonempty ordered array of local property keys. The array supplies only `keys`. Use an index object for any index option, expression, path or term with options. A bare array cannot describe an implicit-scope index.

An index object requires exactly one of `keys` and `$keys`, except when an explicit method defines implicit scope for this provider, version and owner kind. In that case omit both. Never expand implicit coverage into a snapshot of the owner's properties. Reject empty lists, null lists, conflicting forms and omission of both lists for ordinary or unknown methods. Report missing evidence and block exact generation if discovery cannot establish the method or scope.

Use `keys` for an ordered list of local property keys and structured terms. Strings and objects may appear in the same structured list. Use [`$keys`](#native-term-lists) when a term needs an expression, an operator class, a prefix length or another native modifier. A native index term contains the whole expression with its modifiers. Do not split off a term-level `$ext`.

```yaml
# SQL Server
# CREATE CLUSTERED COLUMNSTORE INDEX orders_cci ON dbo.orders;
# CREATE INDEX customer_idx ON dbo.orders(customer_id);
indexes:
  orders_cci:
    method: clustered columnstore
  customer_idx:
    keys: [customer_id]
```

The clustered columnstore covers the table as its columns change. A SQL Server nonclustered columnstore and an ordinary B-tree require explicit keys. Additional method-specific clauses such as columnstore ordering belong in the index's `$ext`.

For structured `keys` only, apply these rules.

- For a simple property, use its exact [local property key](#local-property-links) as a string. Resolve it against the index owner. Never parse the string as SQL, a path or a JSON Pointer.
- For a property with term options, use an object with `field` and at least one option. A bare `{field: customer_id}` is invalid.
- For a nested path, use an object with `path`, even without options. Use a local property key for `path.field`. Each object must select exactly one of `field` or `path`.

Term options include `direction` (`asc`, `desc`), `nulls` (`first`, `last`) and `collation`. Omitted ordering options use the index method's defaults. Options on the index itself do not require objects for its keys.

```yaml
indexes:
  customer_date:
    keys: [customer_id, created_at]
  recent_orders:
    keys:
      - customer_id
      - field: created_at
        direction: desc
  customer_email:
    $keys: [customer_id, "lower(email)", "created_at DESC NULLS LAST"]
```

An index may declare `method`, `purpose`, `unique`, `nullsNotDistinct`, `include` (ordered non-key property names), `$where`, `state`, `storage` and `$ext`. Only a unique index can have `nullsNotDistinct: true`. Preserve persisted physical details including index granularity, filter, included-column ordering and access method. A transient build preference such as concurrent execution is outside the entity definition.

## Lifecycle and layout

- `partitioning` specifies a `method` such as `range`, `list`, `hash` or `expression` with exactly one of `terms` and `$terms`. Use a one-element native list for a single expression. Keep queryable partitions in `tables`.
- Each child has `partitionOf.table` and exactly one of `bounds`, `$bounds` or `defaultPartition: true` on `partitionOf`. Structured bounds can be `{from: [...], to: [...]}` with inclusive lower and exclusive upper bounds, `{values: [...]}` or `{modulus: n, remainder: r}`. A native bound supplies the complete provider bound at that position. A child may partition again. Reject ancestry cycles. Inherited fields are derived unless explicitly overridden in a supported way.
- `layout` can include ordered sorting, sparse primary key, clustering and sharding lists, distribution and replica configuration. Choose `orderBy` or `$orderBy`, `primaryKey` or `$primaryKey`, `clusterBy` or `$clusterBy`, and `shardBy` or `$shardBy` independently. Only `layout` accepts `$primaryKey`. Logical primary keys and foreign keys always retain their structured declarations.
- Structured partition and layout lists accept local property keys or field objects with options. For expressions and native modifiers use [native term lists](#native-term-lists). A physical sorting key can differ from a sparse primary key and neither implies uniqueness.
- `storage` groups `tablespace`, `persistence`, `compression`, `format` and `$ext`. `persistence` may be `permanent`, `unlogged` or `temporary`. Preserve the exact engine clause in `storage.$ext` and separate entity settings in the entity's `$ext`.
- `lifecycle` is a map of named rules on a resource or property. Each rule has `action` (`delete`, `move`, `recompress`, `aggregate` or `expire`) and exactly one timing source. Use `duration` with `value` and `unit` for a typed interval, `$duration` for a native interval or `$at` for an expression computing when the action becomes due. Never infer an interval from an absolute time. Optional `$where`, `destination` and `$ext` describe the action. For aggregate rules choose `groupBy` (local property keys) or `$groupBy` and `assignments` (local targets mapped to literal values) or `$assignments` (complete native assignment terms) where applicable. Use local rule keys in `lifecycleOrder` where evaluation order matters. Preserve calendar units without conversion to seconds.
- Declare independently named native projections under [grouped extensions](#attached-and-independently-managed-resources). Independently queryable results belong under views or materialized views.

## Programmable objects

| Entity | Contract |
|---|---|
| View | Require `$query`. Preserve `properties`, `propertyOrder`, `dependsOn`, `security` (`invoker` or `definer`), `checkOption`, `$ext` and any owned triggers or indexes. Do not strengthen inferred result nullability without evidence. |
| Materialized view | Add [refresh and storage](#materialized-view-declarations) to the view contract. |
| Function or procedure | Declare named `parameters`, `parameterOrder`, `$body` or external implementation, `security`, `volatility`, `nullInput` and applicable native options in `$ext`. Each argument has a type descriptor, `mode` (`in`, `out`, `inout`, `variadic`) and optional default. For an inline routine, the effective language of `$body` determines its implementation language. Preserve unnamed argument positions with declaration keys. A function declares `returns` with a scalar descriptor or named output properties and `cardinality`. Distinguish overloads by physical namespace, name and ordered input signature. |
| Aggregate | Preserve ordered `inputs` descriptors, `stateType`, `initial`, `accumulate`, optional `combine`, `finalize` and return descriptor. Function-valued fields are pointers. |
| Trigger | Under its owning table or view specify `timing`, `events`, `level`, optional `fields`, `$when`, `arguments`, `state` and `function` pointer or `$body`. Preserve ordering and transition-row aliases in `$ext`. |
| Policy | On its owner specify `command`, role pointers or principal descriptors, `mode`, `$using` and `$check` predicates. Record table-level enforcement independently with `rowSecurity.mode` (`disabled`, `enabled`, `forced`). |
| Rewrite rule | Use [extensions.rules](#attached-and-independently-managed-resources) with an explicit target. |
| Role | Use `memberships` as a list of role pointers or objects with a `role` pointer and applicable delegation options. Preserve `attributes` and expiration. Represent native default-on features by explicit mode values. Omit credentials. Independently managed settings belong under `extensions.roleSettings`. |
| Grant or default privilege | Declare `grantee`, `privileges`, optional `grantor`, `grantOption` and optional column pointers. Keep `privileges` as a list even for a single privilege. A grant needs a `target` pointer. A default privilege uses `objectKind`, creator and scope for future objects. Preserve revocations relative to engine defaults as `effect: revoke`. |
| Module, job or replication object | Preserve installed module version and namespace, job `schedule` or `$schedule` and executable `$body`, publication members and their `$where` filters, or subscription source and publication references. Record durable enablement as `state`. Use native definitions for remaining clauses. |

### Routine signatures

A type-only routine parameter denotes one input. An output, input-output, variadic, defaulted or otherwise qualified parameter requires an object. Preserve parameter keys, including keys assigned to unnamed positions. For a known complete signature with zero or one parameter, an omitted `parameterOrder` is derived from the declared empty or singleton parameter map. With multiple parameters a complete signature requires the full ordered key list. Never infer absence of arguments from missing metadata.

A type-only return denotes one scalar. Use an object for nullable or set-valued results, named outputs or additional metadata. Procedures do not acquire a function return from their output parameters. Aggregate inputs retain their positions and repetitions. Keep state functions as global pointers. No routine shorthand creates a callable application operation.

### Materialized view declarations

Declare `$query` on the view. Prefer `refresh` and `storage` directly on the materialized view. The expanded form groups both under `materialization`. Do not mix the wrapper with either direct field. The expanded paths are `materialization.refresh`, `materialization.schedule` or `materialization.$schedule`, and `materialization.storage`. Other view fields, including `$ext`, keep their own paths.

- A direct `refresh` string sets `materialization.refresh` to `manual`, `onInsert`, `scheduled` or `onCommit`. For details use a direct object with `mode`, optionally `schedule` or `$schedule`, and optional `$ext`. Expand `mode` to `materialization.refresh` and place the other fields unchanged under `materialization`. Only scheduled refresh accepts a schedule. For both jobs and refresh, use `schedule` for a declared fixed interval with `value` and `unit`, or `$schedule` for a native scheduling expression. Preserve timezone and activation semantics. Do not infer a schedule from population state.
- A `storage` string is a global pointer to a separately declared target table. Expand it to `{mode: external, target: P}`. An external object requires its target and cannot redeclare the target's physical layout or indexes. Resolve the target as a dependency.
- A `storage` object with `mode: owned` has no target. It can declare its own layout, indexes, storage options and engine fragment. Its property references use the view's output properties. The storage object has the same meaning in either location. A storage pointer shorthand is valid only on a materialized view.
- Preserve omitted fields as absent. Preserve persistent population policy where supported. Neither refresh mode nor the existence of the view establishes whether historical rows were populated.

## Native definitions

An entity, named member or supported subdeclaration such as owned storage may carry one `$ext` field. It holds a vendor-specific fragment in its original DSL. Use common declarations for shared semantics. Use a dedicated [expression field](#expressions) wherever one exists. Reserve `$ext` for additional clauses. Root `extensions` continues to hold named vendor resources.

Use the common [short or expanded expression form](#expressions) for `$ext`. Its grammar is independent of any other expression on the owner.

These PostgreSQL index declarations are equivalent when the inherited language is SQL.

```yaml
method: gin
$keys: ["payload jsonb_path_ops"]
```

```yaml
method: gin
$keys:
  language: sql
  expression: ["payload jsonb_path_ops"]
```

A MongoDB index can carry structured options directly when the inherited language is MQL.

```yaml
keys:
  - field: expires_at
    direction: asc
$ext:
  expireAfterSeconds: 0
```

A ClickHouse column can combine clauses at one grammar position in a multiline fragment.

```yaml
properties:
  created_at:
    type: DateTime
    $ext: |-
      CODEC(Delta, ZSTD)
      TTL created_at + INTERVAL 30 DAY
```

The provider profile defines the grammar for the database type, version, owner position and language. Multiple clauses for one position use one valid vendor expression. Never concatenate clauses across grammar positions. Inline `$ext` MUST contain only vendor-specific clauses that have no equivalent structured field. Never copy a standalone DDL statement, its owner definition, or a structured fact into this payload. If a necessary clause cannot be represented, report the missing clause in diagnostics and block exact generation. Only a separate vendor resource under root `extensions` can carry its own complete definition.

For example, PostgreSQL `buyer_idx` keeps the predicate in `$where` and the operator class in the same native term as the expression. The generator constructs the index statement from these fields.

```yaml
indexes:
  buyer_idx:
    method: btree
    $keys:
      - "(payload #>> '{buyer,id}'::text[]) text_ops"
    $where: "(status = 'paid'::sales.status)"
```

For a ClickHouse materialized view, declare the SELECT in `$query`, the ordering in `materialization.storage.layout.orderBy`, the engine in `materialization.storage.$ext` and vendor settings in the view's `$ext`.

- A text language such as SQL uses a string for each individual expression or term. A document language such as JSON accepts its actual native value, including maps, ordered lists, false, null and empty strings where legal. Check for the presence of `$ext` independently of payload truthiness.
- Preserve exact source text when decoding would lose precision, duplicates or order. For binary payloads use a registered language ending in `+base64` with a canonical base64 string as the `expression` payload. The prefix identifies the underlying grammar, for example `bson+base64`.
- DBAPI flags, `include` and `$ref` directives, schema processing and reference rewriting stop at the payload. Address the whole fragment at `#/tables/events/properties/created_at/$ext` in either form. JSON Pointers into the fragment follow the serialized structure. Individual SQL clauses inside a string require a dialect parser. Unknown payloads survive review without being executed.
- Declare dependencies, IDs and comments on the owner. Source provenance belongs to inspection evidence. Keep expression payloads opaque to generic reference resolution.

### Placement of vendor syntax

Keep structured fields for facts used to resolve names, compare integrity, determine order or reconstruct dependencies. A low number of supporting providers does not change those requirements. Preserve `nullsNotDistinct`, foreign key `deleteFields` and `match`, policy predicates, partition bounds, temporal links, sparse primary keys and lifecycle order independently of native fragments.

| Owner | Clauses in its local `$ext` | Structured facts to retain |
|---|---|---|
| Index | Vendor visibility and physical index clauses | Method, uniqueness, null equality, included columns, predicate and operational state |
| Collation | Provider selection, determinism and tailoring clauses | Locale, version, physical identity and dependent references |
| Function, procedure or aggregate | Parallel execution, planner costs, implementation settings and transition options specific to the provider | Ordered signature, return contract, security, volatility, null handling and referenced functions |
| Storage | Engine and medium-specific creation clauses | Tablespace reference, persistence, compression, format and layout where applicable |
| Materialized view refresh | Additional refresh clauses outside the schedule | Refresh mode and `schedule` or `$schedule` |
| Graph or node type | Provider-specific creation options and label predicates | Membership, property declarations and endpoint links |

Do not declare separate generic `prefixLength` or `visibility` fields, collation `provider` or `determinism` fields, or routine `parallel` or `settings` fields. The language of a routine's DDL fragment is independent of the language of its `$body`. Preserve engine-defined punctuation and attachment points. Preserve a key suffix inside the corresponding `$keys` term and visibility in the index’s `$ext`.

A provider adapter must account for the semantics of moved clauses during discovery, comparison and generation. Preserve prefix length and units, comparison behavior, visibility and any consequences for uniqueness. An opaque difference is review-significant. If an adapter cannot distinguish a behavior change or render all clauses in the correct grammar positions, report the affected path and block exact generation. Never overwrite an existing fragment or concatenate unrelated snippets.

## Grouped extensions

Use `extensions.<pluralKind>.<key>` only at the document root for both independent and attached resources. Both levels are nonempty maps when present. Resolve a simple plural kind from `database.type` and `database.version`. For third-party modules use a qualified collection key such as `timescaledb.hypertables`. The dot is literal. Resolve the module version from its declaration or the pinned provider context. An unresolved handler blocks generation.

```yaml
extensions:
  securityLabels:
    OrdersPrivate:
      target: "#/tables/orders"
      $definition: SECURITY LABEL ON TABLE sales.orders IS 'private'
  synonyms:
    ORDER_LOOKUP:
      dependsOn: ["#/tables/orders"]
      $definition: CREATE SYNONYM SALES.ORDER_LOOKUP FOR SALES.ORDERS
```

A standalone index over multiple key patterns belongs under `extensions.searchIndexes` and lists each pattern in `dependsOn`. It has no single owner. A target must resolve to an individual declaration of an allowed kind. Collection maps, scalar values, DSL payloads and self-references are invalid targets. PostgreSQL security labels cannot target collations.

An attached entity requires a `target` global pointer to its owning declaration. A standalone entity omits it. Resolve the target before generation and include it as an implicit dependency. Use `dependsOn` for other dependencies. A security label on a column can target `#/tables/orders/properties/amount`. If two targets share a label name, use distinct keys within the group. Preserve vendor payloads verbatim.

Each grouped resource requires `$definition` in short or expanded form. The payload describes one complete resource. Optional common metadata is `id`, `name`, `namespace`, `catalog`, `description`, `comment`, `owner`, `dependsOn`, `actions` and `target`. The group supplies kind. Do not repeat `kind`, `handler`, `version`, `$ext` or `definition`. Allow the same key in distinct kinds. Extension keys identify declarations and never override the physical name in the DSL. Verify name and dependencies before generation.

References use the full grouped path, such as `#/extensions/synonyms/ORDER_LOOKUP`, `#/extensions/rules/Guard` or `./metrics.yaml#/extensions/timescaledb.hypertables/Events`. Escape each pointer token normally. Moving a declaration changes the pointer even with a stable ID. A grouped member may be supplied by a sole `include` or `$ref` directive before composition.

### Attached and independently managed resources

| Group under `extensions` | Ownership and required meaning |
|---|---|
| `projections` | Target the source table. Preserve the named projection's query, ordering and physical clauses in its native definition. Track source columns and separate materialization work. |
| `rules` | Target the affected table or view. Preserve the rewrite event, condition, execution mode and ordered statements in one native definition. A rewrite rule is distinct from a trigger. |
| `roleSettings` | Target the role for an independently managed setting. Preserve database scope and the distinction between an explicit value and resetting to the inherited setting. |
| `foreignServers`, `userMappings` | A native mapping targets the server and records the mapped role dependency where declared. A foreign table's `server` may reference a core server or an equivalent grouped server. Keep secret values outside the document. |
| `installedModules`, `jobs` | Preserve installed module identity, schema and version, or native schedule, body and durable job state. |
| `publications`, `subscriptions` | Preserve member selection, filters, source identity, publication dependencies and durable enablement. Keep credentials external. |
| `streams`, `topics`, `queues` | Use for provider-specific infrastructure whose native definition is independently managed. Preserve routing, ordering and delivery behavior. |

Named provider projections, rewrite rules and independently managed role settings belong only in the first three groups. Nested `projections`, rewrite `rules` and role `settings` are invalid. This restriction does not apply to fields inside opaque provider data. Common triggers, policies and indexes remain on their owners.

For the other groups, keep the [core collection](#entity-catalog) for a shared typed contract. Use a grouped resource for a vendor-specific implementation only when the provider profile defines its grammar and can preserve the required typed links, dependency order, review semantics and secret boundaries. A link expecting a specific core kind can target a grouped equivalent only when that profile establishes the same target contract. Keep the core form when generic clients need individual members, such as a filter, a version, a message schema or a publication member that the grouped form cannot expose. Never declare the same physical object twice.

When moving a resource, retain its stable ID when present and rewrite all incoming references to the full grouped path. Verify the target and dependencies, including external documents. An ID is not a pointer alias. Unresolved incoming references or missing provider handlers prevent an automatic move or exact generation.

## Temporal tables

A table with `temporal.mode: systemVersioned` keeps database-managed row history. Optional `period` gives the distinct local start and end property keys in order. Optional `history` points to a separate table. Both imply dependencies. Preserve vendor period syntax, generated columns and retention in the relevant inline expressions. History rows require independent evidence.

```yaml
tables:
  orders:
    temporal:
      mode: systemVersioned
      period: [start, end]
      history: "#/tables/orders_history"
    properties:
      start: {type: datetime2}
      end: {type: datetime2}
  orders_history: {}
```

## Discovery from approved declarations

Use one DBAPI document. Composition, discovery, generation and verification are activities performed on this document. They introduce no additional document kinds, mandatory fields or coverage blocks.

1. **Collect the source facts.** For a snapshot, use the authorized catalog for current physical definitions. For replay, use DDL or migrations at the requested revision. Use the original DDL for author intent. Never combine a historical child with an unrelated current parent. Keep the source, revision, affected global pointer and reason for uncertainty in converter diagnostics.
2. **Compose approved input.** Compose `include` and `$ref` directives, expand compact declarations and resolve global references under the [reference rules](#reference-format). Merge a reviewed DBAPI revision only within matching provider, database and namespace boundaries. Match verified IDs and unchanged keys. A confirmed rename preserves its stable ID. A confirmed drop followed by creation breaks continuity even when the shape is identical. Apply the [comparison rules](#comparison-and-preservation) to inferred renames. Never assign a fresh ID as evidence of historical continuity.
3. **Reconcile.** Preserve observed physical facts. Report conflicting names, types, ownership, permissions, metadata or versions before reusing a dependent declaration. Recheck each inherited command, binding, schema and dependency. Do not silently rewrite SQL or restore stale physical objects from an older revision. Incomplete discovery never authorizes removal.
4. **Generate within the requested scope.** Keep application commands separate from physical DDL. Generating schema migrations must never execute example writes, introduce business logic from a caller, modify access to satisfy an assumed guarantee or embed test assertions in the database. A blocked dependency prevents exact generation of its dependents. Independent declarations can still be inspected.
5. **Verify independently.** Compare an isolated reconstruction against a separately collected inventory. Exercise approved commands only in an authorized test environment with independent fixtures. A restored input is evidence of preservation. It does not prove that the database independently exposes it or that a deployment enforces it.

### Physical discovery

- Apply the [physical naming rules](#physical-names-and-declaration-keys) to every discovered collection and member. Reuse an authored alias only after verifying the physical identity. Never invent aliases based on casing or inferred application terminology.

- Prefer structured fields when all facts can be recovered exactly. Otherwise preserve the complete native value in its dedicated field. For lists, retain every term in provider order, including simple terms. If the reader cannot establish term boundaries, report the unresolved field and block exact generation. Never guess a local key from a physical spelling or infer an expression by scanning a literal.

- Preserve explicit constraint names in DDL imports. Keep anonymous source constraints anonymous and allocate [derived keys](#named-and-composite-keys) deterministically. Snapshot imports preserve observed physical names even when they resemble generated names. Compare owner, ordered members and effective options before matching an anonymous source rule to its deployed counterpart. If more than one candidate remains, require reconciliation before a destructive change. Never infer authorship from spelling alone.
- Resolve implicit foreign key targets after composition against the same revision's primary key. Preserve its declared order. Missing targets, ambiguous ownership or unequal arity must block verified generation.
- Preserve stored function and aggregate bodies when available. Preserve existing external registrations in their vendor language through the applicable extension. A registration alone cannot reproduce a missing callback. Verify the intended module, version, digest, signature, runtime and registration scope independently. Never fabricate a replacement body or run catalog code during discovery.
- For dynamic collections and tables, use confirmed declarations and native validation for required members. Emit `additionalProperties: true` when additional properties are allowed. If discovery cannot establish whether the contract is closed, report the uncertainty in diagnostics and block exact reconstruction. A sample or an incomplete inventory cannot establish closure, required properties or deletions.
- For key patterns, use an approved template or verified key builder. Establish parameter encoding, escaping, delimiters and storage type before attaching properties. An instance or sample cannot establish a universal pattern. Declare expiry only from a confirmed policy for that pattern. Preserve fixed and sliding expiry distinctions in applicable native commands. A single expiry command or remaining TTL does not establish a recurring policy.

### API discovery

- Emit the selected `dbapi` version. Keep server version, API release and format version independent. Omit unknown optional metadata. Preserve `info` only from an identified release. Missing optional release metadata is valid for a SQL import.
- Preserve native types independently of approved `components.schemas`, property `serialization` and document schema pointers. Do not invent schemas, codecs or precision policies from storage types or sample values. Verify high-precision numbers, timestamps and any required trailing zeros through the actual producer and consumer.
- Preserve physical grants separately from explicit action allowlists. Neither a grant, a table, a trace nor a query log enables an application operation. Compose approved definitions or explicitly supplied commands by their reviewed identity. Validate the [binding keys and types](#command-parameters) against the effective command. A permission mismatch affects execution and must be reported separately.
- A query can establish a result bound. For example, `LIMIT 1` permits zero rows. It cannot determine whether absence is a caller error, select a decoder or establish a public schema. Preserve supplied cardinality and result contracts only after checking consistency. Test zero, one and unexpected multiple results where applicable.
- Infer verified reads and writes from parsed commands and structured references. Union them with reviewed explicit dependencies by resolved target. Check conditional paths and distinguish source reads from destination writes. Unknown dynamic targets remain unresolved. Never infer an empty dependency set from an opaque command.
- Preserve native checks independently of any document contract. A `validation.via` link supports only the conditions it actually establishes. Check null treatment, existing data and future writes separately. For example, `jsonb_typeof(payload) = 'object'` permits an empty object. It cannot establish that `buyer` exists. Never create an additional constraint solely from an application schema.

### Deployment verification

Verify only explicitly claimed guarantees. Preserve the existing [validation scope](#validation-scope). An operation claim requires evidence for each approved write, including replacement, patches and concurrent updates. A database claim additionally requires coverage of every permitted writer, including direct access, imports and background jobs. Test accepted and rejected inputs. A permitted bypass fails the guarantee. Do not silently narrow the scope, claim native enforcement, deploy a new validator or change permissions as a fallback.

Use the original command and binding semantics where supplied. Record unknown write history in diagnostics. Neither a nullable field nor the final stored state establishes the preceding operation.

| Provider | Required distinction | Independent check |
|---|---|---|
| Cassandra | Explicit clearing, omitted assignment and an unset binding | Seed a note. Verify a quantity-only update preserves it and an explicit clear removes it. |
| HBase | A specific version, all versions of a qualifier and a whole row | Seed retained versions and a sibling qualifier. Verify the intended versions disappear and unrelated cells survive. |
| InfluxDB | Separate writes, a combined point and conflicts at one timestamp | Preserve original requests, precision, tag set and boundaries. Test disjoint fields and conflicting duplicates. Do not claim a deterministic winner without evidence. |

If an implementation cannot establish the required behavior, report the unmet guarantee at its declaration. It may still reproduce independently verified physical schema. Do not convert an unsupported guarantee into a successful verification.

## Complete examples

These are self-contained DBAPI documents. They show how to declare a bounded set of objects. Unlisted database objects are outside the examples' scope.

### PostgreSQL with JSONB and a covering index

```yaml
dbapi: 0.1.0
info: {title: Sales, version: "2.1.0"}
database: {type: postgresql, language: sql, version: "17", name: trading, defaultNamespace: sales}
namespaces:
  sales: {}
enums:
  order_state: [new, paid]
tables:
  customers:
    properties:
      id: bigint
      email:
        type: text
        unique: true
    constraints:
      primaryKey:
        customers_pk: [id]
    propertyOrder: [id, email]
  orders:
    id: sales-orders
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
      customer_id:
        type: bigint
        foreignKeys:
          customer_fk:
            references: "#/tables/customers/properties/id"
            match: simple
            onDelete: CASCADE
            onUpdate: NO ACTION
            deferrable: true
            initially: deferred
      reference: text
      state:
        type: "#/enums/order_state"
        default: new
      created_at:
        type: timestamp with time zone
        $default: CURRENT_TIMESTAMP
      total:
        type: "numeric(12,2)"
        checks:
          - total >= 0
      discount:
        type: "numeric(12,2)"
        default: 0
        checks:
          - discount >= 0
      tax:
        type: "numeric(12,2)"
        nullable: true
        generation: {kind: computed, mode: stored, $compute: "total * 0.20"}
      payload:
        type: jsonb
        default: {}
        document:
          schema: "#/components/schemas/Payload"
          validation:
            mode: native
            via: ["#/tables/orders/constraints/checks/payload_object"]
      note: {id: order-comment, type: text, nullable: true}
    propertyOrder: [id, customer_id, reference, state, created_at, total, discount, tax, payload, note]
    constraints:
      primaryKey:
        orders_pk: [id]
      unique:
        orders_customer_reference_key: [customer_id, reference]
      checks:
        payload_object:
          $check: "jsonb_typeof(payload) = 'object'"
          fields: [payload]
    checks:
      - discount <= total
    indexes:
      recent_paid:
        method: btree
        keys:
          - customer_id
          - field: created_at
            direction: desc
            nulls: last
        include: [total]
        $where: "state = 'paid'"
      payload_search:
        method: gin
        $keys: ["payload jsonb_path_ops"]
      buyer_id:
        method: btree
        keys:
          - path:
              field: payload
              segments: [buyer, id]
              result: text
    rowSecurity: enabled
    policies:
      paid_read:
        command: select
        roles: [{principal: PUBLIC}]
        mode: permissive
        $using: "state = 'paid'"
  order_lines:
    properties:
      order_id:
        type: bigint
        foreignKeys:
          orders:
            references: "#/tables/orders/properties/id"
            onDelete: CASCADE
      line_no:
        type: integer
        checks: ["line_no > 0"]
      sku: text
    propertyOrder: [order_id, line_no, sku]
    constraints:
      primaryKey: [order_id, line_no]
      unique:
        order_id_sku: [order_id, sku]
functions:
  net_amount:
    parameters:
      gross: numeric
      rebate: numeric
    parameterOrder: [gross, rebate]
    returns: numeric
    volatility: immutable
    security: invoker
    $body: SELECT gross - rebate
views:
  receipts:
    security: invoker
    dependsOn: ["#/tables/orders", "#/functions/net_amount"]
    $query: |
      SELECT customer_id, reference, sales.net_amount(total, discount) AS net
      FROM sales.orders WHERE state = 'paid'
    properties:
      customer_id: bigint
      reference: text
      net: numeric
    propertyOrder: [customer_id, reference, net]
operations:
  findReceipt:
    reads: ["#/views/receipts"]
    command:
      language: sql
      statement: |
        SELECT reference, net::text AS amount
        FROM sales.receipts WHERE customer_id = $1 AND reference = $2
      parameters:
        $1: bigint
        $2: text
    result: {cardinality: zeroOrOne, decode: rows, schema: "#/components/schemas/Receipt"}
components:
  schemas:
    Receipt:
      type: object
      required: [reference, amount]
      properties:
        reference: {type: string}
        amount: {type: string}
      additionalProperties: false
    Payload:
      type: object
      additionalProperties: true
```

The `orders_customer_reference_key` constraint is named. The `order_id_sku` key is derived from the two property names, so SQL generation leaves that constraint unnamed. The `payload_object` check proves only that the JSONB value is an object. The index can extract a buyer ID from documents that have one. It gives no guarantee that this property exists.

The receipt view runs with the invoker’s privileges. The select policy allows paid orders for readers subject to row security. It grants no privileges by itself. A caller needs access to the schema, view, underlying table and function. The lookup uses the unique customer and reference pair and returns the numeric amount as text to preserve precision.

### ClickHouse with retention and materialized storage

```yaml
dbapi: 0.1.0
info: {title: Event totals, version: "1.3.0"}
database: {type: clickhouse, language: sql, version: "26.11", name: sales, defaultNamespace: sales}
tables:
  events:
    properties:
      customer_id: UInt64
      created: "DateTime('UTC')"
      amount: "Decimal(12, 2)"
      tags: Array(String)
      comment: {type: Nullable(String), nullable: true}
    propertyOrder: [customer_id, created, amount, tags, comment]
    partitioning:
      method: expression
      $terms: ["toYYYYMM(created)"]
    layout:
      primaryKey: [customer_id]
      orderBy: [customer_id, created]
    indexes:
      by_amount:
        purpose: skipping
        method: minmax
        keys: [amount]
        $ext: GRANULARITY 4
    lifecycle:
      Archive:
        $at: created + INTERVAL 30 DAY
        action: move
        destination: {kind: volume, name: cold}
      Expire:
        $at: created + INTERVAL 365 DAY
        action: delete
    lifecycleOrder: [Archive, Expire]
    storage:
      $ext: ENGINE = MergeTree
    $ext: SETTINGS index_granularity = 4096, storage_policy = 'hot_cold'
materializedViews:
  totals:
    $query: SELECT customer_id, sum(amount) AS total FROM sales.events GROUP BY customer_id
    dependsOn: ["#/tables/events"]
    properties:
      customer_id: UInt64
      total: "Decimal(38, 2)"
    propertyOrder: [customer_id, total]
    refresh: onInsert
    storage:
      mode: owned
      layout:
        orderBy: [customer_id]
      $ext: ENGINE = SummingMergeTree
operations:
  customerTotal:
    reads: ["#/materializedViews/totals"]
    command:
      language: sql
      statement: |
        SELECT toString(customer_id) AS customer, toString(sum(total)) AS amount
        FROM sales.totals WHERE customer_id = {customer_id:UInt64}
        GROUP BY customer_id
      parameters:
        "{customer_id:UInt64}": UInt64
    result: {cardinality: zeroOrOne, decode: rows, schema: "#/components/schemas/CustomerTotal"}
components:
  schemas:
    CustomerTotal:
      type: object
      required: [customer, amount]
      properties:
        customer: {type: string, pattern: "^[0-9]+$"}
        amount: {type: string}
      additionalProperties: false
```

This example assumes the engine already has a storage policy named `hot_cold` with a `cold` volume. The primary key is a physical layout attribute. The declaration makes no uniqueness, historical data or automatic expiration guarantee for the separate aggregate storage. The lookup sums parts at read time because background merges may still be pending. Grouping by customer returns no row for an unknown customer.

## Conformance

State both the assessment scope and the conformance level. Use the same DBAPI declarations for all three scopes.

| Scope | What is assessed |
|---|---|
| Database schema | Physical entities, names, constraints, native types, stored definitions, ownership and engine clauses. |
| Database API | Approved operations, bindings, results, templates, stable identities, serialization and public schemas. |
| Deployment verification | Runtime registration, external enforcement, access through actual writers and observed write behavior. |

Assess representation, discovery and generation independently within each scope. Distinguish database-only discovery from composition with approved inputs. Missing optional application information cannot fail a physical import. An absent required fact remains unresolved in the scope that needs it. Never score a skipped test, a diagnostic or an unverified declaration as a pass. State applicability and denominators when comparing results. These distinctions apply to diagnostics and reports only.

| Level | Acceptance conditions |
|---|---|
| Structural | Recognized format version, required header, unique keys, well-typed fields, valid alternatives and explicit value order where required. |
| Referential | All declared references resolve to the right kinds and scopes. Reject duplicate stable IDs, wrong owners, mismatched foreign-key arity and inconsistent ordering lists. Distinguish legal mutual references from cycles in composition or partition ancestry. |
| Physical | For every in-scope member, the native type, ordered layout, effective defaults, constraint behavior, document validation, ownership and engine settings relevant to recreation are represented by common fields, pinned provider defaults or vendor-specific clauses and resources. Unknown values block a physical completeness claim. |
| Verified | Compare an independent inventory of the intended scope with the reproduced catalog, including owned objects and opaque definitions. Verify declared behavioral guarantees where applicable. Round-tripping through the same incomplete reader is insufficient evidence. |

### Comparison and preservation

1. Compose the document, [expand compact declarations](#expansion-and-identity), resolve references and normalize omitted flags. Keep the distinction between absent fields, empty strings, zero, explicit null data and inherited settings.
2. Compare effective physical names after applying the [naming defaults](#physical-names-and-declaration-keys). A confirmed key-only change with unchanged physical identity requires reference updates but no physical rename. Match stable IDs first. Match remaining declaration keys inside a matched owner when IDs do not conflict. For unmatched members without IDs, infer a rename only from a single identical match in both directions after excluding the key and its implicit name. Show the inference. A generator must require either a stable ID match or review of the specific inferred source and destination before emitting a rename. Leave ambiguous matches separate.
3. Compare structured and native alternatives using the provider grammar. Only treat a switch between them as equivalent when the adapter verifies the same identifiers, term order, modifiers, dependencies and behavior. Otherwise report the change for review. Compare maps independently of their serialization order. Preserve order for terms, signature parameters, composite key members, positional outputs, enum labels and lifecycle rules. Compare literal values without interpreting them as references. Normalize both forms of every expression field for comparison. Compare `default`, `$default` and `defaultSequence` as alternatives of one default. Report a change of kind as one replacement even if the literal and expression text coincide. Compare each expression by its resolved language and payload. An explicit language equal to the inherited language is equivalent to omission. Review changes in the effective language at every affected expression, even when its payload is unchanged. Compare effective constraint behavior even when fields and names match. Report unknown behavior as unresolved. Keep opaque text exact unless a provider proves an equivalent canonical form.
4. Infer dependencies from structured fields and understood expressions. Merge explicit pointers. Report unresolved dependencies, unsupported clauses and partial mappings at the nearest global declaration pointer. An unrecognized value must never disappear silently.
5. Describe generated sequences, backing indexes and private storage under their owner. Ignore generated names only when the provider can prove ownership and the name has no independent public identity. Preserve other physical differences.
6. Treat absence as removal only when both documents cover the same complete scope. A partial export gives no authority to remove unobserved objects. Differences in permissions, comments and settings remain reviewable even if column shapes match.

## Operations

Generate application operations only for enabled actions. Explicit operations remain callable independently. `reads` and `writes` list global pointers. A write's `effect` describes its mode and completion. A result declares `cardinality`, decoding via `decode` and an optional `schema` pointer. A `zeroOrOne` lookup rejects multiple rows. A declaration of the ability to call an operation does not confer database authorization.

The string `result: none` requires successful completion and discards output only after success. It never suppresses a failure or implies an effect, completion mode or authorization. Use a result object for returned values, counts, schemas, provider-specific status handling or any other decoding policy.

### Command parameters

Declare each argument once under `command.parameters`. Its string key is both the binding identifier and the caller's request key. There is no separate inputs map. These rules apply only to operation commands. Routine signatures and key templates retain their own parameter declarations.

When importing an approved SQL command, use the driver's binding key and the known native type by default. For example, `PREPARE find_order(bigint) AS SELECT id FROM orders WHERE id = $1` yields `parameters: {$1: bigint}`. Do not invent a public schema from the SQL type. Preserve an explicitly supplied compatible schema reference or additional binding options when composing an approved revision. Report unknown types or conflicts in converter diagnostics. A placeholder alone establishes neither an application schema nor an enabled operation.

| Declaration | Meaning |
|---|---|
| `$1: integer` | Native type, equivalent to `$1: {type: integer}` |
| `$2: "#/components/schemas/Tick"` | Global schema reference, equivalent to `$2: {schema: "#/components/schemas/Tick"}` |
| `$3: {type: integer, nullable: true}` | Caller must supply the argument and may pass null |
| `limit: {type: integer, default: 100}` | Bind 100 when omitted |
| `routing: {schema: "#/components/schemas/Routing", optional: true}` | Omit the destination when the provider permits it |

A short string beginning with `#` or containing an external URI followed by `#` and a JSON Pointer denotes a schema reference. For example, use `"./shared.yaml#/components/schemas/Tick"`. Other short strings denote native types. Use the expanded form for a whole-file schema, a type pointer or an ambiguous native type. Normalize shorthand before comparing or validating declarations.

The expanded form requires exactly one of `type` and `schema`. Apply the property type rules to `type` and resolve `schema` to a validation schema. The only other fields are `nullable`, `optional` and literal `default`. Reject `required`, `slot` and `position` on command parameters.

1. An argument is required unless its declaration has a `default` key or sets `optional: true`. Test default presence by key, including for false, zero and null. A referenced schema's JSON Schema `default` annotation does not supply a binding.
2. On omission, apply the declared default first. Validate defaults against the same rules as supplied values. Without a default, allow omission only if the binding can omit every destination for that argument. Reject an optional argument without a default for a fixed SQL placeholder. A database routine default cannot fill a missing placeholder in an existing statement.
3. Explicit null never triggers a default or omission. It requires `nullable: true` and must satisfy the referenced schema and provider binding. Reject incompatible declarations.
4. Resolve all supplied and defaulted arguments before dispatch. For an omitted optional argument without a default, omit the corresponding structured option. Never substitute null, shift positional values or rewrite statement text implicitly.

## Boolean defaults

Every DBAPI boolean flag defaults to `false`. Write a flag only when it is `true`. Readers also accept explicit `false`. Reject null, strings and numbers in flag positions. The same rule applies to properties, named command parameters, constraints, indexes and other DBAPI declarations.

```yaml
properties:
  email: {type: string, required: true}
  nickname: {type: string, nullable: true}
  label: {type: string}
```

In this MongoDB example, `string` is the BSON type. In a document, email must exist and cannot be null. Nickname may be absent or null. Label may be absent but cannot be null. A fixed SQL row always has its declared columns. That physical guarantee is independent of the flag. Command parameters derive presence from `default` and `optional` as described above.

Resolve composition conflicts first. Then treat absent and explicit false flags identically for comparison and serialization. A change from true to omitted disables a flag. Keep unknown catalog facts in import diagnostics until resolved. Never remove literal data, native payloads, or embedded JSON Schema keywords such as `additionalProperties: false`. JSON Schema `required` remains a list.

## Reference format

### Local property links

A link to a property of the current entity **must use the exact key in its `properties` map**. For example, given `customerId: {name: customer_id, type: bigint}`, write `keys: [customerId]` for a simple index. Use the physical name `customer_id` when generating SQL. Local keys are literal strings. Preserve case, dots, slashes and spaces without URI or JSON Pointer escaping.

- Resolve keys against the owning entity after composition. Indexes, constraints and materialized view storage use their owner's properties. A nested record with its own `properties` map provides the scope for its own members.
- Apply this rule to string terms in `indexes.*.keys`, `propertyOrder`, `field`, `fields`, `include`, `path.field`, constraint lists, foreign key source keys, `deleteFields`, temporal periods, structured partition and layout terms, structured lifecycle rules and any other local property links.
- Reject missing keys and same-entity property pointers. Never search another entity for a missing local key. A cross-entity link must use the target property's global pointer, including when both entities declare a property with the same name.
- Native payloads are outside local-key resolution. An adapter may infer dependencies by parsing the declared language. Preserve explicit `dependsOn` links and verify native references after a rename. Do not rewrite payloads by textual substitution.
- Local ordering lists use keys from the corresponding map. Resolve `propertyOrder` against `properties`, `parameterOrder` against `parameters` and `lifecycleOrder` against `lifecycle`. Reject pointers, duplicates and missing members. Ordered foreign key mappings and unique constraint members follow their own repetition rules.
- Outside local member lists, references to other declarations such as constraints, enum labels and operation parameters retain global pointers. Review tools may address any property by its full path from outside the entity.

### Global references

Use quoted URI fragments such as `"#/tables/orders"` for global DBAPI references. The leading hash is significant in YAML. Without quotes it starts a comment. A bare slash path, a short resource name and an operation-local path are invalid as global references. Keep native SQL slots, HTTP routes, Redis templates, JSON Schema and workflow fixture data in their native syntax.

| Purpose | YAML value |
|---|---|
| Refer to the composed document | `"#/tables/orders"` |
| Read a field from a separate document | `"./shared.yaml#/components/schemas/OrderId"` |
| Insert a declaration from a file | `{include: ./operations/saveOrder.yaml}` |
| Insert a declaration from a file or a value inside it | `{$ref: ./operations/queries.json#/findOrder}` |
| Refer to a runtime argument | `"#/runtime/operations/findOrder/parameters/order_id"` |

### Splitting a specification across files

A document may keep each declaration in a separate file. Two directives insert a file at a declaration position: `include` and `$ref`. Each directive is a map with a single key. It replaces the whole map with the referenced content.

The directives are accepted as the value of each member of every collection in the [entity catalog](#entity-catalog), each grouped member under `extensions` and each operation. A `components.schemas` member accepts `include` only. The map key in the entry document stays the declaration key. The referenced file holds only the declaration body.

```yaml
tables:
  customers:
    $ref: ./tables/customers.yaml
  orders:
    $ref: ./tables/orders.json
operations:
  saveOrder:
    include: ./operations/saveOrder.yaml
  findOrder:
    $ref: ./operations/queries.json#/findOrder
```

A `$ref` value is a URI reference with a required file part and an optional fragment. Without a fragment it inserts the whole file. With a fragment it inserts the value at that JSON Pointer.

```json
{
  "tables": {
    "orders": {"$ref": "./tables/orders.json"},
    "customers": {"$ref": "./catalog.json#/tables/customers"}
  }
}
```

The file `tables/orders.json` declares a foreign key to `"#/tables/customers/properties/customer_id"`. The operations use `reads: ["#/tables/orders"]` and `schema: "./shared.yaml#/components/schemas/OrderId"`.

1. Resolve the file part of an `include` or `$ref` against the physical file that contains the directive. Target files may be JSON or YAML. Reject extra sibling fields and cycles, including cycles that mix both directives. A missing file or pointer fails composition.
2. A `$ref` without a file part, such as `"#/tables/orders"`, is invalid. Use a global pointer string to refer within a document.
3. Compose the target file's own directives relative to that file before traversing the fragment. A directive found at the fragment resolves relative to the file that contains it.
4. After composition, [expand compact declarations](#expansion-and-identity), check constraint placement and resolve references at their expanded paths. An inserted declaration belongs to its entry document. Its internal fragments start at that document's root, so a foreign key or `reads` pointer in one entity file can target an entity from another file. A relative external reference uses the **entry file** as its base, so the example reads shared.yaml beside the entry file. Moving the inserted declaration does not change its references.
5. `$ref` is a DBAPI directive only at the positions above. Inside JSON Schema, including `components.schemas` members, it keeps its JSON Schema meaning. It is literal inside literal data, `default` values, command payloads, native payloads and `$ext`. A declaration member named `$ref` is a member key.
6. For an external reference, load the target as its own document. Compose and expand a DBAPI target independently before resolving its fragment. Standalone schemas and native files retain their own syntax. A path without a fragment denotes the whole file. Resolvers must declare their allowed URI schemes and file boundaries. The split example uses a parameter schema in a separate document.
7. Within each fragment, decode URI percent escapes once before JSON Pointer traversal. Encode a literal slash in a key as `~1`, tilde as `~0`, space as `%20` and hash as `%23`. Never apply URI decoding to the resulting data.

Composition is a DBAPI convention applied before [URI fragment traversal](https://www.rfc-editor.org/rfc/rfc6901#section-6). It preserves one global declaration tree across file boundaries. Runtime values belong only to the active execution.

## SQL binding

Use the identifier recognized by the driver. PostgreSQL uses numbered keys such as `$1`. Repeated uses of the same numbered or named binding share one declaration.

```yaml
components:
  schemas:
    Tick: {type: integer}
operations:
  windowRead:
    command:
      language: sql
      statement: SELECT id FROM events WHERE tick >= $1 AND tick < $2
      parameters:
        $1: "#/components/schemas/Tick"
        $2: "#/components/schemas/Tick"
```

A caller supplies `{"$1":10,"$2":20}`. Both arguments are required. The first value is addressable at `#/runtime/operations/windowRead/parameters/$1`. The query does not impose a caller validation rule that the lower bound must precede the upper bound.

For anonymous `?` placeholders use quoted one-based decimal keys in occurrence order, starting at `"1"` with no gaps or leading zeros.

```yaml
operations:
  findOrder:
    reads: ["#/tables/orders"]
    command:
      language: sql
      statement: SELECT order_id, buyer, state FROM main.orders WHERE order_id = ?
      parameters:
        "1": "#/components/schemas/Order/properties/order_id"
    result:
      cardinality: zeroOrOne
      schema: "#/components/schemas/Order"
      decode: rows
```

A caller supplies `{"1":"o7"}`. Validate the object and bind the string o7 to the first placeholder. Map order is immaterial. Check keys against the driver’s binding rules and reject missing, duplicate or unused bindings. Bind through the driver and never interpolate values into query text.

## Structured commands

In a request with nested values, the parameter declaration stays the same. A global pointer identifies the value in each required destination. For example, the MongoDB read uses this command.

```yaml
command:
  language: mongo
  parameters:
    order_id: "#/components/schemas/Order/properties/order_id"
    limit: {type: int, optional: true}
  command:
    find: orders
    limit: "#/runtime/operations/findOrder/parameters/limit"
    filter:
      order_id: "#/runtime/operations/findOrder/parameters/order_id"
    projection: { _id: 0, order_id: 1, buyer: 1, state: 1 }
```

If the caller supplies only `{"order_id":"o7"}`, omit the MongoDB `limit` member before resolving runtime pointers. An undeclared parameter always fails resolution.

Elasticsearch uses one order ID for both the URL and the body. Redis key templates use explicit global parameter bindings. Native paths, placeholders, patterns, schema keywords and command text are opaque. In mixed value slots wrap a literal path as `{literal: /orders/current}`.

## Resolution and validation

All runtime binding pointers start at one global root per invocation. The runner attaches an isolated runtime member to the declaration tree for the duration of a call. Runtime binding has no implicit root, local lookup, alias or fallback.

| Target | Pointer |
|---|---|
| Operation | `#/operations/findOrder` |
| Parameter definition | `#/operations/findOrder/command/parameters/order_id` |
| Parameter schema | `#/components/schemas/Order/properties/order_id` |
| Bound parameter value | `#/runtime/operations/findOrder/parameters/order_id` |
| Stored column | `#/tables/orders/properties/order_id` |
| Workflow result | `#/runtime/workflows/checkout/steps/create/outputs/id` |

Use ~0 for a tilde and ~1 for a slash inside a pointer token. A missing target fails resolution. A resolved null retains its type. Never interpret a bound value as another pointer.

A runner validates a closed request object against the declared native types or referenced schemas. Reject unknown keys. When generating JSON Schema, derive its `required` list from the command parameter rules. Caller obligations are independent of storage. For example, a Redis hash field can be absent while the save operation requires a value. The workflow's input object contains concrete argument values. It does not declare a schema.

These orders examples have independent parameter constraints. Cross-field requirements cannot be inferred from individual field schemas. Model a related group as one object-valued parameter referencing a complete schema when such validation is needed.


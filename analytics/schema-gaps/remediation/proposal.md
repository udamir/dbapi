# Proposed DBAPI changes for schema coverage

> Historical 0.4.0 design analysis. The [adopted 0.5.0 syntax](../../../SPEC.md#native-definitions) uses a single language/value pair and extensions grouped by kind. Earlier alternatives below are retained for comparison.

[Compare native and extension structures A–E](native-options.md) · [Recommended field inventory](native-options.md#b--complete-field-inventory)

These are design excerpts for a future revision. Current DBAPI 0.4.0 parsers must not be expected to accept the new fields. [Severity decisions](README.md) · [Register](register.md)

Keep the existing root collections, exact vendor types, global URI JSON Pointers, optional stable IDs, false boolean defaults and canonical owner maps. Use only one physical source of truth per fact. No family documents, vendor-specific roots or transition files.

## 1. Decide what belongs in DBAPI

**A common field requires the same meaning on at least two vendors.** Require two named implementations, the same observable behavior, compatible defaults or an explicit unknown state, and a shared test. Count independent vendors, not versions. Similar syntax alone is insufficient. Shared infrastructure such as pointers, identity, coverage and expression placement never defines database behavior.

| Where | Selection rule | Authority |
|---|---|---|
| Common declaration | Reuse a proven concept or demonstrate equivalent behavior on multiple vendors | DBAPI semantics |
| Expression on the owner | The object already exists and the difference is local | Vendor expression, clause, document fragment or full definition in `native` |
| Extension | A resource needs its own lifecycle, dependencies or dedicated interpreter | Vendor DSL in `objects.*.native` with a versioned handler |
| Inspection or test | No declarative vendor syntax exists for an observed runtime effect | Adapter evidence, outside schema state |

Do not add vendor switches to common fields, `options`, extension metadata or a custom intermediate object model. A vendor JSON document, API request body, BSON definition or rules language counts as DSL when the vendor defines that grammar. Arbitrary JSON invented by an adapter does not qualify. Name the grammar through the provider, version, language and clause or extension handler. Preserve exact text or bytes if decoding would alter the meaning.

### Shared semantics · C07 and C08

MariaDB and SQL Server both maintain earlier row versions after an update when system versioning is active. Share only this behavior. The following two excerpts belong to different documents.

```yaml
# MariaDB table
temporal: {mode: systemVersioned}
native:
  mode: fragment
  language: sql
  clause: systemVersioning
  origin: source
  text: WITH SYSTEM VERSIONING
```

```yaml
# SQL Server table with its period already defined
temporal: {mode: systemVersioned}
dependsOn: ["#/tables/OrdersHistory"]
native:
  mode: fragment
  language: sql
  clause: systemVersioning
  origin: source
  text: "WITH (SYSTEM_VERSIONING = ON (HISTORY_TABLE = dbo.OrdersHistory))"
```

The dialect parser derives the shared mode when native SQL is present. Reject disagreement and emit the clause once. Keep period definitions, storage choices and retention in the original SQL. Use a complete definition if more context is needed. Verify both engines by updating one row and reading its previous version. Verify the selected history table separately on SQL Server. Never infer that old rows were copied.

### Facts with insufficient reuse

| Case | Decision |
|---|---|
| C01 PostgreSQL | Compare the domain and column SQL for local NOT NULL. Keep effective nullable as a projection. |
| C02 ClickHouse and C37 TimescaleDB | Appending refresh results and including recent rows during a query change different behaviors. Keep both in SQL. |
| C05 and C49 SQLite | Preserve legal nullable keys and typeless columns in complete SQL. Apply the SQLite validator after constraint expansion. |
| C19 Redshift and X04 | Parse late binding from SQL. Report external or unresolved names separately from broken pointers. |
| C42 PostgreSQL | Preserve the affected column list in the SQL action. Translate the existing 0.4.0 field on import. |
| C43 unknown view output | Preserve view SQL and issue an inspection diagnostic. Withhold an unresolved output contract. |
| W17 missing values | Express declared operations in vendor commands. Verify implicit semantics in provider tests. |

### Missing, deleted and null values · W17

For W17, exercise Cassandra, HBase and InfluxDB 3 Core separately. Start with a known value. Write an omitted field, an explicit null if supported and an explicit deletion if supported, each on a fresh copy. Compare point reads, presence tests and errors. If two outcomes collapse to the same stored state, compare their current state as equal and report the earlier intent as unknown.

### External validation · W16

Use the existing validation contract for all six pairs. In this proposal document.schema may point to a verified JSON Schema value in an extension. A DynamoDB collection could bind a validator in the application write service as follows. The schema and service binding are supplied by the author.

```yaml
collections:
  Orders:
    document:
      schema: "#/objects/OrderValidator/native/value"
      validation:
        mode: external
        via: ["#/objects/OrderValidator"]
objects:
  OrderValidator:
    kind: validator
    name: orders-write-v3
    extension: {handler: app.validator, version: "1"}
    native:
      mode: complete
      language: json
      origin: authored
      value: {type: object, required: [total], properties: {total: {type: number, minimum: 0}}}
```

Here the types and required array are JSON Schema keywords inside the embedded document contract. The handler resolves the exact service revision and verifies its schema binding. Submit a valid total and a negative total through each writer including batch imports. A direct writer that accepts the negative value disproves complete enforcement even when every application test passes. Report which paths enforce the contract. Keep storage-only generation unsupported. Apply the same gate to a collection constraint or a document on a table property by placing validation at the corresponding owner.

## 2. Expressions on existing entities

Use DBAPI’s existing native descriptor. Keep the vendor grammar intact, including keywords, argument order, explicit false values and nulls. The following examples are fragments at their respective owners.

```yaml
# ClickHouse materialized view
native:
  mode: fragment
  language: sql
  clause: refresh
  origin: source
  text: REFRESH EVERY 1 HOUR APPEND
```

```yaml
# SQLite table, authoritative definition for C05 and C49
tables:
  flexible:
    native:
      mode: complete
      language: sql
      origin: source
      text: CREATE TABLE flexible(k TEXT PRIMARY KEY, v)
```

Allow a native-only declaration when a structured projection would be false. The adapter verifies whether the key permits nulls in this exact table form. A missing type in a catalog export cannot establish deliberate omission. If members cannot be projected reliably, mark member-level review incomplete and block automated edits to those members.

### Dependencies and comparison scope · C19, X01, X03, X04

```yaml
database:
  type: redshift
  version: "pinned-provider-version"
  name: sales
  coverage:
    - {collection: views, namespace: reporting, state: complete, visibility: analyst_export}
    - {collection: tables, namespace: sales, state: partial, visibility: analyst_export}
views:
  Recent:
    native:
      mode: complete
      language: sql
      origin: source
      text: CREATE VIEW reporting.recent AS SELECT id FROM sales.orders WITH NO SCHEMA BINDING
```

coverage entries are keyed by collection and effective catalog, namespace and visibility scope. Missing coverage means unknown for destructive comparisons. Visibility is a non-secret identifier for comparable effective access. Neither equal names nor a single successful query establishes complete coverage. If a scope excludes a relevant member, decline automatic drops. A stable ID match can support identity. A heuristic match remains visible as an inference.

The Redshift adapter reads the binding clause from SQL. Report a late symbol as an inspection result and reevaluate it when a target appears. Keep dependsOn for verified prerequisites. Unresolved ordinary pointers remain errors. Compare scope on PostgreSQL and ClickHouse by taking full and restricted exports. Neither comparison may infer drops in omitted namespaces.

### Multiple clauses · X02

```yaml
nativeFragments:
  visibility:
    mode: fragment
    language: sql
    clause: visibility
    origin: source
    text: INVISIBLE
  description:
    mode: fragment
    language: sql
    clause: comment
    origin: source
    text: "COMMENT 'internal'"
fragmentOrder: ["#/tables/T/properties/code/nativeFragments/description", "#/tables/T/properties/code/nativeFragments/visibility"]
```

This example is attached to T.code. Prefer the existing common comment field when it preserves the full meaning. Use one map only for independently preserved fragments. Reject native and nativeFragments together on the same declaration. Require exact order coverage when order matters. Never concatenate clauses blindly. If placement cannot be validated, preserve the complete native definition instead and block automatic patching.

### Vendor document expressions

JSON below is the provider’s own grammar. The adapter validates the fragment at the named insertion point. Generic defaulting and pointer expansion stop at the payload boundary.

```yaml
# PocketBase collection fragment. null and "" must remain distinct.
native:
  mode: fragment
  language: json
  clause: apiRules
  origin: source
  value:
    listRule: null
    viewRule: ""
```

```yaml
# Elasticsearch mapping fragment. Earlier matching templates win.
native:
  mode: fragment
  language: json
  clause: dynamic_templates
  origin: source
  value:
    - identifiers: {match: "*_id", mapping: {type: keyword}}
    - other_strings: {match_mapping_type: string, mapping: {type: text}}
```

For order-sensitive objects use ordered members or original text or bytes. Validate native payloads against the provider grammar at the pinned version. A parser that cannot prove semantics may preserve the payload for inspection, but cannot certify the field.

## 3. Extension resources

Use the existing objects map at the physical owner. A top-level objects collection is shared across providers. A proposed extension descriptor identifies the interpretation of one object, without introducing provider root sections.

```yaml
objects:
  CurrentLogs:
    kind: indexAlias
    name: current
    extension: {handler: opensearch.indexAlias, version: "1"}
    dependsOn: ["#/collections/Logs1", "#/collections/Logs2"]
    native:
      mode: complete
      language: json
      origin: authored
      value:
        logs_1:
          aliases:
            current:
              filter: {term: {tenant: "acme"}}
        logs_2:
          aliases:
            current:
              filter: {term: {tenant: "acme"}}
              is_write_index: true
```

This payload follows the [OpenSearch Get Alias response](https://docs.opensearch.org/latest/api-reference/alias/get-alias/). The handler checks physical index names against target pointers and preserves all filters, routing and explicit flags. It generates provider requests from the verified state. Request sequences stay outside DBAPI. Unknown handler versions preserve the object unchanged and block generation.

Each handler must define physical identity, owner, supported engine and extension versions, payload schema, member pointers, ordered collections, dependencies, inspection route, output grammar, validation, comparison and a behavioral verification test. Extensions cannot execute automatically merely by being loaded. External code and services require approved bindings. Keep credentials outside the declaration.

## 4. Reading legacy declarations · C42

```yaml
# PostgreSQL table constraint
constraints:
  CustomerLink:
    name: orders_customer_fk
    kind: foreignKey
    fields: ["#/tables/Orders/properties/tenant", "#/tables/Orders/properties/customer_id"]
    references:
      table: "#/tables/Customers"
      fields: ["#/tables/Customers/properties/tenant", "#/tables/Customers/properties/id"]
    native:
      mode: fragment
      language: sql
      clause: onDelete
      origin: authored
      text: ON DELETE SET NULL (customer_id)
```

Import the 0.4.0 combination of onDelete and deleteFields by resolving physical identifiers and verifying the ordered local subset. Serialize the complete action once. Reject a divergent fragment. Delete the customer in a disposable fixture and confirm tenant survives. A missing adapter must block generation at the constraint pointer.

Apply the same import rule to vendor logic previously stored under options. Translate only with a verified dialect mapping. Preserve unmapped source for review and report unresolved conversion. Never emit both the old option and the new expression. Common metadata and existing vendor type strings remain unchanged.

## Compatibility and adoption

- Existing 0.4.0 owner maps, Option D syntax, vendor types and global pointers stay valid. Existing readers cannot assume they understand the proposed fields. Introduce normative changes in a versioned revision.
- When exporting back to 0.4.0, use complete native definitions for unsupported structure where available. Record what structured semantics were lost. Otherwise refuse a lossless export.
- A provider-specific feature moves into the common model only when two distinct providers share meaning, identity, default behavior or an explicit default-resolution rule, and a comparable acceptance test. Require the same cross-vendor evidence for future field additions. Matching keywords alone are insufficient.
- Target four independent claims for each object. Was it preserved? Can a reviewer address its meaningful members? Can the adapter generate it? Did independent behavior checks pass? Keep these as evidence for the existing three measurements. No extra migration document is required.

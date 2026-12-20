# Part III. Specifications

## 11. Supported specification families

| Format | Source of truth | Owner |
|---|---|---|
| OpenAPI | REST descriptions | OpenAPI Initiative |
| AsyncAPI | Messaging descriptions | AsyncAPI Initiative |
| ProtoAPI | JSON/YAML representation of Protobuf | ProtoAPI project |
| GraphAPI | JSON/YAML representation of GraphQL | GraphAPI project |
| DBAPI | Database schema and operation contracts | New independent project |
| Arazzo | Executable API workflows | OpenAPI Initiative |
| Test specification | Cases, fixtures, mocks and datasets | Testurio |
| Migration specification | Specification change intent | ASpec |
| Mermaid / mmdx | Human-authored or generated diagrams | Mermaid / mmdx |

Do not introduce a universal document containing all contract types.

## 12. ProtoAPI and GraphAPI evolution

```mermaid
flowchart LR
  P[Protobuf / descriptors] <--> PA[ProtoAPI]
  G[GraphQL SDL / introspection] <--> GA[GraphAPI]
  PA & GA --> C[Diff / migrations / viewer / Testurio]
```

Preserve existing native-language conversion and printing. GraphQL introspection has known information limitations, particularly around custom directive usages; report those limitations rather than claiming lossless reconstruction.

Enhancements: common provider adapters; identity and source addresses; semantic round-trip conformance; ASpec tree import/export; operation descriptors; compatibility contexts for native semantics. Neither format should be redesigned merely for integration convenience.

## 13. DBAPI specification

DBAPI describes database structures and interactions. No migration fields, deployment orchestration, runtime history, project manifests or testing configuration.

### 13.1 Root structure

The [Option D format](../../SPEC.md) uses named command parameters and global URI fragments. Quote internal references in YAML. All fragments start at the composed DBAPI document. Keep input validation on each parameter and use driver slots for SQL.

```yaml
dbapi: 0.2.0-option-d
info: {title: Trading Database, version: 1.0.0}
database: {type: postgresql, version: "17", name: trading}
tables:
  Accounts:
    name: accounts
    properties:
      id: {type: string, nativeType: uuid}
      balance: {type: decimal, nativeType: "numeric(18,8)"}
    constraints:
      Primary:
        kind: primaryKey
        fields: ["#/tables/Accounts/properties/id"]
        validation: {mode: native}
operations:
  getAccount:
    reads: ["#/tables/Accounts"]
    command:
      language: sql
      statement: SELECT id::text AS id, balance::text AS balance FROM accounts WHERE id = $1
      parameters:
        id:
          schema: "#/components/schemas/Account/properties/id"
          required: true
          slot: "$1"
    result:
      cardinality: zeroOrOne
      schema: "#/components/schemas/Account"
      decode: rows
components:
  schemas:
    Account:
      type: object
      required: [id, balance]
      properties:
        id: {type: string, format: uuid}
        balance: {type: string}
```

Use `include: ./operations/getAccount.yaml` in place of a declaration to compose a file. Inside included content, `"#/tables/Accounts"` addresses the composed root. An external reference such as `"./common.yaml#/components/schemas/Account"` selects a declaration in another document relative to the entry file. Structured commands can bind `"#/runtime/operations/getAccount/parameters/id"` at execution time. See the [working split-file example](../../examples/split/dbapi.yaml).

DBAPI boolean flags default to `false`. Emit only enabled flags. Omission and explicit false are equivalent after composition. Preserve embedded schema keywords, literal values and native options according to their own rules.

### 13.2 Database resource architecture

```ts
interface DatabaseResource {
  kind: string;
  name?: string;
  namespace?: string;
  description?: string;
  dependsOn?: string[];
  enforcement?: "native" | "external" | "informational";
  options?: unknown;
}
```

| Family | Resources |
|---|---|
| Relational | Tables, indexes, constraints, views, functions |
| Columnar | Tables, engines, partitions, materialized views |
| Document | Collections, validation rules, indexes |
| Key-value | Key patterns, value types, expiration policies |
| Wide-column | Keyspaces, tables, partition/clustering keys |
| Graph | Nodes, relationships, indexes, constraints |
| Search | Index mappings, analyzers, aliases |
| Vector | Collections, vectors, dimensions, payload indexes |
| Time-series | Measurements, tags, retention, hypertables |

Use a common envelope and extensible provider schemas, not a lowest-common-denominator model. `native` enforcement must be genuinely supported by the target; external contracts must not be presented as native constraints. Unknown provider options must not be silently discarded.

### 13.3 Database types

| Representation | Example |
|---|---|
| Logical type | decimal |
| Physical native type | NUMERIC(18,8) |
| Serialized runtime representation | Decimal string |

Preserve precision for decimals, 64-bit integers, binary, UUIDs, timestamps, BSON and native types. Do not convert everything to JavaScript `number`. Distinguish nullability, required document properties, literal defaults, native default expressions, serialization and generated values. Reuse JSON Schema 2020-12 for portable operation payload validation where feasible.

### 13.4 DBAPI providers

```ts
interface DatabaseDialectProvider {
  readonly id: string;
  validate(schema: DbApiDocument): Diagnostic[];
  normalize(schema: DbApiDocument): NormalizedDbSchema;
  compare(before: DbApiDocument, after: DbApiDocument): ComparisonResult;
}
```

Pure dialect providers can run in browsers. Runtime providers handle introspection, native schema compilation, migration planning, execution and operation invocation.

Initial targets: PostgreSQL (relational), ClickHouse (columnar), MongoDB (document) and Redis (key-value). These correspond to existing Testurio integrations and force the model to address distinct semantics. See supplementary illustrative examples in `examples/`.

### 13.5 Definition of successful DBAPI support

| Capability | Required reporting |
|---|---|
| Schema modeling | Supported / partial / unsupported |
| Native type mapping | Supported types and constraints |
| Introspection | Supported resource kinds; unobservable resources |
| Schema generation | Supported DDL/configuration |
| Semantic comparison | Supported change categories |
| Migration planning | Supported transformations |
| Operation execution | Supported commands |
| External data validation | Supported contract checks |

Publish per-provider capability and tested-version matrices. Parsing alone is not full database support.

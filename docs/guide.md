# Get started

DBAPI 0.1.0 describes one revision of a database API in YAML or JSON. Each package can be installed independently. Use Node.js 24 or newer for the runtime libraries.

| Package | What it provides |
|---|---|
| `@dbapi/spec` | [Specification](./spec), 37 [database examples](./examples) and a split-file example |
| `@dbapi/jsonschema` | Draft 2020-12 JSON Schema for editors and structural validation |
| `@dbapi/tools` | Semantic validation, normalization and [native conversion](./adapters) |
| `@dbapi/flyway` | Flyway SQL import and migration file generation |
| `@dbapi/liquibase` | Liquibase changelog import and generation |

## Install the package

Install the tools and the reference examples from the registry when published, or use the local release archives described in the repository README.

```sh
pnpm add @dbapi/tools @dbapi/spec @dbapi/jsonschema
```

<script setup>
import schemaUrl from '../packages/jsonschema/dbapi.schema.json?url'
</script>

<a :href="schemaUrl" download="dbapi.schema.json">Download the JSON Schema</a> and associate it with `*.dbapi.yaml` in your editor. Use `require.resolve("@dbapi/jsonschema")` for the installed schema and `require.resolve("@dbapi/spec/SPEC.md")` for the specification.

## Write a document

Save this example as `orders.dbapi.yaml`.

```yaml
dbapi: 0.1.0
database: postgresql
tables:
  orders:
    properties:
      id: {type: bigint, primaryKey: true}
      total: {type: numeric, default: 0}
      created: {type: timestamptz, $default: now()}
    propertyOrder: [id, total, created]
    indexes:
      recent: [created]
```

Use physical names as declaration keys. A property can be a native type string or an object. Local links such as `propertyOrder` use property names. Cross-entity references use global URI pointers such as `#/tables/orders/properties/id`. The [reference rules](./spec#reference-format) describe escaping and external files.

An omitted flag is false. Use `nullable` for null values and `required` for presence. A literal `default` preserves data. A `$default` expression inherits its language from the database or supplies its own language. Records are closed unless `additionalProperties: true` is set.

## Validate and normalize

```ts
import { validateFile, validateDocument, normalize, toNative } from "@dbapi/tools"

const document = validateFile("orders.dbapi.yaml")
const full = normalize(document)
validateDocument(full)
console.log(toNative(full))
```

`validateFile(path, workspace?)` composes local includes and resolves references inside the workspace. Its default boundary is the entry file’s directory. `validateDocument(value)` checks an in-memory revision. Both return the validated document or throw. Check the original file with `validateFile` when references point to other files. Network includes and YAML aliases are disabled.

The JSON Schema checks structure. The tools also check identity, local fields, key order, references and operation bindings. A server must still verify provider syntax, privileges and runtime behavior.

`normalize` produces a new expanded object for downstream tools. Compact and expanded forms share stable paths. For example, `recent: [created]` expands to `recent: {keys: [created]}`. Literal objects and embedded JSON Schemas retain their content. Normalization preserves ordered arrays.

## Explore the profiles

The [compatibility page](./compatibility) separates representability, discovery and generation. The [examples](./examples) include application operations that cannot be reconstructed from DDL alone. For native output start from a physical schema. Try the [playground](./playground), then see the [migration guide](./migrations) for PostgreSQL and ClickHouse.

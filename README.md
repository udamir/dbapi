# @dbapi/spec · DBAPI 0.1.0

DBAPI describes a database API in YAML or JSON. Use `@dbapi/spec` to validate documents, expand compact declarations and convert supported PostgreSQL, ClickHouse and Redis declarations in both directions.

[Specification](SPEC.md) · [JSON Schema](dbapi.schema.json) · [Adapter guide](https://github.com/udamir/dbapi/blob/rc/docs/adapters.md) · [Examples](https://github.com/udamir/dbapi/tree/rc/examples)

## Install

Requires Node.js 24 or newer. To try the release archive before publication, run `pnpm add ./dbapi-spec-0.1.0.tgz` from the directory containing the archive. Once published, install by version.

```sh
pnpm add @dbapi/spec@0.1.0
pnpm exec dbapi --help
```

With npm, use `npm install @dbapi/spec@0.1.0` and `npx dbapi --help`.

## Read the specification

The package includes the full [DBAPI 0.1.0 specification](SPEC.md) and its [validation schema](dbapi.schema.json). Both work offline. Read the Markdown as a file and import the schema as JSON.

```js
import { readFileSync } from "node:fs"
import schema from "@dbapi/spec/schema" with { type: "json" }

const specification = readFileSync(new URL(import.meta.resolve("@dbapi/spec/SPEC.md")), "utf8")
console.log(schema.title, specification.split("\n")[0])
```

## Convert a schema

Run these commands in a new directory within your project. The CLI writes to stdout by default. The `-o` option creates a new file and refuses to overwrite an existing one.

```sh
printf '%s\n' 'CREATE TABLE orders (id bigint PRIMARY KEY, total numeric(12,2) NOT NULL);' > orders.sql
pnpm exec dbapi from-native postgresql orders.sql -o orders.dbapi.yaml
pnpm exec dbapi validate orders.dbapi.yaml
pnpm exec dbapi normalize orders.dbapi.yaml --json -o orders.full.json
pnpm exec dbapi to-native orders.full.json -o restored.sql
```

The compact document looks like this.

```yaml
dbapi: 0.1.0
database: postgresql
tables:
  orders:
    properties:
      id: {type: bigint, primaryKey: true}
      total: numeric(12,2)
    propertyOrder: [id, total]
```

| Provider | Supported declarations | Limits |
|---|---|---|
| `postgresql` | Schemas, enums, tables, keys, checks, indexes, views and selected ALTER ADD clauses | No procedural bodies or general migration execution in static conversion |
| `clickhouse` | Databases, tables, engines, supported layouts, views and on-insert materialized views | No scheduled refresh or POPULATE |
| `redis` | One FT.CREATE command per line or one Lua library source beginning with its shebang | No keyspace scanning, binary wire input or inference of application fields |

The repository includes 37 database profiles. Native conversion currently supports the three providers above. See [supported syntax and planned adapters](https://github.com/udamir/dbapi/blob/rc/docs/adapters.md).

## Use from TypeScript or JavaScript

```ts
import { fromNative, normalize, toNative } from "@dbapi/spec"

const doc = fromNative("postgresql", "CREATE TABLE orders (id bigint PRIMARY KEY)")
const full = normalize(doc)
const ddl = toNative(full)
console.log(ddl)
```

CommonJS consumers can use `const { fromNative, normalize, toNative } = require("@dbapi/spec")`. TypeScript exports include `Provider`, `Document` and `RecordValue`.

- `providers` lists the registered native adapters.
- `fromNative(provider, source)` parses native text and validates the resulting DBAPI document.
- `normalize(document)` returns a new expanded object for review. It preserves member order, literal values and vendor payloads. Supply a composed document. Use the CLI to resolve local includes.
- `toNative(document)` validates, generates native text and parses the result again. It rejects loss of information, including application metadata that the target syntax cannot represent.

Catch `ConversionError` and inspect `code`. Supported codes are `UNSUPPORTED_PROVIDER`, `INVALID_NATIVE`, `INVALID_DOCUMENT`, `GENERATION_FAILED` and `LOSSY_CONVERSION`. For conversion loss, `path` identifies the first affected JSON Pointer. Keep the original document for review. Static checks do not certify server syntax or permissions. Review all generated code before execution.

## Validate and review

Use `dbapi validate FILE... --json` for machine-readable diagnostics. Invalid inputs return a nonzero exit status. The CLI checks references, order and constraints after composing local files. For editor integration, locate the bundled Draft 2020-12 schema with `require.resolve("@dbapi/spec/schema")`. The [compact declaration rules](SPEC.md#compact-declarations) explain how references resolve after expansion.

Change comparison belongs to api-smart-diff (ASD). Pass each normalized revision to ASD separately.

## License

[MIT](LICENSE) © 2026 Damir Yusipov.

## Develop and release

From a source checkout, run `pnpm install --frozen-lockfile`, `pnpm check` and `pnpm docs:dev`. The portal includes an interactive converter and review examples. See the [CLI and migration guide](https://github.com/udamir/dbapi/blob/rc/docs/guide.md) for trusted replay prerequisites and the [release checklist](https://github.com/udamir/dbapi/blob/rc/RELEASING.md) for packaging and verification.

# @dbapi/tools

Validate DBAPI 0.1.0 documents and normalize compact declarations for all 37 database profiles. Convert PostgreSQL and ClickHouse DDL or Redis resource declarations with Node.js 24+.

```ts
import { fromNative, normalize, toNative, validateFile } from "@dbapi/tools";

const doc = fromNative("postgresql", "CREATE TABLE orders (id bigint PRIMARY KEY);");
console.log(toNative(doc));
console.log(normalize(validateFile("./orders.dbapi.yaml")));
```

- `validateFile(file, workspace?)` loads YAML or JSON. File references are confined to the workspace, which defaults to the entry file’s directory.
- `validateDocument(value)` checks structure and semantic references in an already composed document.
- `normalize(document)` expands compact declarations without mutating its input. Validate untrusted documents first.
- `fromNative(provider, source)` parses declarations without executing them. Supported providers are `postgresql`, `clickhouse` and `redis`.
- `toNative(document)` emits a fresh schema and parses it again. A normalized mismatch throws `ConversionError` with code `LOSSY_CONVERSION` and the first differing path.

Static adapters cover selected DDL and Redis FT.CREATE or Lua function libraries. Review generated code before executing it. See [adapter limits](https://github.com/udamir/dbapi/blob/rc/docs/adapters.md) and [migration packages](https://github.com/udamir/dbapi/blob/rc/docs/migrations.md).

MIT

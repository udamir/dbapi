# Native adapters

Use Node.js 24+ and `@dbapi/tools` to convert a physical schema without connecting to a server.

```ts
import { fromNative, normalize, toNative } from "@dbapi/tools";

const doc = fromNative("postgresql", "CREATE TABLE orders (id bigint PRIMARY KEY);");
console.log(normalize(doc));
console.log(toNative(doc));
```

`fromNative` parses the selected dialect and validates the resulting DBAPI document. `toNative` validates the source, generates a fresh declaration, parses it again and checks that the normalized input survives the round trip. For this check an omitted default language and an implicit single-column order are equivalent to their explicit forms. A mismatch raises `LOSSY_CONVERSION` with the first differing JSON Pointer. Other failure codes are `UNSUPPORTED_PROVIDER`, `INVALID_NATIVE`, `INVALID_DOCUMENT` and `GENERATION_FAILED`. Diagnostics stay outside DBAPI.

Supply a physical schema for generation. Application operations, review metadata, aliases, externally resolved dependencies and stable IDs may have no representation in the output language. The strict generator rejects changes it cannot preserve. The [playground](./playground) previews conversion in the browser. Use the Node.js library for semantic validation and the round-trip guard. See [migration packages](./migrations) for trusted catalog replay.

## Supported declarations

| Adapter | Current level | Accepted input and output | Important boundaries |
|---|---|---|---|
| PostgreSQL | Static DDL | Schemas, enum types, tables, scalar and expression defaults, supported keys and checks, indexes, views and selected ALTER ADD declarations | Explicitly qualify enum references when needed. No search path simulation, procedural bodies, grants or general migration replay. |
| ClickHouse | Static DDL | Databases, tables, engine clauses, supported physical layouts, views and on-insert materialized views with owned storage or a declared TO target | No scheduled refresh, POPULATE, materialized-view partitioning or TTL. SELECT bodies remain native. |
| Redis | Resource declarations | One UTF-8 FT.CREATE command per line or one Lua library payload for FUNCTION LOAD | No keyspace sampling, RESP wire frames, binary values, writes, inferred business schemas or arbitrary scripts. |

[Try the adapters](./playground). The SQL profiles expect declarations for a fresh database. Treat generated SQL and Lua as untrusted code until reviewed. Static equivalence does not prove that the server accepts a statement or that all dependencies are available.

### Redis interpretation

An index with a single prefix belongs to a key pattern. The prefix is the declaration key, with `*` reserved for the unrestricted pattern. The generated `{suffix}` is an opaque byte suffix. No application identifier, required hash field or expiry rule is inferred. Open records reflect unknown fields. Ordered search terms use `$keys`. Multiple prefixes produce one independent `extensions.searchIndexes` entry with dependencies on each key pattern. A Lua library retains its header and source under `extensions.functionLibraries`.

The parser supports HASH and JSON, optional prefixes, selected language and search flags, AS aliases, TEXT, TAG, NUMERIC, GEO and counted FLAT or HNSW vector options. Unsupported flags and malformed quoting stop parsing. Vector tuning parameters and Lua bodies require server checks. See the [Redis search grammar](https://redis.io/docs/latest/commands/ft.create/) and [library format](https://redis.io/docs/latest/develop/programmability/functions-intro/).

## Other databases

The [compatibility page](./compatibility) describes the schema features and limitations of each of the 37 profiles. Only the three providers above have executable native adapters.

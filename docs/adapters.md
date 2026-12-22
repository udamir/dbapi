# Native adapters and delivery plan

Iteration 1 ships three independently registered adapters. The other 34 rows are proposed milestones. A DBAPI example or a compatibility score alone does not establish converter support.

## Run the converter

For an installed package, follow the [installation guide](./guide#install-the-package). The following examples use the source checkout and Node.js 24 or newer. From the repository root, install the pinned pnpm version and dependencies, then run the checks.

```sh
corepack enable
pnpm install --frozen-lockfile
pnpm check

dir=$(mktemp -d)
node bin/dbapi.cjs from-native postgresql docs/samples/enum.sql -o "$dir/shop.yaml"
node bin/dbapi.cjs normalize "$dir/shop.yaml" -o "$dir/full.yaml"
node bin/dbapi.cjs to-native "$dir/full.yaml" -o "$dir/shop.sql"
node bin/dbapi.cjs from-native clickhouse docs/samples/materialized.sql
node bin/dbapi.cjs from-native redis docs/samples/redis.redis
node bin/dbapi.cjs from-native redis docs/samples/inventory.lua
```

The CLI writes to stdout or creates a new file with `-o`. An existing file is never overwritten. Use `--json` for JSON declarations. Invalid documents and unsupported inputs set a nonzero exit status.

### TypeScript API

Import from `@dbapi/spec` after installation. In a source checkout, run `pnpm build` and import from `./dist/index.mjs` instead. Vite+ emits ESM, CommonJS and type declarations into `dist`. The library takes parsed DBAPI objects and native text. Callers must compose includes before invoking it.

```ts
import { fromNative, normalize, toNative } from "@dbapi/spec"

const original = fromNative("postgresql", "CREATE TABLE orders (id bigint PRIMARY KEY)")
const full = normalize(original)
const sql = toNative(full)
console.log(sql)
```

`normalize` copies the input and expands shorthand at declaration positions. It resolves expression language inheritance, omits redundant false flags and physical names, and preserves significant constraint names, repeated members, ordering, literal defaults, embedded schemas and native payloads. Normalization is idempotent. It does not infer a key's origin, evaluate expressions, dereference external files or guarantee equivalence of different SQL strings. For change review, pass each normalized document to api-smart-diff (ASD).

`fromNative` parses the selected dialect and validates the resulting DBAPI document. `toNative` validates the source, generates a fresh declaration, parses it again and checks that the normalized input survives the round trip. For this check an omitted default language and an implicit single-column order are equivalent to their explicit forms. A mismatch raises `LOSSY_CONVERSION` with the first differing JSON Pointer. Other failure codes are `UNSUPPORTED_PROVIDER`, `INVALID_NATIVE`, `INVALID_DOCUMENT` and `GENERATION_FAILED`. Diagnostics stay outside DBAPI.

Supply a physical schema for generation. Application operations, review metadata, aliases, externally resolved dependencies and stable IDs may have no representation in the output language. The strict generator rejects changes it cannot preserve. The older SQL and migration commands remain available for trusted catalog workflows. The browser playground provides a local preview using the parsers and renderers. Run the CLI for semantic validation and the round-trip guard.

## Iteration 1

| Adapter | Current level | Accepted input and output | Important boundaries |
|---|---|---|---|
| PostgreSQL | Static DDL | Schemas, enum types, tables, scalar and expression defaults, supported keys and checks, indexes, views and selected ALTER ADD declarations | Explicitly qualify enum references when needed. No search path simulation, procedural bodies, grants or general migration replay. |
| ClickHouse | Static DDL | Databases, tables, engine clauses, supported physical layouts, views and on-insert materialized views with owned storage or a declared TO target | No scheduled refresh, POPULATE, materialized-view partitioning or TTL. SELECT bodies remain native. |
| Redis | Resource declarations | One UTF-8 FT.CREATE command per line or one Lua library payload for FUNCTION LOAD | No keyspace sampling, RESP wire frames, binary values, writes, inferred business schemas or arbitrary scripts. |

[Try the adapters](./playground). The SQL profiles expect declarations for a fresh database. Treat generated SQL and Lua as untrusted code until reviewed. Static equivalence does not prove that the server accepts a statement or that all dependencies are available.

### Redis interpretation

An index with a single prefix belongs to a key pattern. The prefix is the declaration key, with `*` reserved for the unrestricted pattern. The generated `{suffix}` is an opaque byte suffix. No application identifier, required hash field or expiry rule is inferred. Open records reflect unknown fields. Ordered search terms use `$keys`. Multiple prefixes produce one independent `extensions.searchIndexes` entry with dependencies on each key pattern. A Lua library retains its header and source under `extensions.functionLibraries`.

The parser supports HASH and JSON, optional prefixes, selected language and search flags, AS aliases, TEXT, TAG, NUMERIC, GEO and counted FLAT or HNSW vector options. Unsupported flags and malformed quoting stop parsing. Vector tuning parameters and Lua bodies require server checks. See the [Redis search grammar](https://redis.io/docs/latest/commands/ft.create/) and [library format](https://redis.io/docs/latest/develop/programmability/functions-intro/).

### Evidence and release gates

Run `pnpm check` for type checks, package builds, positive and negative conversion tests, semantic validation and normalization regressions across all 37 examples. PostgreSQL has PGlite execution tests. ClickHouse materialized views were exercised with chDB. Redis 8.12.2 with Search and JSON passed an isolated replay test for the bundled hash, JSON and Lua fixtures. Run `REDIS_HOME=/path/to/redis pnpm test:redis` with a distribution containing `bin/redis-server`, `bin/redis-cli` and the Search and JSON modules under `lib/redis/modules`. The test uses private Unix sockets with TCP disabled. Before enabling automatic deployment, replay against a disposable server of the intended version, compare catalog definitions, and run representative queries. For Redis compare FT.INFO and FUNCTION LIST results, then test prefix selection and function calls. No command in the static converter connects to a server.

## Planned adapters

Each row names a first bidirectional slice and a release test. The proposed order prioritizes reusable parsing work, then profile-specific resources. Every provider gets its own module and explicit registration. A planned adapter must reject unrecognized syntax without producing a successful partial result.

### Iteration 2 · Relational DDL

| Provider | First native slice | Acceptance test |
|---|---|---|
| MySQL | CREATE TABLE, unsigned types, indexes, engine and charset | Compare SHOW CREATE TABLE and test generated identifiers |
| MariaDB | MariaDB table syntax, generated columns and sequences | Verify column expressions and sequence settings independently of MySQL |
| SQLite | Tables, indexes, views, STRICT and WITHOUT ROWID | Compare sqlite_schema and PRAGMA output, including rowid primary key nullability |
| SQL Server | T-SQL schemas, named defaults, identities and clustered indexes | Verify catalog names, system-named flags and key order |
| Oracle | Tables, sequences, constraints and synonyms | Preserve quoted names, precision, character length units and generated-name provenance |
| DuckDB | Tables, nested types and views | Replay nested values and detect colliding generated constraint names |
| H2 | Tables, sequences and constraints | Compare INFORMATION_SCHEMA with explicit case settings |
| IBM Db2 | Tables, identities and indexes | Verify identifier folding and included fields |
| Microsoft Access | ACE DDL tables, keys and relationships | Compare DAO metadata and field sizes with an isolated Windows fixture |

### Iteration 3 · Managed SQL and analytics

| Provider | First native slice | Acceptance test |
|---|---|---|
| Supabase | PostgreSQL schemas, grants and row security policies | Compare access for anonymous and authenticated roles |
| TimescaleDB | Tables and hypertable declarations | Verify dimensions, chunk intervals and target links |
| CockroachDB | Distributed SQL tables, indexes and locality | Check generated DDL and hidden row identifiers |
| BigQuery | Dataset tables, nested fields, partitioning and informational keys | Preserve modes and mandatory NOT ENFORCED syntax |
| Snowflake | Tables, views and clustering expressions | Compare GET_DDL and quoted identifier behavior |
| Redshift | Table distribution, sort keys, encodings and metadata constraints | Verify key order and avoid inferring enforcement |
| Databricks | Delta tables, partitions and table properties | Compare SHOW CREATE TABLE and Delta metadata |
| Cassandra | CQL tables and clustering options | Retain composite partition boundaries, clustering order and TTL |
| InfluxDB | [InfluxDB 3 table declarations](https://docs.influxdata.com/influxdb3/core/reference/cli/influxdb3/create/table/) | Verify tag versus field types and implicit time column |

### Iteration 4 · Document and key stores

| Provider | First native slice | Acceptance test |
|---|---|---|
| MongoDB | create, createIndexes and viewOn command documents | Check validators, ordered index terms and pipeline dependencies |
| DynamoDB | CreateTable attribute definitions and secondary indexes | Distinguish HASH and RANGE keys and undeclared attributes |
| Azure Cosmos DB | Container definition with partition and unique-key policies | Compare path order and partition-key version |
| CouchDB | Design documents and Mango index definitions | Compare named views without copying revision tokens |
| Couchbase | SQL++ scopes, collections and GSI indexes | Verify bucket and scope qualification |
| Firestore | Composite indexes and field overrides | Preserve collection group, direction and query scope |
| Firebase | Realtime Database rules | Retain rule expressions, dynamic keys and index declarations |
| PocketBase | Collection definitions, fields, access rules and indexes | Distinguish server fields from application declarations |
| Valkey | Search module index commands for a pinned version | Reject unavailable Redis options and verify supported filters |

### Iteration 5 · Search, graphs and specialized resources

| Provider | First native slice | Acceptance test |
|---|---|---|
| Elasticsearch | Index mappings, settings and aliases | Verify dynamic modes, nested fields and alias filters |
| OpenSearch | Index mappings, analyzers and vector settings | Round-trip provider-specific mapping options |
| Milvus | Collection schemas and vector indexes | Check dimensions, metrics, auto IDs and dynamic fields |
| Qdrant | Collection and payload index requests | Preserve named vectors, distance metrics and payload paths |
| Neo4j | Cypher constraints and indexes | Verify labels, relationship direction and property order |
| Apache HBase | Shell table and column family declarations | Check family TTL and version counts while keeping qualifiers open |
| Datomic | EDN attribute schema transactions | Preserve identity, value type, cardinality and uniqueness |

## Adding an adapter

1. Put the reader and writer in a dedicated TypeScript module under `src/adapters`. Share tokenizers and reusable validators across providers where appropriate.
2. Register the provider in `src/index.ts` only after both directions work. Preserve provider-native types, local property keys and global pointers. Store only additional vendor clauses in `$ext`. Use a grouped extension for a separate resource.
3. Add positive fixtures, unsupported syntax cases, name and quoting edge cases, and tests for compact and expanded declarations. Require identical normalized output after a second import.
4. Pin an engine or emulator version, replay the original and regenerated declarations in separate disposable environments and compare catalogs and observable behavior. Document evidence and remaining limits.

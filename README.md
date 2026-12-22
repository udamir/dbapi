# DBAPI 0.1.0

Describe a database API in YAML or JSON. The [documentation portal](docs/index.md) includes a [conversion playground](docs/playground.md) and [compatibility guide](docs/compatibility.md) with examples and limitations for 37 databases.

| Workspace package | Purpose |
|---|---|
| [@dbapi/spec](packages/spec) | [Specification](packages/spec/SPEC.md) and [examples](examples) |
| [@dbapi/jsonschema](packages/jsonschema) | Draft 2020-12 JSON Schema, generator and audits |
| [@dbapi/tools](packages/tools) | Validation, normalization and [native adapters](docs/adapters.md) for PostgreSQL, ClickHouse and Redis |
| [@dbapi/flyway](packages/flyway) | Flyway SQL migration import and generation for PostgreSQL and ClickHouse |
| [@dbapi/liquibase](packages/liquibase) | Liquibase changelog import and generation for PostgreSQL and ClickHouse |

## Try a conversion

```ts
import { fromNative, toNative } from "@dbapi/tools";

const schema = fromNative("postgresql", "CREATE TABLE orders (id bigint PRIMARY KEY);");
console.log(schema.tables);
console.log(toNative(schema));
```

See the [guide](docs/guide.md) for file validation. Read the [migration execution requirements](docs/migrations.md) before running reviewed migrations on a dedicated worker.

## Develop locally

Use Node.js 24+ and pnpm 10.33.0.

```sh
pnpm install --frozen-lockfile
pnpm check
pnpm docs:dev
```

The check audits examples, builds packages, type-checks TypeScript, runs tests and builds VitePress. Run `pnpm test:portal` with Chrome installed after building the site. Run `pnpm test:live` with the [migration prerequisites](docs/migrations.md) or `REDIS_HOME=/path/to/redis pnpm test:redis` with Redis Stack modules.

## Verify distribution

Run `pnpm release:pack` to create the five npm archives and SHA-256 checksums in `release/`. Run `pnpm test:tarballs` to install them together in a temporary project and exercise both module systems. To use the local release in a separate project, run `npm install /absolute/path/to/dbapi/release/*.tgz` there.

The workspace root is private. [Archived CLI, viewer and diff sources](temp/) are outside the packages and documentation build.

[MIT license](LICENSE)

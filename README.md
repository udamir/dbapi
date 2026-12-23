# DBAPI 0.1.0

Describe the objects you define in a database in YAML or JSON. The [documentation portal](https://udamir.github.io/dbapi/) includes a [conversion playground](https://udamir.github.io/dbapi/playground) and [compatibility guide](https://udamir.github.io/dbapi/compatibility) with examples and limitations for 37 databases.

The [specification](spec/SPEC.md) and [37 database examples](examples) live at the repository root.

| Package | Purpose |
|---|---|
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

Run `pnpm release:pack` to create the four npm archives and SHA-256 checksums in `release/`. Run `pnpm test:tarballs` to install them together in a temporary project and exercise both module systems. To use the local release in a separate project, run `npm install /absolute/path/to/dbapi/release/*.tgz` there.

## Documentation portal

The [Docs workflow](.github/workflows/docs.yml) builds the VitePress site and publishes it to GitHub Pages on every push to `master`. Run it manually from the Actions tab to republish.

[MIT license](LICENSE)

# DBAPI 0.1.0

DBAPI describes the database entities that applications use and the operations they can call. Each YAML or JSON document represents one API revision.

[Specification](SPEC.md) · [JSON Schema](dbapi.schema.json) · [CLI guide](docs/guide.md) · [Examples](examples/README.md) · [Compatibility](compatibility/README.md)

## Get started

Use Node.js 24 or later. Run the following commands from the repository root.

```sh
npm ci --legacy-peer-deps
node bin/dbapi.cjs validate examples/postgresql/schema.dbapi.yaml
node bin/dbapi.cjs from-sql postgresql docs/samples/postgresql.sql -o orders.yaml
node bin/dbapi.cjs to-sql orders.yaml
npm run docs:dev
```

Open the SQL playground in the documentation portal to convert PostgreSQL or ClickHouse DDL. Open Review to compare two DBAPI documents. The [offline viewer](viewer/README.md) includes complete sample revisions.

## Database migrations

Import [Flyway](poc/flyway/README.md) or [Liquibase](poc/liquibase/README.md) migrations and inspect the resulting schema. See the [CLI guide](docs/guide.md) for supported SQL, replay dependencies and trust requirements. Run only trusted migrations in isolated environments.

The [Liquibase generation examples](poc/liquibase/reverse/README.md) compare revisions and generate changesets. The [operation examples](poc/operations/README.md) demonstrate validation and sparse writes.

## Verification

| Command | Coverage |
|---|---|
| `npm test` | CLI, example documents, global references, types, constraints and operations |
| `npm run build:schema` | Generate the structural JSON Schema |
| `npm run build:examples` | Extract PostgreSQL and ClickHouse schema examples from the specification |
| `npm run test:analytics` | Reconcile the compatibility workbook and check discovery assumptions with Python 3 and Node.js |
| `npm run test:flyway:offline` | Verify saved SQL and DBAPI snapshots |
| `npm run test:live` | Replay trusted SQL, Flyway and Liquibase fixtures on temporary servers |
| `npm run docs:build && npm run test:portal` | Build and test the VitePress portal with Chrome |
| `npm run viewer && npm run test:viewer && npm run test:browser` | Build and test the offline viewer |

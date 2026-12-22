# @dbapi/spec

The [DBAPI 0.1 specification](SPEC.md) defines a document for describing a database, its objects and the operations exposed to callers. The [example catalog](../../examples/README.md) includes PostgreSQL, ClickHouse, Redis and 34 other profiles, plus a SQLite example split across files.

Install with `pnpm add @dbapi/spec`. Use the exported paths to read the Markdown and YAML as text.

```js
const { readFileSync } = require("node:fs");
const spec = readFileSync(require.resolve("@dbapi/spec/SPEC.md"), "utf8");
const orders = readFileSync(
  require.resolve("@dbapi/spec/examples/postgresql/schema.dbapi.yaml"),
  "utf8",
);
```

For structural validation, install `@dbapi/jsonschema` at the matching version.

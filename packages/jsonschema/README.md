# @dbapi/jsonschema

[DBAPI 0.1 JSON Schema](dbapi.schema.json) validates the structure of compact and expanded database declarations. Both `@dbapi/jsonschema` and `@dbapi/jsonschema/schema` expose the same Draft 2020-12 schema.

Install with `pnpm add @dbapi/jsonschema ajv` to validate a parsed JSON document with Ajv.

```js
const Ajv = require("ajv/dist/2020");
const schema = require("@dbapi/jsonschema");
const validate = new Ajv({ strict: true, allErrors: true }).compile(schema);
const document = require("./database.json");
if (!validate(document)) console.error(validate.errors);
```

Validate each input before composing `$ref` directives. Check reference targets, dependencies and vendor expressions separately. The [specification](https://github.com/udamir/dbapi/blob/master/spec/SPEC.md) and [examples](https://github.com/udamir/dbapi/tree/master/examples) are in the repository.

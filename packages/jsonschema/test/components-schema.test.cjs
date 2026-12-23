const test = require("node:test");
const assert = require("node:assert/strict");
const Ajv = require("ajv/dist/2020");
const schema = require("../dbapi.schema.json");
const check = new Ajv({ strict: true, allErrors: true }).compile(schema);

test("embedded JSON Schema keywords and boolean schemas stay independent of database fields", () => {
  const input = {
    dbapi: "0.1.0",
    database: "mongodb",
    components: {
      schemas: {
        Everything: true,
        Nothing: false,
        Fields: {
          type: "object",
          properties: { name: { type: "string" } },
          required: ["name"],
          additionalProperties: false,
        },
        External: { $ref: "./order.schema.json#/$defs/Order" },
      },
    },
  };
  assert(check(input), JSON.stringify(check.errors));
  input.components.schemas.External.description = "JSON Schema keywords may sit beside $ref";
  assert(check(input), JSON.stringify(check.errors));
  input.components.schemas.External = 1;
  assert(!check(input));
});

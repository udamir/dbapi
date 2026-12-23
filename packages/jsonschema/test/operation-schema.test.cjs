const test = require("node:test");
const assert = require("node:assert/strict");
const Ajv = require("ajv/dist/2020");
const schema = require("../dbapi.schema.json");
const check = new Ajv({ strict: true, allErrors: true }).compile(schema);
const document = (command) => ({
  dbapi: "0.1.0",
  database: "postgresql",
  operations: { find: { command, result: { cardinality: "zeroOrOne", decode: "rows" } } },
});
const operation = (p) => document({ language: "sql", statement: "SELECT $1", parameters: { $1: p } });

test("operation schema distinguishes native slots, type references and global schema pointers", () => {
  for (const arg of [
    "int",
    "#/components/schemas/Tick",
    "./shared.yaml#/components/schemas/Tick",
    { type: "#/domains/value" },
    { schema: "./complete.json" },
    { type: "int", nullable: true, default: null },
    { type: "bool", default: false },
    { type: "int", optional: true, default: 0 },
  ]) {
    assert(check(operation(arg)), JSON.stringify(check.errors));
  }
  for (const arg of [
    "",
    "#/bad~3",
    "#wrong",
    "/inputs/x",
    { type: "int", schema: "#/components/schemas/X" },
    { type: "int", required: true },
    { type: "int", optional: true },
    { type: "int", default: null },
    { type: "int", nullable: 1 },
    { type: "int", slot: "$1" },
    { type: "int", position: 1 },
    { schema: "/local" },
  ])
    assert(!check(operation(arg)), JSON.stringify(arg));
});

test("operation schema preserves structured bindings and decoding policies", () => {
  const pointer = "#/runtime/operations/find/parameters/order_id";
  const request = document({
    language: "http",
    method: "GET",
    path: "/orders/{id}",
    pathParameters: { id: pointer },
    parameters: { order_id: "String", routing: { type: "String", optional: true } },
  });
  request.operations.find.result = "none";
  assert(check(request), JSON.stringify(check.errors));
  request.operations.find.result = { cardinality: "none", decode: "discardAfterSuccess" };
  assert(check(request));
  request.operations.find.command.pathParameters.id = "#/inputs/order_id";
  assert(!check(request));
  request.operations.find.command.pathParameters.id = pointer;
  request.operations.find.result = { cardinality: "many" };
  assert(!check(request));
});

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

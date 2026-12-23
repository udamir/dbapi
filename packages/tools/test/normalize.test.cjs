const assert = require("node:assert/strict");
const test = require("node:test");
const fs = require("node:fs");
const { parse } = require("yaml");
const { normalize } = require("../src/normalize.ts");
const { validateDocument } = require("../src/internal/validate.cjs");
const { expand, compact } = require("../src/internal/compact.mjs");

const revision = (fields) => ({ dbapi: "0.1.0", database: "postgresql", ...fields });
const orders = (fields) => revision({ tables: { orders: fields } });

test("all 37 normalized profiles validate, retain source data and normalize idempotently", () => {
  const files = fs.globSync("examples/*/schema.dbapi.yaml");
  assert.equal(files.length, 37);
  for (const file of files) {
    const source = parse(fs.readFileSync(file, "utf8"));
    const initial = structuredClone(source);
    const result = normalize(source);
    validateDocument(result);
    assert.deepEqual(normalize(result), result, file);
    assert.deepEqual(normalize(compact(expand(source))), result, file);
    assert.deepEqual(source, initial, file);
  }
});

test("compact descriptors expand at their declared positions only", () => {
  const source = revision({
    enums: { state: ["new", "paid"] },
    domains: { amount: "numeric(12,2)" },
    types: { basket: { kind: "map", keyType: "text", valueType: { items: "bigint" } } },
    functions: { lookup: { parameters: { id: "int" }, returns: "text" } },
    aggregates: {
      total: { inputs: ["int", "int"], returns: "bigint", initial: { nullable: false } },
    },
    roles: { writer: { memberships: ["#/roles/reader"] } },
    edgeTypes: { owns: { from: "#/nodeTypes/user", to: "#/nodeTypes/item" } },
    topics: { created: { message: "#/components/schemas/Order" } },
    keyPatterns: { cart: { address: "cart:{id}" } },
    materializedViews: { totals: { refresh: "onInsert", storage: "#/tables/totals" } },
  });
  const n = normalize(source);
  assert.deepEqual(n.database, { type: "postgresql", language: "sql" });
  assert.deepEqual(n.enums.state, { enum: ["new", "paid"] });
  assert.deepEqual(n.domains.amount, { type: "numeric(12,2)" });
  assert.deepEqual(n.types.basket.valueType.items, { type: "bigint" });
  assert.deepEqual(n.functions.lookup, {
    parameters: { id: { mode: "in", type: "int" } },
    parameterOrder: ["id"],
    returns: { type: "text", cardinality: "one" },
  });
  assert.deepEqual(n.aggregates.total.inputs, [{ type: "int" }, { type: "int" }]);
  assert.deepEqual(n.aggregates.total.initial, { nullable: false });
  assert.deepEqual(n.roles.writer.memberships, [{ role: "#/roles/reader" }]);
  assert.deepEqual(n.edgeTypes.owns.from, ["#/nodeTypes/user"]);
  assert.deepEqual(n.topics.created.message, { schema: "#/components/schemas/Order" });
  assert.deepEqual(n.keyPatterns.cart.address, { template: "cart:{id}" });
  assert.deepEqual(n.materializedViews.totals.materialization, {
    refresh: "onInsert",
    storage: { mode: "external", target: "#/tables/totals" },
  });
  assert.throws(() =>
    normalize(revision({ materializedViews: { bad: { refresh: "manual", materialization: {} } } })),
  );
});

test("constraint and FK forms preserve identity, order, aliases and repetitions", () => {
  const target = "#/tables/parent/properties/id";
  const short = orders({
    properties: { id: { type: "int", unique: true, foreignKeys: { parent: target } } },
    checks: ["id > 0"],
    indexes: { ix: ["id"] },
    constraints: { primaryKey: { pk: ["id"] }, unique: { id_id: ["id", "id"] } },
  });
  const full = orders({
    name: "orders",
    additionalProperties: false,
    properties: {
      id: {
        name: "id",
        type: "int",
        nullable: false,
        unique: { deferrable: false },
        foreignKeys: { parent: { references: target } },
      },
    },
    checks: [{ $check: { language: "sql", expression: "id > 0" } }],
    indexes: { ix: { name: "ix", keys: ["id"], unique: false } },
    constraints: {
      primaryKey: { pk: { fields: ["id"], name: "pk" } },
      unique: { id_id: { fields: ["id", "id"] } },
    },
  });
  assert.deepEqual(normalize(full), normalize(short));
  const changed = (change) => {
    const input = structuredClone(full);
    change(input.tables.orders);
    assert.notDeepEqual(normalize(input), normalize(short));
  };
  changed((t) => (t.name = "orders_renamed"));
  changed((t) => (t.properties.id.foreignKeys.parent.name = "parent"));
  changed((t) => (t.constraints.unique.id_id.name = "id_id"));
  changed((t) => (t.properties.id.unique = [true, true]));
  changed((t) => (t.indexes.ix = { $keys: ["id"] }));
  assert.notDeepEqual(
    normalize(orders({ layout: { orderBy: ["a", "b"] } })),
    normalize(orders({ layout: { orderBy: ["b", "a"] } })),
  );
});

test("language inheritance is local to expressions and preserves literal and native data", () => {
  const payload = {
    properties: { x: "int" },
    required: false,
    $default: "now()",
    additionalProperties: false,
  };
  const doc = revision({
    database: { type: "mongodb", language: "mongo" },
    components: { schemas: { Doc: payload } },
    collections: { events: { properties: { note: { default: payload } }, $ext: payload } },
    extensions: {
      validators: { check: { $definition: { language: "json", expression: payload } } },
    },
  });
  const n = normalize(doc);
  assert.deepEqual(n.collections.events.$ext, { language: "mongo", expression: payload });
  assert.deepEqual(n.collections.events.properties.note.default, payload);
  assert.deepEqual(n.components.schemas.Doc, payload);
  doc.database.language = "json";
  const changed = normalize(doc);
  assert.notDeepEqual(n.collections.events.$ext, changed.collections.events.$ext);
  assert.deepEqual(n.extensions, changed.extensions);
  assert.notEqual(n.collections.events.properties.note.default, payload);
});

test("declaration keys cannot change prototypes or rewrite opaque values", () => {
  const doc = orders({
    properties: JSON.parse(
      '{"__proto__":"int","constructor":"text","$ext":"bytea","properties":"jsonb","type":"int"}',
    ),
  });
  const fields = normalize(doc).tables.orders.properties;
  assert.equal(Object.getPrototypeOf(fields), Object.prototype);
  for (const [key, value] of Object.entries(doc.tables.orders.properties)) {
    assert(Object.hasOwn(fields, key));
    assert.deepEqual(fields[key], { type: value });
  }
  assert.equal(Object.prototype.type, undefined);
});

test("procedure returns and parameter flags expand like function signatures", () => {
  const source = revision({
    procedures: {
      apply: {
        parameters: { arg1: { type: "numeric", mode: "in", unnamed: false }, rate: "numeric" },
        parameterOrder: ["arg1", "rate"],
        returns: "bigint",
        $body: "SELECT 1",
      },
    },
  });
  const expanded = { type: "bigint", cardinality: "one" };
  assert.deepEqual(expand(source).procedures.apply.returns, expanded);
  assert.deepEqual(compact(expand(source)).procedures.apply.returns, "bigint");
  const result = normalize(source).procedures.apply;
  assert.deepEqual(result.returns, expanded);
  assert.deepEqual(result.parameters.arg1, { type: "numeric", mode: "in" });
  assert.deepEqual(result.parameters.rate, { type: "numeric", mode: "in" });
});

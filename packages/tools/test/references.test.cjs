const assert = require("node:assert/strict");
const test = require("node:test");
const fs = require("node:fs");
const path = require("node:path");
const { validateFile } = require("../src/internal/validate.cjs");
const { load } = require("../src/internal/references.cjs");

// Fixtures are written to the workspace temp folder, one directory per test.
const root = path.resolve(__dirname, "../../../temp");
function workspace(t, files) {
  fs.mkdirSync(root, { recursive: true });
  const dir = fs.mkdtempSync(path.join(root, "dbapi-ref-"));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  for (const [name, content] of Object.entries(files)) {
    const file = path.join(dir, name);
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, typeof content === "string" ? content : JSON.stringify(content));
  }
  return path.join(dir, "dbapi.json");
}
const revision = (fields) => ({ dbapi: "0.1.0", database: "postgresql", ...fields });
const customers = {
  properties: { id: { type: "bigint", primaryKey: true }, name: "text" },
  propertyOrder: ["id", "name"],
};
const orders = {
  properties: {
    id: { type: "bigint", primaryKey: true },
    buyer: {
      type: "bigint",
      foreignKeys: { orders_buyer: { references: "#/tables/customers/properties/id" } },
    },
  },
  propertyOrder: ["id", "buyer"],
};

test("$ref inserts a whole JSON or YAML file as a declaration", (t) => {
  const entry = workspace(t, {
    "dbapi.json": revision({
      tables: {
        customers: { $ref: "./tables/customers.yaml" },
        orders: { $ref: "./tables/orders.json" },
      },
    }),
    "tables/customers.yaml": "properties:\n  id: {type: bigint, primaryKey: true}\n  name: text\npropertyOrder: [id, name]\n",
    "tables/orders.json": orders,
  });
  assert.deepEqual(validateFile(entry), revision({ tables: { customers, orders } }));
});

test("$ref with a fragment inserts the value at its JSON Pointer", (t) => {
  const entry = workspace(t, {
    "dbapi.json": revision({
      tables: {
        customers: { $ref: "./catalog.json#/tables/customers" },
        orders: { $ref: "./catalog.json#/a~1b%20c" },
      },
    }),
    "catalog.json": { tables: { customers }, "a/b c": orders },
  });
  assert.deepEqual(validateFile(entry), revision({ tables: { customers, orders } }));
});

test("cross-entity pointers in entity files resolve against the entry document", (t) => {
  const files = {
    "dbapi.json": revision({
      tables: { customers: { $ref: "./tables/customers.json" }, orders: { $ref: "./tables/orders.json" } },
      views: { recent: { $ref: "./views/orders.json#/recent" } },
    }),
    "tables/customers.json": customers,
    "tables/orders.json": orders,
    "views/orders.json": {
      recent: {
        dependsOn: ["#/tables/orders"],
        $query: "SELECT id FROM orders",
        properties: { id: "bigint" },
      },
    },
  };
  assert.deepEqual(validateFile(workspace(t, files)).tables.orders, orders);
  const broken = structuredClone(orders);
  broken.properties.buyer.foreignKeys.orders_buyer.references = "#/tables/missing/properties/id";
  assert.throws(() => validateFile(workspace(t, { ...files, "tables/orders.json": broken })));
  const view = { recent: { ...files["views/orders.json"].recent, dependsOn: ["#/tables/missing"] } };
  assert.throws(() => validateFile(workspace(t, { ...files, "views/orders.json": view })));
});

test("nested directives resolve relative to the file that contains them", (t) => {
  const entry = workspace(t, {
    "dbapi.json": revision({
      tables: { customers: { $ref: "./a/index.json#/customers" }, orders: { $ref: "./a/orders.yaml" } },
    }),
    "a/index.json": { customers: { $ref: "./b/customers.json" } },
    "a/b/customers.json": { $ref: "../../c/customers.yaml" },
    "c/customers.yaml": JSON.stringify(customers),
    "a/orders.yaml": '{"$ref": "./b/orders.json"}',
    "a/b/orders.json": orders,
  });
  assert.deepEqual(validateFile(entry), revision({ tables: { customers, orders } }));
});

test("$ref directives reject siblings, same-document links, cycles and missing targets", (t) => {
  const cases = [
    [{ customers: { $ref: "./c.json", name: "x" } }, {}, /cannot have siblings/],
    [{ customers: { $ref: "#/tables/orders" } }, {}, /requires a file/],
    [{ customers: { $ref: "./a.json" } }, { "a.json": { $ref: "./a.json" } }, /Circular/],
    [{ customers: { $ref: "./a.json#/x" } }, { "a.json": { x: { $ref: "./a.json#/y" }, y: { $ref: "./a.json#/x" } } }, /Circular/],
    [{ customers: { $ref: "./a.json" } }, { "a.json": { $ref: "./b.yaml" }, "b.yaml": '{"$ref": "./a.json"}' }, /Circular/],
    [{ customers: { $ref: "./missing.json" } }, {}, /ENOENT/],
    [{ customers: { $ref: "./c.json#/missing" } }, { "c.json": customers }, /Unresolved/],
    [{ customers: { $ref: "https://example.com/c.json" } }, {}, /Expected relative file/],
  ];
  for (const [tables, files, error] of cases)
    assert.throws(
      () => validateFile(workspace(t, { "dbapi.json": revision({ tables }), ...files })),
      error,
      JSON.stringify(tables),
    );
});

test("$ref stays literal in schemas, defaults and member keys", (t) => {
  const table = {
    properties: {
      $ref: { type: "jsonb", default: { $ref: "./missing.json" } },
      include: "text",
    },
    propertyOrder: ["$ref", "include"],
  };
  const schemas = {
    Order: { $ref: "./order.schema.json" },
    Item: { $ref: "./order.schema.json#/$defs/Item" },
    Remote: { $ref: "https://example.com/order.schema.json" },
  };
  const files = {
    "dbapi.json": revision({ tables: { orders: table }, components: { schemas } }),
    "order.schema.json": { $ref: "./other.schema.json", $defs: { Item: { type: "object" } } },
  };
  const { composed } = load(workspace(t, files));
  assert.deepEqual(composed.components.schemas, schemas);
  assert.deepEqual(composed.tables, { orders: table });
  assert.deepEqual(validateFile(workspace(t, files)).components.schemas, schemas);
});

test("external component schemas must exist and be valid JSON Schema", (t) => {
  const entry = (target) =>
    workspace(t, {
      "dbapi.json": revision({ components: { schemas: { Order: { $ref: "./order.schema.json#/$defs/Order" } } } }),
      ...(target ? { "order.schema.json": { $defs: { Order: target } } } : {}),
    });
  validateFile(entry({ type: "object" }));
  assert.throws(() => validateFile(entry({ type: 1 })), /components\/schemas\/Order/);
  assert.throws(() => validateFile(entry()), /ENOENT/);
});


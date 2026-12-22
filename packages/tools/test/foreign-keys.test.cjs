const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const os = require("node:os");
const { links } = require("../src/internal/links.mjs");
const { resolve } = require("../src/internal/references.cjs");
const compiled = (d) => links(d.tables.Orders, source, (p) => resolve(d, p), d.database.type);
const { validateDocument, validateFile } = require("../src/internal/validate.cjs");
const { compact } = require("../src/internal/flags.cjs");

const source = "#/tables/Orders";
const tenant = source + "/properties/tenant";
const buyer = source + "/properties/buyer";
const target = "#/tables/Customers";
const tenantRef = target + "/properties/tenant";
const buyerRef = target + "/properties/id";
function fixture() {
  const Orders = {
    properties: { tenant: { type: "int" }, buyer: { type: "int" } },
    propertyOrder: ["buyer", "tenant"],
  };
  const Customers = {
    constraints: { primaryKey: ["tenant", "id"], unique: { by_id: ["id"], by_tenant: ["tenant"] } },
    properties: { tenant: { type: "int" }, id: { type: "int" } },
  };
  return { dbapi: "0.1.0", database: { type: "postgresql" }, tables: { Orders, Customers } };
}
test("composite membership survives normalization and property order changes", () => {
  const doc = fixture();
  const t = doc.tables.Orders;
  const options = { onDelete: "SET NULL", deleteFields: ["buyer"], deferrable: false };
  t.properties.tenant.foreignKeys = {
    customer_fk: { ...options, references: [{ tenant: tenantRef }, { buyer: buyerRef }] },
  };
  assert.equal(t.properties.buyer.foreignKeys, undefined);
  assert.deepEqual(validateDocument(doc), doc);
  assert.deepEqual(compiled(doc), [
    {
      ...options,
      name: "customer_fk",
      fields: ["tenant", "buyer"],
      targets: ["tenant", "id"],
      target,
      implicit: false,
    },
  ]);
  assert.equal(
    compact(doc).tables.Orders.properties.tenant.foreignKeys.customer_fk.deferrable,
    undefined,
  );
});
test("unnamed composites remain distinct from independent single-field references", () => {
  const doc = fixture();
  const t = doc.tables.Orders;
  t.properties.buyer.foreignKeys = {
    Customers: { references: [{ buyer: buyerRef }, { tenant: tenantRef }] },
    "Customers~2": buyerRef,
  };
  t.properties.tenant.foreignKeys = { "Customers~3": tenantRef };
  assert.equal(compiled(doc).length, 3);
  assert.deepEqual(validateDocument(doc), doc);
});
test("invalid placement, arity, mismatched targets and duplicate options are rejected", () => {
  const doc = fixture();
  doc.tables.Orders.properties.buyer.foreignKeys = {
    fk: { references: [{ buyer: buyerRef }, { tenant: tenantRef }] },
  };
  for (const change of [
    (t) => (t.constraints = { fk: { kind: "foreignKey" } }),
    (t) => (t.foreignKeys = []),
    (t) => (t.properties.buyer.foreignKeys = [{ references: buyerRef }]),
    (t, a) => (a.group = "fk"),
    (t, a) => (a.position = 1),
    (t, a) => (a.references = { table: target, fields: [buyerRef] }),
    (t, a) => (a.references = buyer),
    (t, a) => (a.references = target),
    (t, a) => (a.references = target + "/properties/missing"),
    (t, a) => (a.references = [{ buyer: tenantRef }, { tenant: buyer }]),
    (t, a) => (a.fieldOrder = [buyer, buyer]),
    (t, a) => (a.deleteFields = [tenant]),
    (t, a) => (a.initially = "deferred"),
    (t, a) => (a.references = [{ buyer: buyerRef, tenant: tenantRef }]),
    (t, a) => (a.fields = ["buyer", "tenant"]),
    (t, a) => a.references.reverse(),
  ]) {
    const invalid = structuredClone(doc);
    const t = invalid.tables.Orders;
    change(t, t.properties.buyer.foreignKeys.fk);
    assert.throws(() => validateDocument(invalid), String(change));
  }
});
test("a cross-file property pointer alone identifies the target table", (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "dbapi-fk-"));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const doc = fixture();
  const main = path.join(dir, "orders.json");
  fs.writeFileSync(path.join(dir, "customers.json"), JSON.stringify(doc));
  delete doc.tables.Customers;
  doc.tables.Orders.properties.buyer.foreignKeys = {
    Customers: { references: "./customers.json" + buyerRef },
  };
  fs.writeFileSync(main, JSON.stringify(doc));
  assert.deepEqual(validateFile(main), doc);
});
test("document validation belongs to its owner and cannot be attached to a physical constraint", () => {
  const doc = fixture();
  const validator = { $definition: { language: "sql", expression: "check_customer" }, target: buyer };
  doc.extensions = { validators: { Customer: validator } };
  const p = doc.tables.Orders.properties.buyer;
  p.document = { validation: { mode: "external", via: ["#/extensions/validators/Customer"] } };
  p.foreignKeys = { Customers: { references: buyerRef } };
  validateDocument(doc);
  validator.target = tenant;
  assert.throws(() => validateDocument(doc), /wrong validator owner/);
  validator.target = buyer;
  p.foreignKeys.Customers.validation = p.document.validation;
  assert.throws(() => validateDocument(doc));
});
test("decoded declaration keys and collisions are scoped to the source entity", () => {
  const d = fixture();
  const t = d.tables.Orders;
  const key = "a/b ~";
  d.tables[key] = d.tables.Customers;
  delete d.tables.Customers;
  const ref = "#/tables/a~1b%20~0/properties/id";
  t.properties.tenant.foreignKeys = { [key + "~3"]: ref };
  t.properties.buyer.foreignKeys = {
    [key + "~4"]: ref,
    [key]: { name: key, references: ref },
    [key + "~2"]: { name: key + "~2", references: ref },
  };
  assert.deepEqual(
    compiled(d).map((fk) => fk.name),
    [undefined, undefined, key, key + "~2"],
  );
  assert.deepEqual(validateDocument(d), d);
});
test("physical names that resemble schema members are ordinary declaration keys", () => {
  const d = fixture();
  const t = d.tables.Orders;
  const names = [
    "name",
    "properties",
    "constraints",
    "id",
    "constructor",
    "__proto__",
    "foreignKeys",
    "extension",
  ];
  t.properties.buyer.foreignKeys = Object.fromEntries(
    names.map((name) => [name, { references: buyerRef }]),
  );
  assert.deepEqual(validateDocument(d), d);
  assert.deepEqual(
    compiled(d).map((fk) => fk.name),
    names,
  );
  t.properties.buyer.foreignKeys.id.name = "overridden";
  assert.equal(compiled(d)[3].name, "overridden");
});

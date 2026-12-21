const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const os = require("node:os");
const { attachForeignKey, foreignKeys } = require("../tools/foreign-keys.mjs");
const { validateDocument, validateFile } = require("../lib/validate.cjs");
const { compact } = require("../tools/flags.cjs");

const source = "#/tables/Orders";
const tenant = source + "/properties/tenant";
const buyer = source + "/properties/buyer";
const target = "#/tables/Customers";
const tenantRef = target + "/properties/tenant";
const buyerRef = target + "/properties/id";
function fixture() {
  const Orders = {
    properties: { tenant: { type: "int" }, buyer: { type: "int" } },
    propertyOrder: [buyer, tenant],
  };
  const Customers = { properties: { tenant: { type: "int" }, id: { type: "int" } } };
  return { dbapi: "0.1.0", database: { type: "postgresql" }, tables: { Orders, Customers } };
}
test("composite membership survives normalization and property order changes", () => {
  const doc = fixture();
  const t = doc.tables.Orders;
  const options = { name: "customer_fk", onDelete: "SET NULL", deleteFields: [buyer], deferrable: false };
  attachForeignKey(t, [tenant, buyer], [tenantRef, buyerRef], options);
  assert.deepEqual(t.properties.tenant.foreignKeys[0].fieldOrder, [tenant, buyer]);
  assert.deepEqual(t.properties.buyer.foreignKeys, [{ name: options.name, references: buyerRef }]);
  assert.deepEqual(validateDocument(doc), doc);
  assert.deepEqual(foreignKeys(t, source), [{ ...options, fields: [tenant, buyer], targets: [tenantRef, buyerRef], target }]);
  assert.equal(compact(doc).tables.Orders.properties.tenant.foreignKeys[0].deferrable, undefined);
});
test("unnamed composites remain distinct from independent single-field references", () => {
  const doc = fixture();
  const t = doc.tables.Orders;
  attachForeignKey(t, [buyer, tenant], [buyerRef, tenantRef]);
  attachForeignKey(t, [buyer], [buyerRef]);
  attachForeignKey(t, [tenant], [tenantRef]);
  assert(!t.properties.buyer.foreignKeys[0].fieldOrder);
  assert.equal(foreignKeys(t, source).length, 3);
  assert.deepEqual(validateDocument(doc), doc);
});
test("invalid placement, arity, mismatched targets and duplicate options are rejected", () => {
  const doc = fixture();
  attachForeignKey(doc.tables.Orders, [buyer, tenant], [buyerRef, tenantRef], { name: "fk" });
  for (const change of [
    (t) => t.constraints = { fk: { kind: "foreignKey" } },
    (t) => t.foreignKeys = [],
    (t, a) => a.position = 1,
    (t, a) => a.references = { table: target, fields: [buyerRef] },
    (t, a) => a.references = buyer,
    (t, a) => a.references = target,
    (t, a) => a.references = target + "/properties/missing",
    (t, a) => a.references = tenantRef,
    (t, a) => a.fieldOrder = [buyer, buyer],
    (t, a) => a.deleteFields = [tenant],
    (t, a) => a.initially = "deferred",
    (t, a, b) => b.onUpdate = "CASCADE",
  ]) {
    const invalid = structuredClone(doc);
    const t = invalid.tables.Orders;
    change(t, t.properties.buyer.foreignKeys[0], t.properties.tenant.foreignKeys[0]);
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
  doc.tables.Orders.properties.buyer.foreignKeys = [{ references: "./customers.json" + buyerRef }];
  fs.writeFileSync(main, JSON.stringify(doc));
  assert.deepEqual(validateFile(main), doc);
});
test("external validation must bind to the participating property or its key", () => {
  const doc = fixture();
  const validator = { language: "sql", value: "check_customer", target: buyer };
  doc.extensions = { validators: { Customer: validator } };
  attachForeignKey(doc.tables.Orders, [buyer], [buyerRef], {
    validation: { mode: "external", via: ["#/extensions/validators/Customer"] },
  });
  assert.deepEqual(validateDocument(doc), doc);
  validator.target = tenant;
  assert.throws(() => validateDocument(doc), /wrong validator owner/);
});

const test = require("node:test");
const assert = require("node:assert/strict");
const Ajv = require("ajv/dist/2020");
const schema = require("../dbapi.schema.json");
const ajv = new Ajv({ strict: true, ownProperties: true });
ajv.compile(schema);
const rule = (name) => ajv.getSchema(schema.$id + "#/$defs/" + name);
test("distinguish a key named fields from unnamed composite metadata", () => {
  const valid = (primaryKey) => rule("constraints")({ primaryKey });
  for (const value of [
    { fields: { fields: ["id"] } },
    { orders_pk: ["id"] },
    { fields: ["tenant", "id"] },
    ["tenant", "id"],
  ])
    assert(valid(value));
  for (const value of [
    { fields: ["id"] },
    ["id"],
    ["id", "id"],
    { pk: ["#/tables/orders/properties/id"] },
    { pk: ["id"], second: ["tenant"] },
  ])
    assert(!valid(value));
});
test("foreign key shorthand, implicit targets and ordered pairs", () => {
  const valid = rule("foreignKey");
  const parent = "#/tables/parent";
  const id = parent + "/properties/id";
  const fields = ["tenant", "id"];
  const references = [{ tenant: parent + "/properties/tenant" }, { id }];
  for (const value of [
    id,
    { references },
    { references: parent, fields },
    { references: id, onDelete: "SET NULL", deleteFields: ["id"] },
  ])
    assert(valid(value));
  for (const value of [
    { references, fields },
    { references: id, fields },
    { references: [{ id }] },
    { references: id, deleteFields: ["id"] },
    { references: { table: parent, fields: [id] } },
  ])
    assert(!valid(value));
});

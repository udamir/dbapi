const assert = require("node:assert/strict");
const test = require("node:test");
const schema = require("@dbapi/jsonschema");

test("JSON Schema exports expose the same Draft 2020-12 document", () => {
  assert.equal(schema, require("@dbapi/jsonschema/schema"));
  assert.equal(schema, require("@dbapi/jsonschema/dbapi.schema.json"));
  assert.equal(schema.$schema, "https://json-schema.org/draft/2020-12/schema");
});

test("generated schema validates embedded and packaged examples in all forms", () => {
  const report = require("../tools/audit-schema.cjs").audit();
  assert.deepEqual(report.issues, []);
});

test("all YAML documents and fragments in package Markdown validate", () => {
  const report = require("../tools/audit-markdown.cjs").audit();
  assert.deepEqual(report.results.filter((r) => !r.ok), []);
  assert.ok(report.complete > 0 && report.fragments > 0);
});

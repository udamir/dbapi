const assert = require("node:assert/strict");
const fs = require("node:fs");
const test = require("node:test");
const YAML = require("yaml");

const { resolve } = require("node:path");
const read = (file) => fs.readFileSync(resolve(__dirname, "../../../examples", file), "utf8");

test("example catalog consists of 37 provider profiles with operations", () => {
  assert.equal(require.resolve("@dbapi/spec"), require.resolve("@dbapi/spec/SPEC.md"));
  const catalog = read("README.md");
  const profiles = new Set();
  for (const [, file, profile] of catalog.matchAll(/\]\(((\w+)\/schema\.dbapi\.yaml)\)/g)) {
    const doc = YAML.parse(read(file), { maxAliasCount: 0 });
    assert.equal(doc.dbapi, "0.1.0", file);
    assert.equal(doc.database.type, profile, file);
    assert.ok(Object.keys(doc.operations).length, file);
    profiles.add(profile);
  }
  assert.equal(profiles.size, 37);
});

test("PostgreSQL and ClickHouse examples match the specification verbatim", () => {
  const spec = fs.readFileSync(require.resolve("@dbapi/spec/SPEC.md"), "utf8");
  for (const profile of ["postgresql", "clickhouse"]) {
    assert.ok(spec.includes(read(profile + "/schema.dbapi.yaml").trim()), profile);
  }
});

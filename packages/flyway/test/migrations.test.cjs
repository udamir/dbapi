const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const os = require("node:os");
const { parse } = require("yaml");
const { flywaySql, fromFlyway, toFlyway, replaySql } = require("..");
const rename = "#/tables/orders/properties/memo->#/tables/orders/properties/note";
function temp(t) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "dbapi-flyway-test-"));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  return dir;
}
for (const engine of ["postgresql", "clickhouse"]) {
  const read = (key) =>
    parse(fs.readFileSync(path.join(__dirname, "fixtures", engine, key + ".dbapi.yaml"), "utf8"));
  test(engine + " catalog snapshots generate complete installs and reviewed upgrades", () => {
    const doc = read("head"),
      previous = read("v1");
    const fresh = toFlyway(doc),
      repeat = fresh.files["R__views.sql"];
    const base = fresh.files["V1__schema.sql"];
    assert.match(base, /CREATE TABLE sales.orders/);
    assert.match(repeat, /CREATE OR REPLACE VIEW sales.paid/);
    assert.match(
      base,
      engine === "postgresql" ? /AS IDENTITY/ : /CREATE MATERIALIZED VIEW sales.totals/,
    );
    assert.throws(() => toFlyway(doc, { previous }), /Review inferred rename/);
    const result = toFlyway(doc, { previous, approvals: [rename], version: "2026.1" });
    assert.match(result.files["V2026.1__upgrade.sql"], /RENAME COLUMN memo TO note/);
    assert.equal(result.files["R__views.sql"], repeat);
    assert.deepEqual(doc, read("head"));
    assert.deepEqual(previous, read("v1"));
    assert.deepEqual(toFlyway(doc, { previous: doc }).files, {});
    assert.throws(() => toFlyway(doc, { version: "../escape" }));
    assert.throws(() => toFlyway(previous, { previous: doc }));
  });
  test(
    engine + " static SQL migrates in numeric order and round-trips through generated files",
    async (t) => {
      const dir = temp(t),
        output = temp(t);
      const pg = engine === "postgresql";
      fs.writeFileSync(
        path.join(dir, "V2__create.sql"),
        pg
          ? "CREATE TABLE t(id bigint NOT NULL)"
          : "CREATE TABLE t(id UInt64) ENGINE = MergeTree ORDER BY id",
      );
      fs.writeFileSync(
        path.join(dir, "V10__add.sql"),
        pg ? "ALTER TABLE t ADD COLUMN total int" : "ALTER TABLE t ADD COLUMN total UInt32",
      );
      fs.writeFileSync(path.join(dir, "R__read.sql"), "CREATE VIEW totals AS SELECT total FROM t;");
      const options = { engine, mode: "static" };
      const { document, coverage } = await fromFlyway(dir, options);
      assert.deepEqual(document.tables.t.propertyOrder, ["id", "total"]);
      assert.equal(coverage.visibility, "static");
      assert(!document.coverage);
      const { files } = toFlyway(document);
      for (const [name, sql] of Object.entries(files))
        fs.writeFileSync(path.join(output, name), sql);
      assert.deepEqual((await fromFlyway(output, options)).document, document);
    },
  );
}
test("Flyway rejects unsupported files, duplicate canonical versions, placeholders and untrusted execution", async (t) => {
  const dir = temp(t);
  fs.writeFileSync(path.join(dir, "V01_0__a.sql"), "SELECT 1");
  const file = path.join(dir, "V1__b.sql");
  fs.writeFileSync(file, "SELECT 2");
  assert.throws(() => flywaySql(dir), /Duplicate migration/);
  fs.renameSync(file, path.join(dir, "beforeMigrate.sql"));
  assert.throws(() => flywaySql(dir), /Unsupported Flyway input/);
  fs.unlinkSync(path.join(dir, "beforeMigrate.sql"));
  fs.writeFileSync(path.join(dir, "V2__test.sql"), "SELECT ${variable}");
  assert.throws(() => flywaySql(dir), /placeholder/);
  const opts = { engine: "postgresql", namespace: "sales" };
  await assert.rejects(fromFlyway(dir, opts), /trusted/);
  await assert.rejects(replaySql("SELECT 1", opts), /trusted/);
  await assert.rejects(
    fromFlyway(dir, { ...opts, trusted: true, namespace: "a; DROP" }),
    /namespace/,
  );
  assert.throws(() => toFlyway({ dbapi: "0.1.0", database: "redis" }));
});

test("Only a single physical column permits an unambiguous implicit order", () => {
  const properties = { id: { type: "bigint", primaryKey: true } };
  const doc = {
    dbapi: "0.1.0",
    database: { type: "postgresql", defaultNamespace: "sales" },
    tables: { orders: { properties } },
  };
  assert.match(toFlyway(doc).files["V1__schema.sql"], /PRIMARY KEY \(id\)/);
  assert(!doc.tables.orders.propertyOrder);
  properties.reference = "text";
  assert.throws(() => toFlyway(doc), /propertyOrder/);
});

const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs"),
  path = require("node:path"),
  os = require("node:os");
const { spawnSync } = require("node:child_process");
const { validateFile, validateDocument } = require("../lib/validate.cjs");
const { fromSql, toSql } = require("../lib/sql.mjs");
const { flywaySql } = require("../lib/migrations.cjs");
const cli = (...args) =>
  spawnSync(process.execPath, ["bin/dbapi.cjs", ...args], { encoding: "utf8" });
const dir = (t) => {
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), "dbapi-test-"));
  t.after(() => fs.rmSync(folder, { recursive: true, force: true }));
  return folder;
};
test("all shipped declarations use the package format version", () => {
  const { version } = require("../package.json");
  const { parse } = require("yaml");
  assert.equal(require("../dbapi.schema.json").properties.dbapi.const, version);
  const files = fs.globSync(["examples/**/*.yaml", "poc/**/*.yaml", "analytics/**/*.yaml"]);
  for (const file of files) {
    const source = fs.readFileSync(file, "utf8");
    if (/^dbapi:/m.test(source)) assert.equal(parse(source).dbapi, version, file);
  }
  assert.throws(() => validateDocument({ ...fromSql("CREATE TABLE t(id int)"), dbapi: "unsupported" }));
});
test("validate complete examples including split files and migration fixtures", () => {
  const files = fs.globSync(["examples/**/*dbapi.yaml", "poc/**/*dbapi.yaml"]);
  assert(files.length > 20);
  for (const file of files) validateFile(file);
});
for (const db of ["postgresql", "clickhouse"])
  test("static round trip " + db, (t) => {
    const file = "docs/samples/" + db + ".sql",
      out = path.join(dir(t), "api.yaml");
    const doc = fromSql(fs.readFileSync(file, "utf8"), db);
    assert.deepEqual(fromSql(toSql(doc), db), doc);
    assert.equal(cli("from-sql", db, file, "-o", out).status, 0);
    assert.equal(cli("from-sql", db, file, "-o", out).status, 1);
    assert.deepEqual(validateFile(out), doc);
    assert.equal(cli("to-sql", out).stdout, toSql(doc));
  });
test("quotes, URI fragments and unsupported statements", () => {
  const doc = fromSql(
    'CREATE TABLE "a/b" ("~ a" text DEFAULT \'a;b,c\', n numeric(9,2)); -- ignored\nALTER TABLE "a/b" ADD COLUMN m int',
  );
  assert.deepEqual(fromSql(toSql(doc)), doc);
  assert.equal(doc.tables["a/b"].propertyOrder[0], "#/tables/a~1b/properties/~0%20a");
  assert.throws(() => fromSql("CREATE TABLE t(id int); DELETE FROM t"), /Statement 2/);
  assert.throws(() => fromSql("CREATE TABLE t(id int, id text)"));
  assert.throws(() => fromSql("CREATE TABLE t(id text DEFAULT 'x)"));
  assert.throws(() => toSql({ ...doc, grants: {} }), /Unsupported/);
});
test("invalid input, permission gates and non-zero exit", (t) => {
  const f = path.join(dir(t), "bad.yaml");
  fs.writeFileSync(f, "dbapi: 0.1.0\ndbapi: 0.1.0");
  const r = cli("validate", "--json", f);
  assert.equal(r.status, 1);
  assert.match(JSON.parse(r.stdout)[0].error, /unique/);
  assert.match(cli("from-liquibase", "postgresql", f).stderr, /trusted/);
  assert.match(cli("from-sql", "postgresql", f, "--namespace", "shop").stderr, /trusted/);
  const d = fromSql("CREATE TABLE t(id int)");
  for (const patch of [
    { nativeType: "int" },
    { nullable: "true" },
    { type: "#/tables/t" },
    { type: "#/enums/Missing" },
  ]) {
    const copy = structuredClone(d);
    Object.assign(copy.tables.t.properties.id, patch);
    assert.throws(() => validateDocument(copy));
  }
  assert.throws(() => validateDocument({ ...d, typo: {} }));
  d.tables.t.propertyOrder = [];
  assert.throws(() => validateDocument(d));
});
test("Flyway versions sort numerically and duplicates fail closed", (t) => {
  const folder = dir(t);
  const write = (f, s) => fs.writeFileSync(path.join(folder, f + ".sql"), s);
  write("V10__note", "ALTER TABLE t ADD COLUMN note text");
  write("V2__base", "CREATE TABLE t (id bigint)");
  write("R__read", "CREATE VIEW v AS SELECT * FROM t");
  assert.equal(fromSql(flywaySql(folder)).tables.t.properties.note.type, "text");
  write("V2_0__another", "CREATE TABLE u (id bigint)");
  assert.throws(() => flywaySql(folder), /Duplicate/);
});

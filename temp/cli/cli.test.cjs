const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs"),
  path = require("node:path"),
  os = require("node:os");
const { spawnSync } = require("node:child_process");
const { validateFile, validateDocument } = require("../../packages/tools/src/internal/validate.cjs");
const { fromSql, toSql } = require("../../packages/tools/src/internal/sql.mjs");
const { flywaySql } = require("@dbapi/flyway");
const cli = (...args) => spawnSync(process.execPath, ["temp/cli/dbapi.cjs", ...args], { encoding: "utf8" });
const dir = (t) => {
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), "dbapi-test-"));
  t.after(() => fs.rmSync(folder, { recursive: true, force: true }));
  return folder;
};
test("all shipped declarations use the package format version", () => {
  const { version } = require("../../packages/tools/package.json");
  const { parse } = require("yaml");
  assert.equal(require("@dbapi/jsonschema").properties.dbapi.const, version);
  const files = fs.globSync(["examples/**/*.yaml", "packages/flyway/test/**/*.yaml", "packages/liquibase/test/**/*.yaml"]);
  for (const file of files) {
    const source = fs.readFileSync(file, "utf8");
    if (/^dbapi:/m.test(source)) assert.equal(parse(source).dbapi, version, file);
  }
  assert.throws(() => validateDocument({ ...fromSql("CREATE TABLE t(id int)"), dbapi: "unsupported" }));
});
test("validate complete examples including split files and migration fixtures", () => {
  const files = fs.globSync(["examples/**/*dbapi.yaml", "packages/flyway/test/**/*dbapi.yaml"]);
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
  assert.equal(doc.tables["a/b"].propertyOrder[0], "~ a");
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
test("ClickHouse table layout stays editable separately from vendor clauses", () => {
  const doc = fromSql(
    "CREATE TABLE t (id UInt64, ts DateTime) ENGINE = MergeTree PARTITION BY toYYYYMM(ts) ORDER BY id TTL ts + INTERVAL 1 DAY SETTINGS index_granularity = 4096",
    "clickhouse",
  );
  const t = doc.tables.t;
  assert.equal(t.storage.$ext, "ENGINE = MergeTree");
  assert.equal(t.$ext, "SETTINGS index_granularity = 4096");
  assert.equal(t.layout.orderBy[0], "id");
  assert.deepEqual(fromSql(toSql(doc), "clickhouse"), doc);
  t.layout.orderBy[0] = "ts";
  assert.match(toSql(doc), /ORDER BY ts/);
});
test("PostgreSQL native index terms preserve the expression and operator class", () => {
  const doc = fromSql(`CREATE TABLE orders (payload jsonb, status text);
    CREATE INDEX buyer_idx ON orders USING btree (((payload #>> '{buyer,id}'::text[])) text_ops)
    WHERE status = 'paid'`);
  const idx = doc.tables.orders.indexes.buyer_idx;
  assert.equal(idx.$ext, undefined);
  assert.deepEqual(idx.$keys, ["((payload #>> '{buyer,id}'::text[])) text_ops"]);
  assert.deepEqual(fromSql(toSql(doc)), doc);
  idx.$where = "status = 'draft'";
  assert.match(toSql(doc), /text_ops\) WHERE status = 'draft';/);
});
test("SQL imports omit unknown metadata and report scope separately", () => {
  const result = cli("from-sql", "postgresql", "docs/samples/postgresql.sql", "--json");
  assert.equal(result.status, 0, result.stderr);
  const doc = JSON.parse(result.stdout);
  assert.deepEqual(doc.database, "postgresql");
  assert(!("info" in doc) && !("coverage" in doc));
  assert.deepEqual(JSON.parse(result.stderr).coverage, {
    status: "partial",
    scope: "input DDL",
    visibility: "static",
  });
  assert.throws(() => validateDocument({ ...doc, coverage: { status: "partial" } }));
  const info = { title: "Orders", version: "2.0" };
  const named = fromSql("CREATE TABLE t(id int)", "postgresql", { name: "sales", version: "17", info });
  assert.deepEqual(validateDocument(named).database, {
    type: "postgresql",
    name: "sales",
    version: "17",
  });
  assert.deepEqual(named.info, info);
});
test("SQL quotes only identifiers that need protection", () => {
  const pg = fromSql(
    'CREATE TABLE "shop"."orders" ("id" int, "MixedCase" text, "select" text, "a""b" text, "two words" text)',
  );
  const sql = toSql(pg);
  assert.match(sql, /CREATE TABLE shop.orders \(\s+id int/);
  assert.match(sql, /"MixedCase" text/);
  assert.match(sql, /"select" text/);
  assert.deepEqual(fromSql(sql), pg);
  const ch = fromSql(
    'CREATE TABLE events ("EventID" UInt64, "two words" String) ENGINE = MergeTree ORDER BY EventID',
    "clickhouse",
  );
  assert.match(toSql(ch), /EventID UInt64,\s+"two words" String/);
  assert.deepEqual(fromSql(toSql(ch), "clickhouse"), ch);
});

test("compact declarations resolve on the expanded tree and preserve opaque values", (t) => {
  const { expand, compact } = require("../../packages/tools/src/internal/compact.mjs");
  const { load } = require("../../packages/tools/src/internal/references.cjs");
  const opaque = { additionalProperties: false, properties: { foo: { type: "integer" } } };
  const doc = {
    dbapi: "0.1.0",
    database: "postgresql",
    enums: { state: ["new", "paid"] },
    components: { schemas: { Payload: opaque } },
    tables: {
      orders: {
        properties: { state: "#/enums/state", payload: { type: "jsonb", default: opaque } },
        indexes: { by_state: ["state"] },
      },
    },
  };
  const file = path.join(dir(t), "test.yaml");
  fs.writeFileSync(file, JSON.stringify(doc));
  const { lookup } = load(file);
  assert.equal(lookup("#/enums/state/enum/1"), "paid");
  assert.equal(lookup("#/tables/orders/indexes/by_state/keys/0"), "state");
  assert.throws(() => lookup("#/enums/state/1"));
  assert.deepEqual(compact(expand(doc)), doc);
  assert.deepEqual(validateFile(file), doc);
  const table = doc.tables.orders;
  table.additionalProperties = true;
  validateDocument(doc);
  table.additionalProperties = "false";
  assert.throws(() => validateDocument(doc));
  delete table.additionalProperties;
  table.shape = "closed";
  assert.throws(() => validateDocument(doc));
});
test("physical keys reserve suffixes before assigning namespace collisions", () => {
  const doc = fromSql(
    'CREATE TABLE z.t(id int); CREATE TABLE a.t(id int); CREATE TABLE b."t~2"(id int)',
  );
  assert.equal(doc.tables.t.namespace, "a");
  assert.equal(doc.tables["t~3"].name, "t");
  assert.equal(doc.tables["t~2"].name, undefined);
  assert.deepEqual(fromSql(toSql(doc)), doc);
});
test("native index terms use one ordered list with an optional language", () => {
  const doc = fromSql(
    "CREATE TABLE t(id bigint, email text); CREATE INDEX ix ON t(id, lower(email) text_ops)",
  );
  const index = doc.tables.t.indexes.ix;
  assert.deepEqual(index.$keys, ["id", "lower(email) text_ops"]);
  const sql = toSql(doc);
  index.$keys = { language: "sql", expression: index.$keys };
  validateDocument(doc);
  assert.equal(toSql(doc), sql);
  index.keys = ["id"];
  assert.throws(() => validateDocument(doc));
  assert.throws(() => toSql(doc));
});

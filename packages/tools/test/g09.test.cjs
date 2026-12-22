const { test } = require("node:test");
const assert = require("node:assert/strict");
const { DatabaseSync } = require("node:sqlite");
const { PGlite } = require("@electric-sql/pglite");
const { fromSql, toSql } = require("../src/internal/sql.mjs");
const { validateDocument } = require("../src/internal/validate.cjs");
const { resolveImplicitParents } = require("../src/internal/links.mjs");

const child = "CREATE TABLE child(x int, y int, FOREIGN KEY (x,y) REFERENCES parent);";
const parent = "CREATE TABLE parent(b int NOT NULL, a int NOT NULL, PRIMARY KEY (a,b));";
const revision = "sales@42";
const pairs = [{ x: "a" }, { y: "b" }];
const pointer = "#/tables/child/properties/x/foreignKeys/parent";
const target = "#/tables/parent";
const mapping = (doc) => doc.tables.child.properties.x.foreignKeys.parent;

// Exercise the same import and validation contract for all four profiles.
// The two managed PostgreSQL profiles use supplied DBAPI declarations only.
function checkProfile(database, fieldNames = ["x", "y"], primaryKey = ["a", "b"]) {
  const request = {
    dbapi: "0.1.0",
    database,
    tables: {
      child: {
        propertyOrder: ["x", "y"],
        properties: {
          x: {
            type: "int",
            nullable: true,
            foreignKeys: { parent: { fields: fieldNames, references: target } },
          },
          y: { type: "int", nullable: true },
        },
      },
    },
  };
  const doc = {
    dbapi: "0.1.0",
    database,
    tables: {
      parent: {
        propertyOrder: ["b", "a"],
        properties: { b: "int", a: "int" },
        constraints: { primaryKey },
      },
    },
  };
  const diagnostics = [];
  const opts = { revision, diagnostics };
  const draft = resolveImplicitParents(request, { ...opts, draft: true });
  assert.equal(mapping(draft).references, target);
  assert.equal(diagnostics[0].status, "pending");
  assert.equal(diagnostics[0].pointer, pointer);
  assert.throws(() => validateDocument(draft));
  assert.throws(() => resolveImplicitParents(request, { revision }), /Unresolved/);
  const dependency = { revision, document: doc };
  const resolve = (...dependencies) => resolveImplicitParents(request, { ...opts, dependencies });
  assert.throws(() => resolve({ ...dependency, revision: "sales@43" }), /revision mismatch/);
  assert.throws(
    () => resolve({ ...dependency, document: { ...doc, database: "other" } }),
    /provider mismatch/,
  );
  assert.throws(
    () =>
      resolve({
        ...dependency,
        document: {
          ...doc,
          database: { type: database, defaultNamespace: "elsewhere" },
        },
      }),
    /scope mismatch/,
  );
  assert.throws(() => resolve(dependency, dependency), /Ambiguous/);
  const resolved = resolve(dependency);
  validateDocument(resolved);
  assert.equal(request.tables.parent, undefined);
  assert.deepEqual(mapping(resolved), { fields: ["x", "y"], references: target });
  assert.deepEqual(diagnostics.at(-1), { revision, pointer, target, status: "resolved", pairs });
  doc.tables.parent.constraints.primaryKey = ["b", "a"];
  resolve(dependency);
  assert.deepEqual(diagnostics.at(-1).pairs, [{ x: "b" }, { y: "a" }]);
  doc.tables.parent.constraints.primaryKey = { pk: ["a"] };
  assert.throws(() => resolve(dependency), /arity/);
  assert.equal(diagnostics.at(-1).status, "invalid");
  delete doc.tables.parent.constraints.primaryKey;
  doc.tables.parent.constraints.unique = { unique_ab: ["a", "b"] };
  assert.throws(() => resolve(dependency), /Missing primary key/);
  if (database !== "sqlite") {
    doc.tables.parent.constraints.primaryKey = { pk: { fields: ["a", "b"], deferrable: true } };
    assert.throws(() => resolve(dependency), /deferrable/);
  }
  return resolved;
}

test("G09 PostgreSQL 17", async (t) => {
  const diagnostics = [];
  const options = { revision, diagnostics };
  const draft = fromSql(child, "postgresql", { ...options, draft: true });
  assert.equal(mapping(draft).references, target);
  assert.equal(diagnostics[0].status, "pending");
  assert.throws(() => toSql(draft), /Unknown foreign key target/);
  assert.throws(() => fromSql(child), /Unresolved/);
  assert.throws(
    () =>
      fromSql(child, "postgresql", {
        ...options,
        dependencies: [{ revision: "sales@41", sql: parent }],
      }),
    /revision mismatch/,
  );
  const composed = fromSql(child, "postgresql", {
    ...options,
    dependencies: [{ revision, sql: parent }],
  });
  assert.deepEqual(diagnostics.at(-1).pairs, pairs);
  assert.deepEqual(composed, fromSql(child + parent));
  assert.equal(mapping(composed).references, target);
  const sql = toSql(composed);
  assert.match(sql, /FOREIGN KEY \(x, y\) REFERENCES parent;/);
  assert.deepEqual(fromSql(sql), composed);

  const db = new PGlite();
  t.after(() => db.close());
  await db.exec(sql);
  const { rows } = await db.query(`
    SELECT src.attname AS source, dst.attname AS target
    FROM pg_constraint fk
    CROSS JOIN LATERAL unnest(fk.conkey, fk.confkey) WITH ORDINALITY AS pair(s,t,n)
    JOIN pg_attribute src ON src.attrelid=fk.conrelid AND src.attnum=pair.s
    JOIN pg_attribute dst ON dst.attrelid=fk.confrelid AND dst.attnum=pair.t
    WHERE fk.conrelid='child'::regclass AND fk.contype='f' ORDER BY pair.n`);
  assert.deepEqual(
    rows.map((row) => ({ [row.source]: row.target })),
    pairs,
  );
  checkProfile("postgresql");
  await db.exec("INSERT INTO parent VALUES (2,1); INSERT INTO child VALUES (1,2)");
  await assert.rejects(db.exec("INSERT INTO child VALUES (2,1)"), /foreign key/i);
  const version = (await db.query("SHOW server_version")).rows[0].server_version;
  assert.match(version, /^17\./);
  t.diagnostic("Embedded PostgreSQL " + version + " · pg_constraint pairs x → a, y → b");
});

test("G09 SQLite", (t) => {
  const db = new DatabaseSync(":memory:");
  t.after(() => db.close());
  db.exec("PRAGMA foreign_keys=ON;" + child + parent);
  const fks = db
    .prepare("PRAGMA foreign_key_list(child)")
    .all()
    .sort((x, y) => x.seq - y.seq);
  assert.deepEqual(
    fks.map((row) => row.to),
    [null, null],
  );
  const columns = db.prepare("PRAGMA table_info(parent)").all();
  assert.deepEqual(
    columns.map((c) => c.name),
    ["b", "a"],
  );
  const pk = columns
    .filter((c) => c.pk)
    .sort((a, b) => a.pk - b.pk)
    .map((c) => c.name);
  checkProfile(
    "sqlite",
    fks.map((row) => row.from),
    pk,
  );
  db.exec("INSERT INTO parent VALUES (2,1); INSERT INTO child VALUES (1,2)");
  assert.throws(() => db.exec("INSERT INTO child VALUES (2,1)"), /foreign key/i);
  t.diagnostic(
    "SQLite " +
      db.prepare("SELECT sqlite_version() AS v").get().v +
      " · PRAGMA pk ordinals x → a, y → b",
  );
});

test("G09 Supabase", () => {
  checkProfile("supabase");
});
test("G09 TimescaleDB", () => {
  checkProfile("timescaledb");
});

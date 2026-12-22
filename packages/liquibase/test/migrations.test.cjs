const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { parse } = require("yaml");
const { fromLiquibase, liquibaseSql, toLiquibase, BlockedMigration } = require("..");
const rename = "#/tables/orders/properties/memo->#/tables/orders/properties/note";
const obsolete = "#/tables/orders/properties/obsolete";
for (const engine of ["postgresql", "clickhouse"]) {
  const read = (n) =>
    parse(fs.readFileSync(path.join(__dirname, "versions", engine + ".v" + n + ".yaml"), "utf8"));
  test(engine + " fresh YAML changelog has stable ids and one statement per change", () => {
    const doc = read(2);
    const result = toLiquibase(doc);
    assert.deepEqual(parse(result.yaml), result.changelog);
    assert.deepEqual(toLiquibase(doc), result);
    const changes = result.changelog.databaseChangeLog.map((entry) => entry.changeSet);
    assert.equal(new Set(changes.map((c) => c.id)).size, changes.length);
    assert(changes.some((c) => /CREATE TABLE sales.orders/.test(c.changes[0].sql.sql)));
    for (const change of changes) {
      assert.equal(change.dbms, engine);
      assert.equal(change.changes.length, 1);
      assert.equal(change.changes[0].sql.splitStatements, false);
      assert.equal(change.runInTransaction, engine === "clickhouse" ? false : undefined);
    }
  });
  test(engine + " deltas require explicit rename review and inventory evidence for drops", () => {
    const doc = read(2),
      previous = read(1);
    assert.throws(
      () => toLiquibase(doc, { previous }),
      (err) => err instanceof BlockedMigration && err.blockers.some((b) => /rename/.test(b.reason)),
    );
    if (engine === "clickhouse") {
      assert.throws(
        () => toLiquibase(doc, { previous, approvals: [rename, obsolete] }),
        /inventories/,
      );
      assert.throws(
        () =>
          toLiquibase(doc, {
            previous,
            approvals: [rename],
            verifiedScopes: ["#/tables/orders/properties"],
          }),
        /Destructive/,
      );
    }
    const result = toLiquibase(doc, {
      previous,
      approvals: [rename, obsolete],
      verifiedScopes: ["#/tables/orders/properties"],
    });
    assert.match(result.yaml, /RENAME COLUMN memo TO note/);
    if (engine === "clickhouse") assert.match(result.yaml, /DROP COLUMN obsolete/);
    assert.deepEqual(toLiquibase(doc, { previous: doc }).changelog.databaseChangeLog, []);
    assert.deepEqual(previous, read(1));
    assert.deepEqual(doc, read(2));
  });
}
test("Liquibase refuses untrusted rendering and unsafe options before invoking Java", async () => {
  const file = path.join(__dirname, "migrations", "root.yaml");
  const options = { engine: "postgresql", namespace: "sales" };
  assert.throws(() => liquibaseSql(file, options), /trusted/);
  await assert.rejects(fromLiquibase(file, options), /trusted/);
  await assert.rejects(fromLiquibase(file, { ...options, trusted: true, classpath: "" }), /LB_CP/);
  await assert.rejects(
    fromLiquibase(file, { ...options, trusted: true, namespace: "bad;" }),
    /namespace/,
  );
  assert.throws(() => toLiquibase({ dbapi: "0.1.0", database: "redis" }));
});

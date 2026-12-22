const test = require("node:test");
const assert = require("node:assert/strict");
const { spawnSync } = require("node:child_process");
const fs = require("node:fs"),
  os = require("node:os"),
  path = require("node:path");
const { scenario } = require("../../packages/tools/test/fixtures/w15.cjs");
function files(t) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "discovery-"));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  return (name, value) => {
    const file = path.join(root, name);
    fs.writeFileSync(file, typeof value === "string" ? value : JSON.stringify(value));
    return file;
  };
}
const cli = (...args) =>
  spawnSync(process.execPath, ["temp/cli/dbapi.cjs", ...args, "--json"], { encoding: "utf8" });

test("CLI static DDL dependencies use a pinned revision", (t) => {
  const write = files(t);
  const parent = write("parent.sql", "CREATE TABLE parent (b int,a int, PRIMARY KEY(a,b));");
  const child = write(
    "child.sql",
    "CREATE TABLE child (x int,y int, FOREIGN KEY (x,y) REFERENCES parent);",
  );
  const run = (revision) =>
    cli("from-sql", "postgresql", child, "--revision", "r1", "--dependency", revision + "=" + parent);
  const result = run("r1");
  assert.equal(result.status, 0, result.stderr);
  assert.deepEqual(JSON.parse(result.stdout).tables.parent.constraints.primaryKey, ["a", "b"]);
  assert.equal(JSON.parse(result.stderr).diagnostics[0].status, "resolved");
  const conflict = run("r2");
  assert.equal(conflict.status, 1);
  assert.match(conflict.stderr, /revision mismatch/);
  assert.equal(conflict.stdout, "");
});

test("CLI dynamic fields distinguish partial, reviewed and conflicting evidence", (t) => {
  const write = files(t);
  const { inventory, target, catalog, approved } = scenario("dynamodb");
  const run = (...opts) =>
    cli(
      "discover-fields",
      write("inventory.json", inventory),
      target,
      write("catalog.json", catalog.value),
      "--revision",
      "r1",
      ...opts,
    );
  const partial = run();
  assert.equal(partial.status, 0, partial.stderr);
  assert.equal(JSON.parse(partial.stderr).exact, false);
  const reviewed = (revision) =>
    run("--approved", write("approved.json", approved.value), "--approved-revision", revision);
  const result = reviewed("r1");
  assert.equal(result.status, 0, result.stderr);
  assert.equal(JSON.parse(result.stderr).exact, true);
  assert.deepEqual(
    JSON.parse(result.stdout).collections.orders.properties,
    approved.value.collections.orders.properties,
  );
  const conflict = reviewed("r2");
  assert.equal(conflict.status, 1);
  assert.match(conflict.stderr, /APPROVAL_MISMATCH/);
  assert.equal(conflict.stdout, "");
});

test("CLI unique snapshots preserve names and keep origin in diagnostics", (t) => {
  const write = files(t);
  const metadata = write("catalog.json", [{ name: "a_b", fields: ["a", "b"] }]);
  const run = (...opts) => cli("discover-unique", "PostgreSQL 17", "t", "--metadata", metadata, ...opts);
  const original = run();
  assert.equal(original.status, 0, original.stderr);
  assert.equal(JSON.parse(original.stderr).complete, false);
  assert.deepEqual(JSON.parse(original.stdout).constraints.unique.a_b, {
    fields: ["a", "b"],
    name: "a_b",
  });
  const source = write("source.sql", "CREATE TABLE t(a int,b int,UNIQUE(a,b));");
  const exact = run("--source-sql", source);
  assert.equal(exact.status, 0, exact.stderr);
  assert.equal(JSON.parse(exact.stderr).diagnostics[0].origin, "generated");
  assert.equal(exact.stdout, original.stdout);
  const drift = run("--source-sql", write("stale.sql", "CREATE TABLE t(a int,b int,UNIQUE(b,a));"));
  assert.equal(drift.status, 1);
  assert.equal(drift.stdout, "");
});

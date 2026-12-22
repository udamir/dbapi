const test = require("node:test");
const assert = require("node:assert/strict");
const { discoverUnique, providers } = require("../src/internal/unique-discovery.cjs");
const { fromSql, toSql } = require("../src/internal/sql.mjs");

for (const provider of providers) {
  const upper = ["H2", "IBM Db2 LUW", "Oracle Database 21c", "Snowflake"].includes(provider);
  const key = (s) => (upper ? s.toUpperCase() : s);
  const table = key("t"),
    fields = [key("a"), key("b")],
    name = key("uq_ab");
  const read = (options) => discoverUnique({ provider, table, ...options });
  const access = provider === "Microsoft Access";
  const type = access ? "LONG" : "int";
  test("G05 " + provider, () => {
    const ddl = (named) =>
      "CREATE TABLE t(a " +
      type +
      ",b " +
      type +
      ", " +
      (named ? "CONSTRAINT uq_ab " : "") +
      "UNIQUE(a,b));";
    const source = read({ sourceSql: ddl(true) });
    assert.deepEqual(source.unique, { [name]: fields });
    assert.equal(source.diagnostics[0].origin, "authored");
    if (access) {
      assert.throws(() => read({ sourceSql: ddl(false) }), /named UNIQUE/);
    } else {
      const anonymous = read({ sourceSql: ddl(false) });
      assert.deepEqual(anonymous.unique, { [key("a_b")]: fields });
      assert.equal(anonymous.diagnostics[0].origin, "generated");
    }
    for (const named of access ? [true] : [false, true]) {
      const expected = named ? "authored" : "generated";
      const flags =
        provider === "Microsoft SQL Server"
          ? { is_system_named: !named }
          : provider === "Oracle Database 21c"
            ? { generated: named ? "USER NAME" : "GENERATED NAME" }
            : {};
      if (provider === "SQLite") {
        const { DatabaseSync } = require("node:sqlite");
        const db = new DatabaseSync(":memory:");
        try {
          db.exec(ddl(named));
          const storedSql = db.prepare("SELECT sql FROM sqlite_schema WHERE name='t'").get().sql;
          const index = db.prepare("PRAGMA index_list('t')").get();
          assert.equal(index.origin, "u");
          const cols = db
            .prepare("SELECT name FROM pragma_index_info(?) ORDER BY seqno")
            .all(index.name);
          const result = read({
            catalog: [{ name: index.name, fields: cols.map((c) => c.name) }],
            storedSql,
          });
          assert.deepEqual(result.unique, read({ sourceSql: ddl(named) }).unique);
          assert.equal(result.diagnostics[0].origin, expected);
          assert(result.complete);
        } finally {
          db.close();
        }
        continue;
      }
      const catalog = [{ name, fields, ...flags }];
      const snapshot = read({ catalog });
      assert.equal(snapshot.diagnostics[0].origin, Object.keys(flags).length ? expected : "unknown");
      assert.equal(snapshot.complete, !!Object.keys(flags).length);
      assert.deepEqual(snapshot.unique, { [provider === "DuckDB" ? "a_b" : name]: fields });
      const assisted = read({ catalog, sourceSql: ddl(named) });
      assert(assisted.complete);
      assert.equal(assisted.diagnostics[0].origin, expected);
      assert.deepEqual(assisted.unique, snapshot.unique);
      const drift = read({
        catalog: [{ ...catalog[0], fields: [...fields].reverse() }],
        sourceSql: ddl(named),
      });
      assert(!drift.complete && drift.diagnostics.some((d) => d.issue));
    }
  });

  test("G10 " + provider, () => {
    const left = [key("a_b"), key("c")],
      right = [key("a"), key("b_c")];
    const base = key("a_b_c");
    const a = access ? "CONSTRAINT uq_left " : "",
      b = access ? "CONSTRAINT uq_right " : "";
    const rules = [a + "UNIQUE(a_b,c)", b + "UNIQUE(a,b_c)"];
    const prefix = "CREATE TABLE t(a_b " + type + ",c " + type + ",a " + type + ",b_c " + type + ",";
    const run = (items) => read({ sourceSql: prefix + items.join(",") + ")" });
    const first = run(rules),
      second = run([...rules].reverse());
    assert.deepEqual(first.unique, second.unique);
    assert.deepEqual(
      first.unique,
      access ? { uq_left: left, uq_right: right } : { [base]: right, [base + "~2"]: left },
    );
    // Synthetic normalized driver events exercise the same allocator even
    // when the tested SQL grammar requires explicit names.
    const rows = [{ fields: left }, { fields: right }, { fields: left }];
    const prior = { constraints: { unique: { [base + "~6"]: right } } };
    for (let i = 0; i < 6; i++) {
      const catalog = rows.slice(i % 3).concat(rows.slice(0, i % 3));
      if (i % 2) catalog.reverse();
      const snapshot = read({ catalog, reserved: [base, base + "~2"], prior });
      assert.deepEqual(snapshot.unique, {
        [base + "~6"]: right,
        [base + "~3"]: left,
        [base + "~4"]: left,
      });
      assert(snapshot.diagnostics.some((d) => d.path.endsWith("~06")));
    }
    const explicit = run(["CONSTRAINT a_b_c UNIQUE(a,b_c)", ...rules]);
    assert.deepEqual(explicit.unique[base], { name: base, fields: right });
    if (!access) assert.deepEqual(explicit.unique[base + "~2"], right);
    if (provider === "DuckDB") {
      const catalog = [left, right].map((fields) => ({ fields, name: "t_a_b_c_key" }));
      assert.deepEqual(read({ catalog }).unique, first.unique);
    }
  });
}

test("G10 SQL importer retains prior allocation, reserves foreign keys and preserves repeated tuples", () => {
  const sql =
    "CREATE TABLE p(id int PRIMARY KEY); CREATE TABLE t(a int,b_c int,a_b int,c int, UNIQUE(a_b,c), UNIQUE(a,b_c), UNIQUE(a_b,c), CONSTRAINT a_b_c FOREIGN KEY (a) REFERENCES p(id))";
  const prior = { tables: { t: { constraints: { unique: { "a_b_c~8": ["a", "b_c"] } } } } };
  const d = fromSql(sql, "postgresql", { prior });
  assert.deepEqual(d.tables.t.constraints.unique, {
    "a_b_c~8": ["a", "b_c"],
    "a_b_c~2": ["a_b", "c"],
    "a_b_c~3": ["a_b", "c"],
  });
  assert.doesNotMatch(toSql(d), /CONSTRAINT "?a_b_c~/);
});
test("G10 canonical options and code point order survive shuffled discovery", () => {
  const read = (catalog) => discoverUnique({ provider: "PostgreSQL 17", table: "t", catalog });
  const rows = [
    { fields: ["a", "b"], options: { deferrable: true, initially: "deferred" } },
    { fields: ["a", "b"], options: { include: ["payload"] } },
    { fields: ["a", "b"], options: { initially: "deferred", deferrable: true } },
  ];
  assert.deepEqual(read(rows), read([...rows].reverse()));
  const { compareText } = require("../src/internal/unique-allocation.mjs");
  assert(compareText("\uE000", "\u{10000}") < 0);
});
test("G05 conflicting flags and ambiguous history do not authorize a match", () => {
  const provider = "Microsoft SQL Server";
  const sourceSql = "CREATE TABLE [t] ([a] int, [b] int, UNIQUE ([a],[b]))";
  const input = { provider, table: "t", sourceSql };
  const row = { name: "uq_ab", fields: ["a", "b"] };
  assert(!discoverUnique({ ...input, catalog: [{ ...row, is_system_named: 0 }] }).complete);
  assert(!discoverUnique({ ...input, catalog: [row, { ...row, name: "second" }] }).complete);
  assert.throws(() => discoverUnique({ ...input, catalog: [{ ...row, is_system_named: "false" }] }));
  assert.throws(() => discoverUnique({ ...input, table: "other" }));
  assert.throws(() => discoverUnique({ ...input, sourceSql: sourceSql + "; DROP TABLE t;" }));
});

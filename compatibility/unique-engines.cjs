// Optional embedded-engine cross-check. H2_JAR, JAVA and Python duckdb are supplied by the caller.
const { execFileSync } = require("node:child_process");
const assert = require("node:assert/strict");
const { discoverUnique } = require("../tools/unique-discovery.cjs");
const { PGlite } = require("@electric-sql/pglite");
const { H2_JAR, JAVA = "java", PYTHON = "python3" } = process.env;
assert(H2_JAR, "Set H2_JAR to an H2 jar");
const duck = (sql) =>
  JSON.parse(
    execFileSync(
      PYTHON,
      [
        "-c",
        `
import duckdb as db, json,sys
db.execute(sys.argv[1])
print(json.dumps([dict(name=n,fields=f) for n,f in db.execute("SELECT constraint_name, constraint_column_names FROM duckdb_constraints() WHERE table_name='t' AND constraint_type='UNIQUE'").fetchall()]))
`,
        sql,
      ],
      { encoding: "utf8" },
    ),
  );
function h2(sql) {
  const query =
    sql +
    "; SELECT constraint_name,column_name,ordinal_position FROM information_schema.key_column_usage WHERE table_name='T' ORDER BY constraint_name,ordinal_position;";
  const output = execFileSync(
    JAVA,
    ["-cp", H2_JAR, "org.h2.tools.Shell", "-url", "jdbc:h2:mem:retest", "-user", "sa", "-sql", query],
    { encoding: "utf8" },
  );
  assert.doesNotMatch(output, /Exception|Error:/);
  const byName = new Map();
  for (const line of output.split("\n")) {
    const [name, col, pos] = line.split("|").map((v) => v.trim());
    if (!Number(pos)) continue;
    if (!byName.has(name)) byName.set(name, []);
    const fields = byName.get(name);
    assert.equal(fields.length + 1, Number(pos));
    fields.push(col);
  }
  return [...byName.entries()].map(([name, fields]) => ({ name, fields }));
}
async function main() {
  const pg = new PGlite();
  const engines = {
    DuckDB: duck,
    H2: h2,
    "PostgreSQL 17": async (sql) => {
      await pg.exec("DROP TABLE IF EXISTS t;" + sql);
      return (
        await pg.query(
          "SELECT conname AS name, ARRAY(SELECT a.attname::text FROM unnest(c.conkey) WITH ORDINALITY AS k(num,ord) JOIN pg_attribute a ON a.attrelid=c.conrelid AND a.attnum=k.num ORDER BY k.ord) AS fields FROM pg_constraint c WHERE c.conrelid='t'::regclass AND c.contype='u'",
        )
      ).rows;
    },
  };
  try {
    for (const [provider, read] of Object.entries(engines)) {
      const table = provider === "H2" ? "T" : "t";
      const run = async (sql) => {
        const catalog = await read(sql);
        const base = { provider, table, catalog };
        const snapshot = discoverUnique(base);
        const assisted = discoverUnique({ ...base, sourceSql: sql });
        assert.equal(snapshot.complete, false, provider);
        assert.equal(assisted.complete, true, provider + JSON.stringify(assisted));
        return { catalog, snapshot, assisted };
      };
      const auto = await run("CREATE TABLE t(a int,b int,UNIQUE(a,b))");
      const name = auto.catalog[0].name;
      const named = await run("CREATE TABLE t(a int,b int,CONSTRAINT " + name + " UNIQUE(a,b))");
      assert.deepEqual(named.catalog, auto.catalog);
      for (const [x, origin] of [
        [auto, "generated"],
        [named, "authored"],
      ])
        assert(
          x.assisted.diagnostics.some((d) => d.origin === origin),
          JSON.stringify(x.assisted),
        );
      const prefix = "CREATE TABLE t(a_b int,c int,a int,b_c int,";
      const results = [];
      for (const suffix of ["UNIQUE(a_b,c), UNIQUE(a,b_c)", "UNIQUE(a,b_c), UNIQUE(a_b,c)"]) {
        const { snapshot, catalog } = await run(prefix + suffix + ")");
        assert.equal(catalog.length, 2);
        const fields = Object.values(snapshot.unique).map((d) => (Array.isArray(d) ? d : d.fields));
        assert.equal(fields.length, 2);
        results.push(fields.map((cols) => cols.join(",").toLowerCase()).sort());
      }
      assert.deepEqual(results, [
        ["a,b_c", "a_b,c"],
        ["a,b_c", "a_b,c"],
      ]);
      console.log(
        provider,
        "G05 same catalog for two different histories",
        name,
        "G10 both ordered tuples recovered",
      );
    }
  } finally {
    await pg.close();
  }
}
main().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});

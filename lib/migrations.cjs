const fs = require("node:fs"),
  path = require("node:path"),
  os = require("node:os");
const { execFileSync } = require("node:child_process");
const assert = require("node:assert/strict");

// Deliberately narrow offline subset. Reject ambiguous ordering and callbacks.
function flywaySql(dir) {
  const versions = new Map(),
    repeat = new Map();
  for (const f of fs.readdirSync(dir)) {
    const v = /^V(\d+(?:[._]\d+)*)__.+\.sql$/.exec(f);
    const r = /^R__(.+)\.sql$/.exec(f);
    assert(v || r, "Unsupported Flyway input " + f);
    const key = v
      ? v[1]
          .split(/[._]/)
          .map((s) => BigInt(s).toString())
          .join(".")
          .replace(/(?:\.0)+$/, "")
      : r[1].replaceAll("_", " ");
    const map = v ? versions : repeat;
    assert(!map.has(key), "Duplicate migration " + key);
    assert(fs.lstatSync(path.join(dir, f)).isFile(), "Expected regular file " + f);
    map.set(key, fs.readFileSync(path.join(dir, f), "utf8"));
  }
  assert(versions.size, "Expected versioned migrations");
  const sorted = [...versions.keys()].sort((a, b) => {
    const x = a.split("."),
      y = b.split(".");
    for (let i = 0; i < Math.max(x.length, y.length); i++) {
      const d = BigInt(x[i] || 0) - BigInt(y[i] || 0);
      if (d) return d > 0n ? 1 : -1;
    }
    return 0;
  });
  const sql = [
    ...sorted.map((k) => versions.get(k)),
    ...[...repeat.keys()].sort().map((k) => repeat.get(k)),
  ].join("\n;\n");
  assert(!sql.includes("${"), "Unresolved Flyway placeholder");
  return sql;
}
function liquibaseSql(engine, file, contexts) {
  assert(process.env.LB_CP, "Set LB_CP to the absolute Liquibase classpath");
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "dbapi-lb-"));
  try {
    const output = execFileSync(
      process.env.JAVA || "java",
      [
        "-cp",
        process.env.LB_CP,
        "liquibase.integration.commandline.LiquibaseCommandLine",
        "--url=offline:" + engine + "?changeLogFile=" + path.join(tmp, "changes.csv"),
        "--changelog-file=" + path.basename(file),
        "update-sql",
        ...(contexts ? ["--context-filter=" + contexts] : []),
      ],
      {
        cwd: path.dirname(path.resolve(file)),
        encoding: "utf8",
        timeout: 120000,
        maxBuffer: 32 * 1024 * 1024,
      },
    );
    const start = output.search(/^-- Changeset /m);
    assert(start >= 0, "No changesets in offline plan");
    return output.slice(start);
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
}
async function replay(engine, sql, flywayDir, namespace) {
  assert.match(namespace, /^[a-z_][a-z0-9_]*$/);
  if (flywayDir) {
    return require("../poc/flyway/sandbox.cjs").isolated(engine, async ({ flyway, query }) => {
      const run = flyway(path.resolve(flywayDir), "migrate");
      assert(run.targetSchemaVersion != null, "Expected a versioned migration");
      return require("../poc/flyway/discover.cjs").discover(
        engine,
        query,
        run.targetSchemaVersion,
        namespace,
      );
    });
  }
  return require("../poc/flyway/sandbox.cjs").isolated(engine, async ({ query, execute }) => {
    if (engine === "postgresql") await execute(sql);
    else for (const statement of require("./sql.mjs").statements(sql)) await execute(statement);
    return require("../poc/flyway/discover.cjs").discover(engine, query, "1.0.0", namespace);
  });
}
module.exports = { flywaySql, liquibaseSql, replay };

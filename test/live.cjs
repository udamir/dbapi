// Run only against the reviewed SQL and changelogs shipped here.
const assert = require("node:assert/strict");
const { spawnSync } = require("node:child_process");
const fs = require("node:fs"),
  path = require("node:path"),
  os = require("node:os");
const temp = fs.mkdtempSync(path.join(os.tmpdir(), "dbapi-roundtrip-"));
const cli = (...args) => {
  const result = spawnSync(process.execPath, ["bin/dbapi.cjs", ...args], { encoding: "utf8", timeout: 150000 });
  assert.equal(result.status, 0, result.stderr);
  if (args[0].startsWith("from-")) {
    const { coverage } = JSON.parse(result.stderr.trim().split("\n").at(-1));
    assert.equal(coverage.scope, args[args.indexOf("--namespace") + 1]);
    assert.equal(coverage.visibility, "catalogReader");
  }
  return result.stdout;
};
try {
  for (const db of ["postgresql", "clickhouse"]) {
    for (const [command, file, scope] of [
      ["from-sql", "docs/samples/" + db + ".sql", "shop"],
      ["from-liquibase", "poc/liquibase/migrations/root.yaml", "sales"],
      ["from-flyway", "poc/flyway/inputs/" + db, "sales"],
    ]) {
      const opts = ["--namespace", scope, "--trusted", "--json"];
      const input = JSON.parse(
        cli(
          command,
          db,
          file,
          ...opts,
          ...(command === "from-liquibase" ? ["--contexts", "prod"] : []),
        ),
      );
      assert(!input.coverage && !input.info && !input.database.name);
      const source = path.join(temp, "input.json"),
        target = path.join(temp, "schema.sql");
      fs.writeFileSync(source, JSON.stringify(input));
      fs.writeFileSync(target, cli("to-sql", source, "--catalog"));
      const output = JSON.parse(cli("from-sql", db, target, ...opts));
      assert.deepEqual(input, output);
      console.log(db, command, "catalog round trip passed");
    }
  }
} finally {
  fs.rmSync(temp, { recursive: true, force: true });
}

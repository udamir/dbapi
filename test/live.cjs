// Only replay the reviewed, bundled migrations. No caller-supplied paths or database URLs.
const assert = require("node:assert/strict");
const { mkdtempSync, writeFileSync, mkdirSync, rmSync, readFileSync } = require("node:fs");
const { join } = require("node:path");
const { tmpdir } = require("node:os");
const { fromFlyway, toFlyway, replaySql } = require("@dbapi/flyway");
const { fromLiquibase, toLiquibase } = require("@dbapi/liquibase");
const { normalize, validateDocument } = require("@dbapi/tools");
async function check(engine, source) {
  const dir = mkdtempSync(join(tmpdir(), "dbapi-roundtrip-"));
  const options = { engine, trusted: true, namespace: source === "sql" ? "shop" : "sales" };
  try {
    const first =
      source === "flyway"
        ? await fromFlyway("packages/flyway/test/inputs/" + engine, options)
        : source === "liquibase"
          ? await fromLiquibase("packages/liquibase/test/migrations/root.yaml", {
              ...options,
              contexts: "prod",
            })
          : await replaySql(readFileSync("docs/samples/" + engine + ".sql", "utf8"), options);
    assert.equal(first.coverage.scope, options.namespace);
    const doc = validateDocument(first.document);
    assert(!doc.coverage);
    let next;
    if (source === "liquibase") {
      const file = join(dir, "root.yaml");
      writeFileSync(file, toLiquibase(doc).yaml);
      next = await fromLiquibase(file, options);
    } else {
      const { files } = toFlyway(doc);
      if (source === "sql") next = await replaySql(Object.values(files).join("\n"), options);
      else {
        const target = join(dir, "migrations");
        mkdirSync(target);
        for (const [name, sql] of Object.entries(files)) writeFileSync(join(target, name), sql);
        next = await fromFlyway(target, options);
      }
    }
    assert.deepEqual(normalize(next.document), normalize(doc));
    console.log(engine, source, "catalog round trip passed");
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}
(async () => {
  for (const engine of ["postgresql", "clickhouse"])
    for (const source of ["sql", "flyway", "liquibase"]) {
      try {
        await check(engine, source);
      } catch (e) {
        console.error(engine, source, e);
        process.exitCode = 1;
      }
    }
})();

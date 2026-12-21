#!/usr/bin/env node
const fs = require("node:fs"),
  Y = require("yaml"),
  assert = require("node:assert/strict");
const { parseArgs } = require("node:util");
const { validateFile, validateDocument } = require("../lib/validate.cjs");
const { fromSql, toSql } = require("../lib/sql.mjs");
const { flywaySql, liquibaseSql, replay } = require("../lib/migrations.cjs");
const usage = `dbapi validate FILE... [--json]
dbapi from-sql ENGINE FILE [--name DB --version VERSION]
dbapi from-flyway ENGINE DIR
dbapi from-liquibase ENGINE CHANGELOG --trusted [--contexts prod]
dbapi to-sql FILE
ENGINE is postgresql or clickhouse. Use --namespace NAME --trusted for live catalog imports.
Use to-sql --catalog for a catalog export. Output defaults to stdout, -o creates a new file.`;
async function main() {
  const string = { type: "string" },
    flag = { type: "boolean" };
  const {
    positionals: [cmd, ...args],
    values: opts,
  } = parseArgs({
    allowPositionals: true,
    options: {
      trusted: flag,
      namespace: string,
      catalog: flag,
      json: flag,
      output: { ...string, short: "o" },
      name: string,
      version: string,
      contexts: string,
      help: flag,
    },
  });
  if (opts.help || !cmd) {
    console.log(usage);
    return;
  }
  let text;
  if (cmd === "validate") {
    assert(args.length, usage);
    const results = args.map((file) => {
      try {
        validateFile(file);
        return { file, valid: true };
      } catch (e) {
        process.exitCode = 1;
        return { file, valid: false, error: e.message };
      }
    });
    text = opts.json
      ? JSON.stringify(results, null, 2)
      : results.map((r) => r.file + " · " + (r.error || "valid")).join("\n");
  } else if (cmd === "to-sql") {
    assert(args.length === 1, usage);
    const d = validateFile(args[0]);
    if (opts.catalog) {
      const result = require("../poc/flyway/generate.cjs").generate(d);
      if (result.reviews.length) console.error(JSON.stringify(result.reviews));
      text = Object.values(result.files).join("\n");
    } else text = toSql(d);
  } else {
    const [engine, file] = args;
    assert(
      ["from-sql", "from-flyway", "from-liquibase"].includes(cmd) &&
        args.length === 2 &&
        ["postgresql", "clickhouse"].includes(engine),
      usage,
    );
    assert(
      opts.trusted || !(opts.namespace || cmd === "from-liquibase"),
      "Executing migration tools requires --trusted",
    );
    const sql =
      cmd === "from-liquibase"
        ? liquibaseSql(engine, file, opts.contexts)
        : cmd === "from-sql"
          ? fs.readFileSync(file, "utf8")
          : opts.namespace
            ? ""
            : flywaySql(file);
    let doc;
    if (opts.namespace) {
      const result = await replay(
        engine,
        sql,
        cmd === "from-flyway" ? file : undefined,
        opts.namespace,
      );
      doc = result.doc;
      assert(Object.keys(doc.tables || {}).length, "No tables in " + opts.namespace);
      delete doc.info;
      if (opts.name) doc.database.name = opts.name;
      else delete doc.database.name; // The disposable replay database is not the source.
      console.error(JSON.stringify({ coverage: result.coverage, warnings: result.warnings }));
    } else {
      doc = fromSql(sql, engine, opts);
      const coverage = { status: "partial", scope: "input DDL", visibility: "static" };
      console.error(JSON.stringify({ coverage, warnings: [] }));
    }
    validateDocument(doc);
    text = opts.json
      ? JSON.stringify(doc, null, 2)
      : Y.stringify(doc, { lineWidth: 110, aliasDuplicateObjects: false });
  }
  if (!text.endsWith("\n")) text += "\n";
  if (opts.output) fs.writeFileSync(opts.output, text, { flag: "wx" });
  else process.stdout.write(text);
}
main().catch((e) => {
  console.error(e.message);
  process.exitCode = 1;
});

#!/usr/bin/env node
const fs = require("node:fs"),
  Y = require("yaml"),
  assert = require("node:assert/strict");
const { parseArgs } = require("node:util");
const { validateFile, validateDocument } = require("../../packages/tools/src/internal/validate.cjs");
const { fromSql, toSql } = require("../../packages/tools/src/internal/sql.mjs");
const { flywaySql, fromFlyway, replaySql } = require("@dbapi/flyway");
const { liquibaseSql } = require("@dbapi/liquibase");
const usage = `dbapi validate FILE... [--json]
dbapi from-native PROVIDER FILE [--json]
dbapi to-native FILE
dbapi normalize FILE [--json]
PROVIDER is postgresql, clickhouse or redis.
dbapi from-sql ENGINE FILE [--name DB --version VERSION] [--revision REV --dependency REV=FILE] [--prior DBAPI]
dbapi discover-fields INVENTORY TARGET METADATA --revision REV [--approved DBAPI --approved-revision REV]
dbapi discover-unique PROVIDER TABLE [--metadata FILE] [--source-sql FILE] [--stored-sql FILE] [--prior DBAPI]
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
      revision: string,
      dependency: { ...string, multiple: true },
      approved: string,
      "approved-revision": string,
      metadata: string,
      "source-sql": string,
      "stored-sql": string,
      prior: string,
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
  const fileText = file => fs.readFileSync(file, "utf8");
  const metadata = file => Y.parse(fileText(file), { maxAliasCount: 0 });
  const render = value => opts.json
    ? JSON.stringify(value, null, 2)
    : Y.stringify(value, { lineWidth: 110, aliasDuplicateObjects: false });
  if (opts.dependency || (opts.revision && cmd !== "discover-fields") || (opts.prior && cmd !== "discover-unique"))
    assert(cmd === "from-sql" && !opts.namespace, "Dependencies and prior allocation require static from-sql");
  if (opts.approved || opts["approved-revision"])
    assert(cmd === "discover-fields" && opts.approved && opts["approved-revision"], "Pair --approved with --approved-revision on discover-fields");
  if (opts.metadata || opts["source-sql"] || opts["stored-sql"])
    assert(cmd === "discover-unique", "Unique evidence requires discover-unique");
  let text;
  if (["from-native", "to-native", "normalize"].includes(cmd)) {
    const converter = require("@dbapi/tools");
    assert(args.length === (cmd === "from-native" ? 2 : 1), usage);
    for (const key of Object.keys(opts)) {
      assert(key === "output" || (key === "json" && cmd !== "to-native"), "Unexpected option --" + key);
    }
    if (cmd === "from-native") {
      text = render(converter.fromNative(args[0], fileText(args[1])));
    } else {
      const doc = validateFile(args[0]);
      if (cmd === "to-native") text = converter.toNative(doc);
      else {
        const full = converter.normalize(doc);
        text = render(full);
      }
    }
  } else if (cmd === "discover-fields") {
    const [file, target, response] = args;
    assert(args.length === 3 && opts.revision?.trim(), usage);
    const { discoverDynamic, sources } = require("../../packages/tools/src/internal/dynamic-discovery.cjs");
    const inventory = validateFile(file);
    const provider = typeof inventory.database === "string" ? inventory.database : inventory.database.type;
    const records = [{
      target, kind: "catalog", source: sources[provider],
      revision: opts.revision, value: metadata(response)
    }];
    if (opts.approved) records.push({
      target, kind: "approved", source: opts.approved,
      revision: opts["approved-revision"], value: validateFile(opts.approved)
    });
    const { document, ...report } = discoverDynamic(inventory, records);
    console.error(JSON.stringify(report));
    if (!document) { process.exitCode = 1; return; }
    text = render(document);
  } else if (cmd === "discover-unique") {
    const [provider, table] = args;
    assert(args.length === 2, usage);
    const { discoverUnique } = require("../../packages/tools/src/internal/unique-discovery.cjs");
    const baseline = opts.prior ? validateFile(opts.prior) : undefined;
    const prior = baseline?.tables?.[table];
    if (baseline) {
      assert(prior && Object.hasOwn(baseline.tables, table), "Prior document must contain the selected table");
      const namespace = prior.namespace ?? baseline.database.defaultNamespace;
      if (namespace) assert.equal(namespace, opts.namespace, "Prior namespace mismatch");
    }
    const { unique, properties, ...report } = discoverUnique({
      provider, table, prior, namespace: opts.namespace,
      catalog: opts.metadata ? metadata(opts.metadata) : undefined,
      sourceSql: opts["source-sql"] ? fileText(opts["source-sql"]) : undefined,
      storedSql: opts["stored-sql"] ? fileText(opts["stored-sql"]) : undefined,
    });
    console.error(JSON.stringify(report));
    if (report.diagnostics.some(item => item.issue)) { process.exitCode = 1; return; }
    text = render({
      ...(Object.keys(unique).length ? { constraints: { unique } } : {}),
      ...(Object.keys(properties).length ? { properties } : {}),
    });
  } else if (cmd === "validate") {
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
      const result = require("../../packages/flyway/src/internal/generate.cjs").generate(d);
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
        ? liquibaseSql(file, {engine, trusted:opts.trusted, contexts:opts.contexts})
        : cmd === "from-sql"
          ? fs.readFileSync(file, "utf8")
          : opts.namespace
            ? ""
            : flywaySql(file);
    let doc;
    if (opts.namespace) {
      const options = {engine, trusted: opts.trusted, namespace: opts.namespace};
      const {document, diagnostics, coverage} = cmd === "from-flyway"
        ? await fromFlyway(file,options) : await replaySql(sql,options);
      const result = {doc:document,warnings:diagnostics,coverage};
      doc = result.doc;
      assert(Object.keys(doc.tables || {}).length, "No tables in " + opts.namespace);
      delete doc.info;
      if (opts.name) doc.database.name = opts.name;
      else delete doc.database.name; // The disposable replay database is not the source.
      console.error(JSON.stringify({ coverage: result.coverage, warnings: result.warnings }));
    } else {
      const dependencies = (opts.dependency ?? []).map(input => {
        const split = input.indexOf("=");
        assert(split > 0 && split < input.length - 1, "Expected --dependency REVISION=FILE");
        return {revision: input.slice(0, split), sql: fileText(input.slice(split + 1))};
      });
      const diagnostics = [];
      const prior = opts.prior ? validateFile(opts.prior) : undefined;
      if (prior) assert.equal(prior.database.type ?? prior.database,engine,"Prior database type mismatch");
      doc = fromSql(sql, engine, {...opts, prior, dependencies, diagnostics});
      const coverage = { status: "partial", scope: "input DDL", visibility: "static" };
      console.error(JSON.stringify({ coverage, warnings: [], ...(diagnostics.length ? {diagnostics} : {}) }));
    }
    validateDocument(doc);
    text = render(doc);
  }
  if (cmd !== "to-native" && !text.endsWith("\n")) text += "\n";
  if (opts.output) fs.writeFileSync(opts.output, text, { flag: "wx" });
  else process.stdout.write(text);
}
main().catch((e) => {
  console.error(e.name === "ConversionError" ? e.code + " " + e.message : e.message);
  process.exitCode = 1;
});

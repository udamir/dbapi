// Audit fenced YAML examples against the generated schema. Complete documents
// also run the semantic validator. Fragments never fetch or fabricate targets.
const fs = require("node:fs");
const path = require("node:path");
const YAML = require("yaml");
const Ajv = require("ajv/dist/2020");
const { validateDocument } = require("../lib/validate.cjs");
const schema = require("../dbapi.schema.json");
const base = path.resolve(__dirname, "..");
const own = (o, k) => Object.hasOwn(o, k);
const files = () =>
  fs
    .globSync(
      [
        "README.md",
        "SPEC.md",
        "docs/**/*.md",
        "compatibility/simplification/**/*.md",
        "analytics/**/*.md",
        "poc/**/*.md",
      ],
      { cwd: base, exclude: ["**/node_modules/**", "**/.vitepress/**"] },
    )
    .sort();

// Root snippets omit dbapi and database. A materialized view excerpt can
// isolate its refresh and storage settings without showing the SELECT.
function context(value) {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  if (own(value, "dbapi")) return "document";
  if (Object.keys(value).some((k) => own(schema.properties, k))) return "root fragment";
  if (own(value, "$query")) return "views";
  if (own(value, "materialization") || own(value, "refresh")) return "view storage fragment";
  if (own(value, "returns")) return "functions";
  if (own(value, "parameters")) return "procedures";
  if (own(value, "command")) return "operations";
  if (own(value, "keys") || own(value, "$keys")) return "index";
  if (own(value, "foreignKeys")) return "property";
  if (["properties", "indexes", "constraints"].some((k) => own(value, k))) return "tables";
  return null;
}

function audit() {
  const ajv = new Ajv({ strict: true, allErrors: true });
  const key = schema.$id ?? "urn:dbapi:markdown";
  ajv.addSchema(schema, key);
  const fragment = ajv.compile({
    type: "object",
    additionalProperties: false,
    properties: Object.fromEntries(
      Object.keys(schema.properties).map((k) => [k, { $ref: key + "#/properties/" + k }]),
    ),
  });
  const storage = ajv.compile({
    type: "object",
    additionalProperties: false,
    properties: {
      refresh: { $ref: key + "#/$defs/refresh" },
      storage: { $ref: key + "#/$defs/materializedStorage" },
      materialization: { $ref: key + "#/$defs/materialization" },
    },
    dependentSchemas: { materialization: { properties: { refresh: false, storage: false } } },
  });
  const results = [];
  const sources = files();
  for (const file of sources) {
    const text = fs.readFileSync(path.join(base, file), "utf8");
    for (const match of text.matchAll(
      /^ {0,3}(`{3,}|~{3,})(?:yml|yaml)\b[^\n]*\n([\s\S]*?)^ {0,3}\1[ \t]*\r?$/gim,
    )) {
      const row = {
        file,
        line: text.slice(0, match.index).split("\n").length,
        context: "parse",
        ok: false,
      };
      results.push(row);
      try {
        const data = YAML.parse(match[2], { maxAliasCount: 0, uniqueKeys: true });
        const name = (row.context = context(data) ?? "unclassified");
        const check =
          name === "document"
            ? ajv.getSchema(key)
            : name === "root fragment"
              ? fragment
              : name === "view storage fragment"
                ? storage
                : ajv.getSchema(key + "#/$defs/" + name);
        if (!check) throw Error("Missing schema context for " + name);
        if (!check(data)) throw Error(ajv.errorsText(check.errors, { separator: " | " }).slice(0, 1200));
        if (name === "document") validateDocument(data);
        row.ok = true;
      } catch (error) {
        row.error = error.message;
      }
    }
  }
  const complete = results.filter((r) => r.context === "document").length;
  const failed = results.filter((r) => !r.ok).length;
  return {
    files: sources.length,
    blocks: results.length,
    complete,
    fragments: results.length - complete,
    failed,
    results,
  };
}
module.exports = { audit };
if (require.main === module) {
  const report = audit();
  if (process.argv.includes("--json")) console.log(JSON.stringify(report, null, 2));
  else {
    for (const file of new Set(report.results.map((r) => r.file))) {
      const all = report.results.filter((r) => r.file === file);
      const n = all.filter((r) => r.context === "document").length;
      console.log(file, n, "documents,", all.length - n, "fragments");
    }
    for (const r of report.results.filter((r) => !r.ok))
      console.error(r.file + ":" + r.line, r.context, r.error);
    console.log(
      report.blocks,
      "YAML examples across",
      report.files,
      "Markdown files scanned,",
      report.complete,
      "complete,",
      report.fragments,
      "fragments,",
      report.failed,
      "failed",
    );
  }
  if (!report.blocks || report.failed) process.exitCode = 1;
}

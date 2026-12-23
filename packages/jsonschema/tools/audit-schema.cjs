// Check the public schema without invoking an importer or regenerating fixtures.
const fs = require("node:fs"),
  path = require("node:path"),
  assert = require("node:assert/strict");
const YAML = require("yaml"),
  Ajv = require("ajv/dist/2020");
const { validateFile, validateDocument } = require("../../tools/src/internal/validate.cjs");
const { load } = require("../../tools/src/internal/references.cjs");
const { expand, compact } = require("../../tools/src/internal/compact.mjs");
const schema = require("../dbapi.schema.json");
const base = path.resolve(__dirname, "../../..");
const escape = (k) => k.replaceAll("~", "~0").replaceAll("/", "~1");
function audit() {
  const ajv = new Ajv({ strict: true, allErrors: true, ownProperties: true });
  assert.deepEqual(
    schema,
    JSON.parse(JSON.stringify(require("./schema.cjs"))),
    "Regenerate dbapi.schema.json",
  );
  const check = ajv.compile(schema);
  const report = {
    documents: [],
    included: [],
    examples: 0,
    locations: 0,
    definitions: Object.keys(schema.$defs).length,
    issues: [],
  };
  const fail = (where, e) => report.issues.push({ where, error: e.message ?? String(e) });
  function verify(where, data, validator = check) {
    if (!validator(data))
      fail(where, ajv.errorsText(validator.errors, { separator: " | " }).slice(0, 1200));
  }
  for (const file of fs.globSync("examples/**/*.{yaml,json}", { cwd: base }).sort()) {
    const absolute = path.join(base, file);
    const source = fs.readFileSync(absolute, "utf8");
    try {
      const raw = YAML.parse(source, { uniqueKeys: true, maxAliasCount: 0 });
      if (!raw?.dbapi) {
        // Split files hold one declaration, a map of declarations or shared components.
        const key = file.match(/\/(operations|tables)\//)?.[1] ?? "components";
        const validator = ajv.getSchema(schema.$id + "#/$defs/" + key);
        report.included.push(file);
        if (key === "components") verify(file, raw.components, validator);
        else if (file.endsWith(".json") && key === "operations")
          for (const [name, value] of Object.entries(raw)) verify(file + "#/" + name, value, validator);
        else verify(file, raw, validator);
        continue;
      }
      report.documents.push(file);
      verify(file, raw);
      const { composed, document } = load(absolute);
      verify(file + " composed", composed);
      verify(file + " expanded", document);
      verify(file + " compact", compact(document));
      validateFile(absolute);
      assert.deepEqual(compact(expand(compact(document))), compact(document));
    } catch (e) {
      fail(file, e);
    }
  }
  function annotations(s, p) {
    const target = s.$ref ? schema.$defs[s.$ref.split("/").at(-1)] : s;
    if (!target?.description?.trim() || !target?.examples?.length)
      fail(p, "Missing public description or examples");
  }
  for (const [k, v] of Object.entries(schema.$defs)) annotations(v, "#/$defs/" + k);
  function visit(s, p) {
    if (!s || typeof s !== "object") return;
    // Conditional guards and negations constrain fields declared elsewhere.
    if (s.additionalProperties !== undefined && !/\/(?:dependentSchemas|not|if|then|else)(?:\/|$)/.test(p))
      for (const [k, v] of Object.entries(s.properties ?? {}))
        annotations(v, p + "/properties/" + escape(k));
    if (Array.isArray(s.examples)) {
      report.locations++;
      for (const [i, v] of s.examples.entries()) {
        report.examples++;
        const at = p + "/examples/" + i;
        try {
          verify(at, v, ajv.getSchema(schema.$id + p));
          if (p === "#") validateDocument(v);
        } catch (e) {
          fail(at, e);
        }
      }
    }
    for (const keyword of ["properties", "$defs", "dependentSchemas", "patternProperties"])
      for (const [k, v] of Object.entries(s[keyword] ?? {}))
        visit(v, p + "/" + keyword + "/" + escape(k));
    for (const keyword of ["anyOf", "oneOf", "allOf", "prefixItems"])
      for (const [i, v] of (s[keyword] ?? []).entries()) visit(v, p + "/" + keyword + "/" + i);
    for (const keyword of [
      "not",
      "if",
      "then",
      "else",
      "additionalProperties",
      "items",
      "propertyNames",
      "contains",
    ])
      visit(s[keyword], p + "/" + keyword);
  }
  visit(schema, "#");
  assert(report.documents.length === 38 && report.included.length === 5 && report.examples > 0);
  return report;
}
module.exports = { audit };
if (require.main === module) {
  const r = audit();
  if (process.argv.includes("--json")) console.log(JSON.stringify(r, null, 2));
  else {
    console.log(
      r.documents.length,
      "documents in source, composed, expanded and compact form,",
      r.included.length,
      "split files,",
      r.examples,
      "examples in",
      r.locations,
      "locations,",
      r.definitions,
      "definitions,",
      r.issues.length,
      "issues",
    );
    for (const e of r.issues) console.error(e.where, e.error);
  }
  if (r.issues.length) process.exitCode = 1;
}

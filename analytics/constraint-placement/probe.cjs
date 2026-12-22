// Exercise the authoring syntax, public paths and both SQL generation modes.
const fs = require("node:fs"),
  path = require("node:path"),
  Y = require("yaml"),
  assert = require("node:assert/strict");
const { escape, resolve } = require("../../tools/references.cjs");
const { generate } = require("../../poc/flyway/generate.cjs");
process.chdir(path.join(__dirname, "../.."));
const read = (f) => fs.readFileSync(f, "utf8");
const { validateFile, validateDocument } = require("../../lib/validate.cjs");
const { constraintList } = require("../../tools/format.mjs");
const { links } = require("../../tools/links.mjs");
const counts = {};
function run(file) {
  const raw = validateFile(file);
  const doc = require('../../tools/compact.mjs').expand(raw);
  const rows = (counts[file.includes("/results/") ? "flyway" : "examples"] ??= {
    total: 0,
    direct: 0,
    owner: 0,
    via: 0,
  });
  for (const group of ["tables", "collections", "foreignTables", "nodeTypes", "edgeTypes"]) {
    for (const [k, t] of Object.entries(doc[group] || {})) {
      const path = "#/" + group + "/" + escape(k);
      for (const fk of links(t, path, (p) => resolve(doc, p), doc.database.type)) {
        rows.total++;
        rows.direct++;
        assert.equal(fk.fields.length, fk.targets.length);
        assert(t.properties[fk.fields[0]].foreignKeys);
      }
      for (const [name, kind, c] of constraintList(t)) {
        rows.total++;
        if (name || !c.fields || c.fields.length > 1) rows.owner++;
        else rows.direct++;
        for (const n of c.fields ?? [])
          assert.equal(resolve(doc, path + "/properties/" + escape(n)), t.properties[n]);
      }
      for (const p of Object.values(t.properties ?? {})) {
        for (const ref of p.document?.validation?.via ?? []) {
          assert(resolve(doc, ref));
          rows.via++;
        }
      }
    }
  }
  const authored = Y.parse(Y.stringify(doc));
  assert.deepEqual(authored, doc, file);
  if (file.includes("/results/")) {
    validateDocument(authored);
    for (const [a, b] of [
      [doc, raw],
      [raw, authored],
    ])
      assert.deepEqual(generate(a, b).files, {});
  }
  return authored;
}
const files = fs.readdirSync("examples", { recursive: true }).filter((f) => f.endsWith(".dbapi.yaml"));
for (const f of files) run("examples/" + f);
let sql = 0;
for (const db of ["postgresql", "clickhouse"]) {
  const dir = "poc/flyway/results/" + db + "/";
  const head = run(dir + "head.dbapi.yaml"),
    v1 = run(dir + "v1.dbapi.yaml");
  for (const mode of ["fresh", "upgrade"]) {
    const { files } = generate(head, mode === "fresh" ? undefined : v1, [
      "#/tables/orders/properties/memo->#/tables/orders/properties/note",
    ]);
    assert.deepEqual(Object.keys(files).sort(), fs.readdirSync(dir + mode).sort());
    for (const [name, text] of Object.entries(files)) {
      assert.equal(read(dir + mode + "/" + name), text);
      sql++;
    }
  }
}
const invalid = {
  dbapi: "0.1.0",
  database: { type: "postgresql" },
  tables: { T: { properties: { a: { type: "int" }, b: { type: "int" } } } },
};
for (const c of [
  { kind: "unique", fields: ["a", "b"] },
  { kind: "check", expression: "a < b" },
  { kind: "foreignKey" },
]) {
  invalid.tables.T.constraints = { invalid: c };
  assert.throws(() => validateDocument(invalid));
}
console.log({ examples: files.length, counts, sql });

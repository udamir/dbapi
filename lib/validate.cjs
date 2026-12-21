const assert = require("node:assert/strict");
const Ajv = require("ajv/dist/2020");
const { load, escape, resolve, normalizeConstraints } = require("../tools/references.cjs");
const { foreignKeys } = require("../tools/foreign-keys.mjs");
const { inspect } = require("../tools/native.cjs");
const { checkType } = require("../tools/vendor-types.cjs");
const { compact } = require("../tools/flags.cjs");
const { sqliteKey } = require("../tools/profile.cjs");
const { pointers } = require("../tools/discovery.cjs");
const ajv = new Ajv({ allErrors: true, ownProperties: true });
const check = ajv.compile(require("../dbapi.schema.json"));
const entries = (x) => Object.entries(x || {});
function validate(doc, lookup = (p) => resolve(doc, p)) {
  if (!check(doc)) throw Error(ajv.errorsText(check.errors, { separator: "\n", dataVar: "#" }));
  inspect(doc, { lookup });
  compact(doc);
  pointers(doc, lookup);
  for (const [name, schema] of entries(doc.components?.schemas)) {
    if (schema?.$schema && !schema.$schema.includes("2020-12")) continue;
    assert(
      ajv.validateSchema(schema),
      "#/components/schemas/" + escape(name) + " " + ajv.errorsText(ajv.errors),
    );
  }
  const ids = new Set();
  function walk(node, path) {
    if (!node || typeof node !== "object") return;
    if (node.order && node.values && path.startsWith("#/enums/")) {
      assert.deepEqual(
        [...node.order].sort(),
        Object.keys(node.values)
          .map((key) => path + "/values/" + escape(key))
          .sort(),
        path + " invalid enum order",
      );
    }
    if (typeof node.id === "string") {
      assert(node.id.trim() && !ids.has(node.id), path + " duplicate or empty id " + node.id);
      ids.add(node.id);
    }
    if (node.propertyOrder) {
      const expected = Object.keys(node.properties || {}).map(
        (k) => path + "/properties/" + escape(k),
      );
      assert.deepEqual(
        [...node.propertyOrder].sort(),
        expected.sort(),
        path + " invalid propertyOrder",
      );
    }
    for (const [name, p] of entries(node.properties)) {
      if (Object.hasOwn(p, "foreignKeys"))
        assert(/^#\/(tables|foreignTables|collections|nodeTypes|edgeTypes)\/[^/]+$/.test(path),
          path + " foreignKeys must be on direct properties");
      try {
        checkType(p, lookup);
      } catch (e) {
        throw Error(path + "/properties/" + escape(name) + " " + e.message);
      }
    }
    for (const [name, index] of entries(node.indexes)) {
      if (!Array.isArray(index.keys)) continue;
      for (const term of index.keys)
        if (term.field !== undefined) {
          assert(
            typeof term.field === "string" && term.field.startsWith(path + "/properties/"),
            path + "/indexes/" + escape(name) + " invalid field",
          );
          lookup(term.field);
        }
    }
    for (const [name, c] of entries(node.constraints)) {
      const at = path + "/constraints/" + escape(name);
      if (["primaryKey", "unique", "notNull"].includes(c.kind))
        assert(c.fields?.length, at + " missing fields");
      if (c.kind === "check")
        assert(
          typeof c.expression === "string" && c.expression.trim(),
          at + " missing check expression",
        );
      if (c.kind === "notNull") assert.equal(c.fields.length, 1, at + " expected one field");
      if (c.initially !== undefined)
        assert(
          c.deferrable === true && ["deferred", "immediate"].includes(c.initially),
          at + " invalid deferral",
        );
      for (const p of c.fields || []) {
        assert(p.startsWith(path + "/properties/"), at + " foreign property " + p);
        const field = lookup(p);
        assert(
          Object.values(node.properties || {}).includes(field),
          at + " expected direct property",
        );
        if (c.kind === "notNull" || (c.kind === "primaryKey" && !sqliteKey(doc, node, field)))
          assert(!field.nullable, at + " nullable field " + p);
      }
    }
    if (/^#\/(tables|foreignTables|collections|nodeTypes|edgeTypes)\/[^/]+$/.test(path)) {
      for (const fk of foreignKeys(node, path)) {
        const owner = lookup(fk.target);
        for (const target of fk.targets)
          assert(Object.values(owner.properties ?? {}).includes(lookup(target)), target + " expected direct property");
      }
    }
    for (const [k, v] of entries(node)) {
      if (
        [
          "literal",
          "extension",
          "statement",
          "query",
          "body",
          "value",
          "comment",
          "description",
          "schema",
          "expression",
          "schemas",
        ].includes(k)
      )
        continue;
      if (k === "foreignKeys") {
        for (const [key, mapping] of entries(v)) walk(mapping, path + "/foreignKeys/" + escape(key));
        continue;
      }
      if (typeof v === "string" && /^[^#\s]*#\//.test(v) && !v.startsWith("#/runtime/")) lookup(v);
      else if (typeof v === "object") walk(v, path + "/" + escape(k));
    }
  }
  for (const [k, map] of entries(doc))
    if (!["components", "info", "database", "dbapi"].includes(k))
      for (const [name, value] of entries(map)) walk(value, "#/" + escape(k) + "/" + escape(name));
  return doc;
}
function validateFile(file, workspace) {
  const { document, lookup } = load(file, workspace);
  return validate(document, lookup);
}
module.exports = { validateFile, validateDocument: (doc) => validate(normalizeConstraints(doc)) };

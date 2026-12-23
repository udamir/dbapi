const assert = require("node:assert/strict");
const Ajv = require("ajv/dist/2020");
const { load, escape, resolve } = require("./references.cjs");
const { links } = require("./links.mjs");
const { constraintList } = require("./format.mjs");
const { checkType } = require("./vendor-types.cjs");
const { compact } = require("./flags.cjs");
const { sqliteKey } = require("./profile.cjs");
const { pointers } = require("./discovery.cjs");
const ajv = new Ajv({ allErrors: true, ownProperties: true });
const check = ajv.compile(require("@dbapi/jsonschema"));
const entries = (x) => Object.entries(x || {});
function validateStructure(doc) {
  if (!check(doc)) throw Error(ajv.errorsText(check.errors, { separator: "\n", dataVar: "#" }));
}
function validate(doc, files) {
  const lookup = files ?? ((p) => resolve(doc, p));
  validateStructure(doc);
  require("./native.cjs").inspect(doc, { lookup });
  compact(doc);
  pointers(doc, lookup);
  for (const [name, schema] of entries(doc.components?.schemas)) {
    const at = "#/components/schemas/" + escape(name);
    // Check the target of a relative external $ref at the schema root when files are available.
    const external =
      files && typeof schema?.$ref === "string" && !/^#|^[a-z][a-z0-9+.-]*:/i.test(schema.$ref)
        ? lookup(schema.$ref)
        : undefined;
    for (const s of external === undefined ? [schema] : [schema, external]) {
      if (s?.$schema && !s.$schema.includes("2020-12")) continue;
      assert(ajv.validateSchema(s), at + " " + ajv.errorsText(ajv.errors));
    }
  }
  const ids = new Set();
  function walk(node, path) {
    if (!node || typeof node !== "object") return;
    if (Array.isArray(node)) {
      node.forEach((v, i) => walk(v, path + "/" + i));
      return;
    }
    const at = (msg) => path + " " + msg;
    if (typeof node.id === "string") {
      assert(node.id.trim() && !ids.has(node.id), at("duplicate id " + node.id));
      ids.add(node.id);
    }
    for (const key of ["extension", "extensions", "native", "options"])
      assert(!Object.hasOwn(node, key), at("Use $ext or root extensions"));
    if (node.$ext !== undefined) {
      const ext = node.$ext?.expression ?? node.$ext;
      if (typeof ext === "string")
        assert(
          !/^(?:\s+|--[^\n]*(?:\n|$)|\/\*[\s\S]*?\*\/)*(?:CREATE|ALTER|DROP|TRUNCATE|RENAME|ATTACH|DETACH)\s/i.test(
            ext,
          ),
          at("Expected vendor clauses only"),
        );
    }
    for (const key of ["propertyOrder", "parameterOrder", "lifecycleOrder"]) {
      if (!Object.hasOwn(node, key)) continue;
      const group = {
        propertyOrder: "properties",
        parameterOrder: "parameters",
        lifecycleOrder: "lifecycle",
      }[key];
      assert.deepEqual(
        [...node[key]].sort(),
        Object.keys(node[group] ?? {}).sort(),
        at("invalid " + key),
      );
    }
    const field = (name) => {
      assert(Object.hasOwn(node.properties ?? {}, name), at("unknown local property " + name));
      return node.properties[name];
    };
    for (const [name, p] of entries(node.properties)) {
      checkType(p, lookup);
      const n = ["default", "$default", "defaultSequence"].filter((k) =>
        Object.hasOwn(p, k),
      ).length;
      assert(
        n <= 1 && (!n || !["identity", "computed"].includes(p.generation?.kind)),
        at("conflicting defaults " + name),
      );
      if (p.foreignKeys)
        assert(
          /^#\/(tables|foreignTables|collections|nodeTypes|edgeTypes)\/[^/]+$/.test(path),
          at("foreignKeys require direct properties"),
        );
    }
    for (const [, index] of entries(node.indexes)) {
      const implicit =
        doc.database.type === "sqlserver" && index.method === "clustered columnstore";
      const terms = index.$keys?.expression ?? index.$keys;
      assert(implicit ? !index.keys && !terms : !!index.keys !== !!terms, at("invalid index keys"));
      if (terms)
        assert(
          Array.isArray(terms) &&
            terms.length &&
            terms.every((t) => (typeof t === "string" && t.trim()) || (t && typeof t === "object")),
          at("invalid native keys"),
        );
      for (const term of index.keys ?? []) {
        if (typeof term === "string") {
          field(term);
          continue;
        }
        assert(
          ["field", "path"].filter((k) => Object.hasOwn(term, k)).length === 1,
          at("expected one index selector"),
        );
        if (term.field) {
          field(term.field);
          assert(Object.keys(term).length > 1, at("Use a simple index key"));
        }
        if (term.path?.field) field(term.path.field);
      }
      index.include?.forEach(field);
    }
    if (node.properties)
      for (const terms of Object.values(node.layout ?? node.materialization?.storage?.layout ?? {}))
        if (Array.isArray(terms)) for (const term of terms) if (term.field) field(term.field);
    if (node.properties) {
      const names = new Set();
      function reserve(name) {
        if (!name || doc.database.type === "sqlite") return;
        assert(!names.has(name), at("duplicate constraint " + name));
        names.add(name);
      }
      const { primaryKey, unique, checks, ...other } = node.constraints ?? {};
      const rules = constraintList({
        ...node,
        constraints: { primaryKey: primaryKey ?? {}, unique, checks },
      });
      assert(
        rules.filter(([, kind]) => kind === "primaryKey").length <= 1,
        at("multiple primary keys"),
      );
      for (const [name, kind, c] of rules) {
        reserve(name);
        if (
          kind === "primaryKey" ||
          (kind === "unique" &&
            ["postgresql", "supabase", "timescaledb"].includes(doc.database.type))
        )
          assert(new Set(c.fields).size === c.fields.length, at("duplicate key member"));
        if (c.initially) assert(c.deferrable, at("invalid deferral"));
        c.include?.forEach(field);
        for (const n of c.fields ?? []) {
          const p = field(n);
          if (kind === "primaryKey" && !sqliteKey(doc, node, p))
            assert(!p.nullable, at("nullable primary key " + n));
        }
      }
      for (const [k, c] of entries(other)) {
        reserve(c.name ?? k);
        if (c.kind === "default") {
          const p = field(c.field);
          assert(
            ["default", "$default", "defaultSequence"].filter((n) => Object.hasOwn(c, n)).length ===
              1,
            at("expected one default"),
          );
          assert(
            !["default", "$default", "defaultSequence", "generation"].some((n) =>
              Object.hasOwn(p, n),
            ),
            at("conflicting default"),
          );
        }
        if (c.kind === "notNull")
          assert(!field(c.field ?? c.fields?.[0]).nullable, at("nullable field"));
      }
      for (const fk of links(node, path, lookup, doc.database.type)) reserve(fk.name);
    }
    if (node.command)
      assert(
        !Object.hasOwn(node.command, "$check"),
        at("Caller rules are outside the database command"),
      );
    for (const [key, v] of entries(node)) {
      const next = path + "/" + escape(key);
      if (
        [
          "properties",
          "indexes",
          "parameters",
          "lifecycle",
          "policies",
          "triggers",
          "foreignKeys",
          "paths",
          "systemFields",
        ].includes(key)
      ) {
        for (const [k, item] of entries(v)) walk(item, next + "/" + escape(k));
        continue;
      }
      if (key === "constraints") {
        for (const [kind, map] of entries(v)) {
          const p = next + "/" + escape(kind);
          if (
            ["checks", "primaryKey", "unique"].includes(kind) &&
            !Array.isArray(map) &&
            !Array.isArray(map.fields)
          ) {
            for (const [k, c] of entries(map)) walk(c, p + "/" + escape(k));
          } else walk(map, p);
        }
        continue;
      }
      if (
        [
          "default",
          "command",
          "examples",
          "statement",
          "settings",
          "schema",
          "enum",
          "references",
          "attributes",
          "serialization",
        ].includes(key) ||
        key.startsWith("$")
      )
        continue;
      if (["dependsOn", "via", "reads", "writes"].includes(key) && Array.isArray(v))
        v.forEach((p) => lookup(p));
      else if (
        typeof v === "string" &&
        /^[^#\s]*#\//.test(v) &&
        !v.startsWith("#/runtime/") &&
        !["comment", "description", "name", "id"].includes(key)
      )
        lookup(v);
      else walk(v, next);
    }
  }
  for (const [k, map] of entries(doc)) {
    if (["components", "info", "dbapi"].includes(k)) continue;
    if (k === "database") {
      walk(map, "#/database");
      continue;
    }
    for (const [name, value] of entries(map)) {
      const p = "#/" + escape(k) + "/" + escape(name);
      if (k === "extensions") for (const [id, v] of entries(value)) walk(v, p + "/" + escape(id));
      else walk(value, p);
    }
  }
  return doc;
}
function validateFile(file, workspace) {
  const { document, composed, lookup } = load(file, workspace);
  validateStructure(composed);
  validate(document, lookup);
  return composed;
}
module.exports = {
  validateFile,
  validateDocument: (doc) => {
    validateStructure(doc);
    validate(require("./compact.mjs").expand(doc));
    return doc;
  },
};

// Expand DBAPI 0.1.0 authoring syntax after composing $ref directives, before resolving pointers.
const assert = require("node:assert/strict");
const { checkLocal, sqliteKey } = require("./profile.cjs");
const { foreignKeys } = require("./foreign-keys.mjs");
const kinds = new Set(["primaryKey", "unique", "notNull", "check"]);
const owners = ["tables", "foreignTables", "collections", "nodeTypes", "edgeTypes"];
const map = (v) => v !== null && typeof v === "object" && !Array.isArray(v);
const escape = (key) => encodeURIComponent(key.replaceAll("~", "~0").replaceAll("/", "~1"));

function normalizeConstraints(doc) {
  if (doc?.dbapi !== "0.1.0") return doc;
  const ids = new Set();
  let result;
  function record(obj) {
    if (obj?.id === undefined) return;
    assert(
      typeof obj.id === "string" && obj.id.length && !ids.has(obj.id),
      "Invalid or duplicate stable ID " + obj.id,
    );
    ids.add(obj.id);
  }
  for (const group of owners)
    for (const [key, owner] of Object.entries(doc[group] || {})) {
      const root = "#/" + group + "/" + escape(key);
      record(owner);
      if (Object.hasOwn(owner, "constraints"))
        assert(map(owner.constraints), root + " expected constraint map");
      assert(
        !Object.hasOwn(owner, "foreignKey") && !Object.hasOwn(owner, "foreignKeys"),
        root + " put foreignKeys on properties",
      );
      for (const c of Object.values(owner.constraints || {})) {
        assert(c.kind !== "foreignKey", root + " put foreignKeys on properties");
        record(c);
      }
      for (const fk of foreignKeys(owner, root)) record(fk);
      for (const [name, field] of Object.entries(owner.properties || {})) {
        record(field);
        if (!Object.hasOwn(field, "constraints")) continue;
        const pointer = root + "/properties/" + escape(name);
        assert(map(field.constraints), pointer + " expected constraint map");
        result ??= structuredClone(doc);
        const entity = result[group][key];
        delete entity.properties[name].constraints;
        for (const [label, c] of Object.entries(field.constraints)) {
          const where = root + "/constraints/" + escape(label);
          const target = (entity.constraints ??= {});
          assert(
            label && !Object.hasOwn(target, label),
            "Duplicate or empty constraint key " + where,
          );
          assert(map(c) && kinds.has(c.kind), "Unsupported property constraint " + where);
          record(c);
          for (const k of ["fields", "terms", "include", "deleteFields"])
            assert(!Object.hasOwn(c, k), "Use owner constraints for " + k + " at " + where);
          if (doc.database?.type === "postgresql" && c.kind === "check")
            checkLocal(c.expression, field.name || name);
          if (c.kind === "notNull" || (c.kind === "primaryKey" && !sqliteKey(doc, owner, field)))
            assert(!field.nullable, "Nullable property at " + where);
          if (c.kind === "check")
            assert(
              typeof c.expression === "string" && c.expression.trim(),
              "Expected check expression at " + where,
            );
          if (c.initially !== undefined)
            assert(c.deferrable === true, "Expected deferrable constraint at " + where);
          Object.defineProperty(target, label, {
            enumerable: true,
            writable: true,
            configurable: true,
            value: { ...structuredClone(c), fields: [pointer] },
          });
        }
      }
    }
  return result ?? doc;
}
module.exports = { escape, normalizeConstraints };

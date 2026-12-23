const assert = require("node:assert/strict");
const { escape } = require("./constraints.cjs");
function bindings(doc, lookup) {
  const found = [];
  function visit(o, path, owner = path) {
    for (const [v, where] of [
      [o.validation, path + "/validation"],
      [o.document?.validation, path + "/document/validation"],
    ]) {
      if (!v) continue;
      if (v.scope !== undefined)
        assert(["application", "database"].includes(v.scope), where + " invalid scope");
      if (v.scope === "database")
        assert(v.mode === "native" || v.mode === "external", where + " missing enforcing mode");
      if (v.mode !== "external") continue;
      if (v.enforcement !== undefined)
        assert(v.enforcement === "enabled", "Unsupported external enforcement state");
      assert(
        Array.isArray(v.via) && v.via.length && new Set(v.via).size === v.via.length,
        where + " requires distinct validator pointers",
      );
      for (const p of v.via) {
        assert(
          typeof p === "string" && /^[^#]*#\/extensions\/validators\/[^/]+$/.test(p),
          where + " expected validator reference",
        );
        const resource = lookup(p);
        const expression = resource?.$definition;
        const expanded =
          expression &&
          typeof expression === "object" &&
          Object.hasOwn(expression, "language") &&
          Object.hasOwn(expression, "expression") &&
          Object.keys(expression).length === 2;
        const validator = {
          target: resource?.target,
          language: expanded ? expression.language : doc.database.language,
          value: expanded ? expression.expression : expression,
        };
        assert(
          typeof validator.language === "string" && validator.value !== undefined,
          where + " invalid validator",
        );
        if (validator.target !== undefined)
          assert(
            validator.target === path || validator.target === owner,
            where + " wrong validator owner",
          );
        found.push({ where, owner, path, validator, ref: p, scope: v.scope });
      }
    }
    for (const g of ["properties", "foreignKeys", "indexes"])
      for (const [k, item] of Object.entries(o[g] || {})) {
        const pointer = path + "/" + g + "/" + escape(k);
        visit(item, pointer, g === "foreignKeys" ? path : pointer);
      }
  }
  for (const g of [
    "tables",
    "foreignTables",
    "collections",
    "keyPatterns",
    "views",
    "materializedViews",
    "nodeTypes",
    "edgeTypes",
    "types",
    "domains",
  ])
    for (const [k, o] of Object.entries(doc[g] || {})) visit(o, "#/" + g + "/" + escape(k));
  return found;
}
module.exports = { bindings };

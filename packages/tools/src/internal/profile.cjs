const assert = require("node:assert/strict");
const { parse } = require("pgsql-ast-parser");
function checkLocal(expression, field) {
  const seen = new Set();
  function visit(v) {
    if (!v || typeof v !== "object") return;
    if (v.type === "ref") {
      assert(!v.table, "Use an owner check for qualified references");
      seen.add(v.name);
    }
    if (["select", "union", "with"].includes(v.type))
      throw Error("Use an owner check for a subquery");
    Object.values(v).forEach(visit);
  }
  try {
    visit(parse(expression, "expr"));
  } catch {
    throw Error("Cannot verify local check. Use an owner constraint");
  }
  assert(
    seen.size === 1 && seen.has(field),
    "Use an owner constraint for a cross-property or constant check",
  );
}
function sqliteKey(doc, table, field) {
  if (doc.database?.type !== "sqlite" || /^integer$/i.test(field.type || "")) return false;
  // Unknown table options cannot establish the rowid exception.
  return !table.extension && !table.$ext;
}
function validate(doc, lookup) {
  for (const [k, t] of Object.entries(doc.tables || {})) {
    if (t.temporal === undefined) continue;
    const { mode, period, history } = t.temporal;
    assert(mode === "systemVersioned", "Unsupported temporal mode");
    if (period !== undefined) {
      assert(Array.isArray(period) && period.length === 2, "Expected two temporal fields");
      const fields = period.map((p) => {
        assert(
          typeof p === "string" && (Object.hasOwn(t.properties, p) || p.startsWith("#/tables/")),
          "Expected local period field",
        );
        return Object.hasOwn(t.properties, p) ? t.properties[p] : lookup(p);
      });
      assert(
        fields[0] !== fields[1] &&
          fields.every((f) => Object.values(t.properties || {}).includes(f)),
        "Invalid period fields on " + k,
      );
    }
    if (history !== undefined)
      assert(
        typeof history === "string" &&
          /^[^#]*#\/tables\/[^/]+$/.test(history) &&
          lookup(history) !== t,
        "Invalid history table",
      );
  }
}
module.exports = { checkLocal, sqliteKey, validate };

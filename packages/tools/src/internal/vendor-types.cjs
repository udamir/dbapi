// Structural checks only. Native grammars belong to the selected engine.
const assert = require("node:assert/strict");
function checkType(p, lookup, required = false) {
  assert(
    !Object.hasOwn(p, "nativeType") && !Object.hasOwn(p, "typeRef"),
    "Use type for a native type or a global type pointer",
  );
  if (!Object.hasOwn(p, "type") && !required) return;
  const t = p.type;
  assert(typeof t === "string" && t.trim(), "Expected a nonempty native type or type pointer");
  if (!/^[^#\s]*#\//.test(t)) return;
  assert(/^[^#\s]*#\/(enums|domains|types)\/[^/]+$/.test(t), "Expected a pointer to a named type");
  const target = lookup(t);
  assert(
    target && typeof target === "object" && !Array.isArray(target),
    "Invalid type declaration",
  );
  return t;
}
module.exports = { checkType };

// Shared construction helpers for the standalone Draft 2020-12 schema.
const ref = (name) => ({ $ref: "#/$defs/" + name });
const str = { type: "string", minLength: 1 };
const bool = { type: "boolean", default: false };
const ptr = ref("pointer");
const object = (properties, required = []) => ({
  type: "object",
  properties,
  ...(required.length ? { required } : {}),
  additionalProperties: false,
});
const array = (items, minItems = 1) => ({ type: "array", items, minItems });
const map = (schema) => ({ type: "object", propertyNames: str, additionalProperties: schema });
const doc = (schema, description, ...examples) => ({
  ...schema,
  description,
  ...(examples.length ? { examples } : {}),
});
const common = {
  name: doc(
    str,
    "Exact physical identifier without SQL quoting. Omit when the map key already supplies the name. Preserve it for an alias or to distinguish an actual name from a derived constraint key.",
    "orders",
  ),
  id: doc(
    str,
    "Stable identifier unique across the composed document. Retain across a move or rename. Resolve references by declaration key.",
    "sales.orders",
  ),
  namespace: doc(
    str,
    "Override the inherited namespace with this physical schema or equivalent owner scope.",
    "sales",
  ),
  catalog: doc(
    str,
    "Physical catalog override. Inherit from the owner or database when omitted.",
    "commerce",
  ),
  description: doc(
    { type: "string" },
    "API documentation for readers and test authors.",
    "Orders visible to the buyer.",
  ),
  comment: doc(
    { type: "string" },
    "Persisted database comment. An explicitly empty comment differs from an absent comment.",
    "Monthly sales",
  ),
  owner: doc(ref("principal"), "Owning role or explicitly external principal.", "#/roles/reader"),
  dependsOn: doc(
    { ...array(str, 0), uniqueItems: true },
    "Explicit dependencies supplement inferred ones. Use a local key for an owned property and a global pointer for other declarations.",
    ["#/tables/orders"],
  ),
  actions: doc(
    { ...array(str, 0), uniqueItems: true },
    "Application actions enabled for this declaration. Omission or an empty list enables none. These do not confer database privileges.",
    ["read", "create"],
  ),
  $ext: doc(
    ref("expression"),
    "Additional vendor clauses for this owner only. Use a dedicated expression where available. Independently named resources belong under root extensions.",
    "WITH (fillfactor = 90)",
  ),
};
module.exports = { ref, str, bool, ptr, common, object, array, map, doc };

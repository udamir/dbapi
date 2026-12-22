// Transform declaration positions only. Literal values, schema and DSL payloads are opaque.
const record = (v) => v !== null && typeof v === "object" && !Array.isArray(v);
const string = (v) => typeof v === "string";
const only = (v, key) => record(v) && Object.keys(v).length === 1 && Object.hasOwn(v, key);
function transform(source, short) {
  const doc = structuredClone(source);
  function scalar(v, key, defaults = {}, accept = string) {
    if (!short) return accept(v) ? { [key]: v, ...defaults } : v;
    if (!record(v) || !accept(v[key])) return v;
    return Object.keys(v).every(
      (k) => k === key || (Object.hasOwn(defaults, k) && defaults[k] === v[k]),
    ) && Object.keys(defaults).every((k) => v[k] === defaults[k])
      ? v[key]
      : v;
  }
  function each(map, fn) {
    if (map && typeof map === "object") for (const k of Object.keys(map)) map[k] = fn(map[k], k);
  }
  function named(v, k) {
    if (short && record(v) && v.name === k) delete v.name;
    return v;
  }
  function index(v, k) {
    named(v, k);
    if (short && only(v, "keys") && Array.isArray(v.keys) && !v.keys.every(string)) return v;
    return scalar(v, "keys", {}, Array.isArray);
  }
  function contract(v) {
    if (!record(v)) return v;
    if (short && v.additionalProperties === false) delete v.additionalProperties;
    for (const k of ["properties", "systemFields"]) each(v[k], descriptor);
    for (const k of ["items", "subtype", "keyType", "valueType"])
      if (k in v) v[k] = descriptor(v[k]);
    if (Array.isArray(v.checks)) each(v.checks, (c) => scalar(c, "$check"));
    each(v.indexes, index);
    for (const k of ["policies", "triggers", "lifecycle"]) each(v[k], named);
    for (const k of ["address", "document", "message", "rowSecurity"])
      if (k in v)
        v[k] = scalar(v[k], k === "address" ? "template" : k === "rowSecurity" ? "mode" : "schema");
    for (const terms of [
      v.partitioning?.terms,
      ...["orderBy", "primaryKey", "clusterBy", "shardBy"].map((k) => v.layout?.[k]),
    ])
      if (Array.isArray(terms)) each(terms, (t) => scalar(t, "field"));
    return v;
  }
  function descriptor(v, k) {
    return scalar(contract(named(v, k)), "type");
  }
  function materialized(v) {
    if ("refresh" in v || "storage" in v) {
      if ("materialization" in v) throw Error("Cannot mix materialization with refresh or storage");
      const m = (v.materialization = {});
      if (record(v.refresh)) {
        const { mode, ...rest } = v.refresh;
        if (!mode) throw Error("Expected refresh mode");
        Object.assign(m, { refresh: mode }, rest);
      } else if ("refresh" in v) m.refresh = v.refresh;
      if ("storage" in v) m.storage = v.storage;
      delete v.refresh;
      delete v.storage;
    }
    const m = v.materialization;
    if (!record(m)) return;
    if ("storage" in m) m.storage = scalar(contract(m.storage), "target", { mode: "external" });
    if (!short || !Object.keys(m).length) return;
    const { refresh, storage, ...rest } = m;
    if (
      Object.keys(rest).some((k) => !["schedule", "$schedule", "$ext"].includes(k)) ||
      (!refresh && Object.keys(rest).length)
    )
      return;
    if ("refresh" in m) v.refresh = Object.keys(rest).length ? { mode: refresh, ...rest } : refresh;
    if ("storage" in m) v.storage = storage;
    delete v.materialization;
  }
  if (!record(doc)) return doc;
  if ("database" in doc) doc.database = scalar(doc.database, "type");
  for (const [kind, map] of Object.entries(doc)) {
    if (["dbapi", "database", "info", "extensions", "components"].includes(kind)) continue;
    each(map, (v, k) => {
      if (kind !== "operations") named(v, k);
      if (kind === "enums") return scalar(v, "enum", {}, Array.isArray);
      if (kind === "domains") return descriptor(v);
      if (!record(v)) return v;
      contract(v);
      if (kind === "materializedViews") materialized(v);
      if (kind === "aggregates") each(v.inputs, (i) => descriptor(i));
      if (["functions", "procedures"].includes(kind))
        each(v.parameters, (p, k) => scalar(contract(named(p, k)), "type", { mode: "in" }));
      if (["functions", "aggregates"].includes(kind) && "returns" in v)
        v.returns = scalar(contract(v.returns), "type", { cardinality: "one" });
      if (kind === "roles") each(v.memberships, (m) => scalar(m, "role"));
      if (kind === "edgeTypes")
        for (const k of ["from", "to"]) {
          if (!short && string(v[k])) v[k] = [v[k]];
          else if (short && Array.isArray(v[k]) && v[k].length === 1) v[k] = v[k][0];
        }
      if (kind === "operations") {
        if (!short && v.result === "none")
          v.result = { cardinality: "none", decode: "discardAfterSuccess" };
        else if (
          short &&
          v.result?.cardinality === "none" &&
          v.result.decode === "discardAfterSuccess" &&
          Object.keys(v.result).length === 2
        )
          v.result = "none";
      }
      return v;
    });
  }
  for (const group of Object.values(doc.extensions ?? {})) each(group, named);
  return doc;
}
export const expand = (doc) => transform(doc, false);
export const compact = (doc) => transform(doc, true);

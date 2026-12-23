// Compose two ordinary DBAPI documents. Only explicitly reviewed contract data can fill gaps.
const assert = require("node:assert/strict");
const { isDeepStrictEqual: same } = require("node:util");
const { load, resolve, escape } = require("./references.cjs");
const { compact } = require("./flags.cjs");
const { expand, compact: short } = require("./compact.mjs");
const own = (o, k) => Object.hasOwn(o, k);
const entities = [
  "tables",
  "collections",
  "keyPatterns",
  "foreignTables",
  "views",
  "materializedViews",
  "nodeTypes",
  "edgeTypes",
  "types",
  "domains",
  "enums",
  "functions",
  "aggregates",
  "procedures",
];
const E = Object.entries;
function pointers(doc, lookup) {
  const seen = new Set();
  const link = (p, at) => {
    assert(typeof p === "string" && /^[^#]*#\//.test(p), at + " expected global reference");
    const target = lookup(p);
    assert(target !== undefined, at + " unresolved " + p);
    seen.add(p);
    return target;
  };
  function check(node, at) {
    for (const p of node.dependsOn || []) link(p, at);
    if (typeof node.document?.schema === "string") link(node.document.schema, at);
    for (const v of [node.validation, node.document?.validation])
      for (const p of v?.via || []) link(p, at);
    for (const g of ["properties", "foreignKeys", "indexes"])
      for (const [k, item] of E(node[g] || {})) check(item, at + "/" + g + "/" + escape(k));
  }
  for (const g of entities)
    for (const [k, e] of E(doc[g] || {})) check(e, "#/" + g + "/" + escape(k));
  return seen.size;
}
function compose(inventory, approved, external, supplied = []) {
  assert(
    inventory.dbapi === "0.1.0" && approved.dbapi === inventory.dbapi,
    "Expected two DBAPI 0.1.0 documents",
  );
  const live = compact(expand(inventory)),
    a = compact(expand(approved));
  const restored = [],
    blocked = [],
    verify = [];
  assert(
    Array.isArray(supplied) && new Set(supplied).size === supplied.length,
    "Duplicate supplied path",
  );
  const restore = (o, k, v, path) => {
    Object.defineProperty(o, k, {
      value: structuredClone(v),
      enumerable: true,
      writable: true,
      configurable: true,
    });
    restored.push(path + "/" + escape(k));
  };
  const missing = (o, k, v, path) => {
    if (!own(o, k)) restore(o, k, v, path);
    else if (!same(o[k], v)) blocked.push(path + "/" + escape(k));
  };
  // Require identical physical projections, including object names, types and layout.
  // Scope is always from the live export.
  function align(l, r, path) {
    for (const k of ["id", "serialization"]) if (own(r, k)) missing(l, k, r[k], path);
    if (r.document) {
      if (!l.document) l.document = {};
      if (r.document.schema) missing(l.document, "schema", r.document.schema, path + "/document");
      if (r.document.validation?.mode === "external") {
        if (!l.document.validation) verify.push(path + "/document/validation");
        missing(l.document, "validation", r.document.validation, path + "/document");
      }
      if (
        r.document.validation?.via &&
        !l.document.validation?.via &&
        r.document.validation.mode !== "external"
      ) {
        if (!l.document.validation) l.document.validation = {};
        const { via, ...settings } = r.document.validation;
        if (Object.keys(l.document.validation).length && !same(l.document.validation, settings))
          blocked.push(path + "/document/validation");
        else {
          for (const ref of via)
            assert(
              /^#\/[^/]+\/[^/]+\/constraints\/checks\/[^/]+$/.test(ref) &&
                same(resolve(live, ref), resolve(a, ref)),
              path + " missing equivalent enforcer",
            );
          restore(l.document, "validation", r.document.validation, path + "/document");
          verify.push(path + "/document/validation/via");
        }
      }
    }
    for (const group of ["properties", "indexes", "foreignKeys"]) {
      for (const [name, item] of E(r[group] || {})) {
        const p = path + "/" + group + "/" + escape(name);
        if (!own(l[group] || {}, name)) {
          blocked.push(p);
          continue;
        }
        align(l[group][name], item, p);
      }
    }
    if (!same(l, r)) blocked.push(path);
  }
  assert(same(live.database, a.database), "#/database identity or version differs");
  // No recovery of catalog facts by guessing. Independently verified declarations
  // may be supplied by explicit path in the approved DBAPI only.
  for (const ref of supplied) {
    assert(typeof ref === "string" && ref.startsWith("#/"), "Expected global path");
    const value = resolve(a, ref);
    const keys = ref
      .slice(2)
      .split("/")
      .map((k) => decodeURIComponent(k).replaceAll("~1", "/").replaceAll("~0", "~"));
    assert(
      keys.every((k) => k && !["__proto__", "constructor", "prototype"].includes(k)),
      "Unsupported key",
    );
    const [g, k, h] = keys,
      owner = live[g]?.[k];
    const pattern =
      g === "keyPatterns" &&
      (keys.length === 2 ||
        (keys.length === 3 &&
          [
            "address",
            "parameters",
            "storageType",
            "validation",
            "lifecycle",
            "properties",
          ].includes(h) &&
          owner));
    const opened =
      ["tables", "collections"].includes(g) &&
      owner?.additionalProperties === true &&
      h === "properties" &&
      keys.length === 4;
    const body =
      ["aggregates", "functions"].includes(g) &&
      keys.length === 3 &&
      owner &&
      ["$body", "$ext"].includes(h);
    const sparse =
      g === "tables" &&
      h === "properties" &&
      keys.length === 5 &&
      keys[4] === "nullable" &&
      value === true &&
      ["cassandra", "hbase", "influxdb3"].includes(live.database.type) &&
      owner?.properties?.[keys[3]] &&
      !own(inventory.tables[k].properties[keys[3]], "nullable");
    const resource =
      g === "extensions" && keys.length === 3 && !["channels", "largeObjects"].includes(k);
    assert(pattern || opened || body || resource || sparse, "Cannot supply physical fact " + ref);
    let parent = live;
    for (const key of keys.slice(0, -1)) {
      if (!own(parent, key))
        Object.defineProperty(parent, key, {
          value: {},
          writable: true,
          configurable: true,
          enumerable: true,
        });
      parent = parent[key];
    }
    missing(parent, keys.at(-1), value, ref.slice(0, ref.lastIndexOf("/")));
    verify.push(ref);
  }
  for (const g of entities) {
    for (const [name, item] of E(a[g] || {})) {
      const at = "#/" + g + "/" + escape(name);
      if (!own(live[g] || {}, name)) {
        blocked.push(at);
        continue;
      }
      align(live[g][name], item, at);
    }
  }
  if (a.components) missing(live, "components", a.components, "#");
  if (a.extensions?.validators) {
    if (!live.extensions?.validators) verify.push("#/extensions/validators");
    live.extensions ??= {};
    missing(live.extensions, "validators", a.extensions.validators, "#/extensions");
  }
  // A reviewed release supplies the published title and version.
  if (a.info && !same(a.info, live.info)) restore(live, "info", a.info, "#");
  for (const k of new Set([...Object.keys(live), ...Object.keys(a)]))
    if (!same(live[k], a[k])) blocked.push("#/" + escape(k));
  assert(!blocked.length, "Review required at " + [...new Set(blocked)].join(", "));
  const lookup = (p) =>
    p.startsWith("#") ? resolve(live, p) : external ? external(p) : resolve(live, p);
  require("./validation.cjs").bindings(live, lookup);
  const references = pointers(live, lookup);
  return { document: live, restored, references, verify };
}
module.exports = { compose, pointers };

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
// For the PG sales profile check actual relations and bound argument numbers.
function checkSQL(doc, op, at, lookup) {
  const { parse } = require("pgsql-ast-parser");
  const stmts = parse(op.command.statement);
  assert(stmts.length === 1, at + " expected one SQL statement");
  const refs = new Set();
  function visit(v) {
    if (!v || typeof v !== "object") return;
    if (v.type === "parameter") refs.add(v.name);
    const write = { insert: "into", update: "table", delete: "from" }[v.type];
    const target = write ? v[write] : v.type === "table" ? v.name : null;
    if (target) {
      const links = write ? op.writes : op.reads;
      assert(
        links?.some((p) => {
          const decl = lookup(p);
          return (
            (decl.name ?? decodeURIComponent(p.split("/").pop())) === target.name &&
            (decl.namespace ?? doc.database.defaultNamespace) ===
              (target.schema ?? doc.database.defaultNamespace)
          );
        }),
        at + " undeclared " + (write ? "write" : "read") + " target " + target.name,
      );
    }
    for (const x of Object.values(v)) visit(x);
  }
  visit(stmts[0]);
  assert.deepEqual(
    refs,
    new Set(Object.keys(op.command.parameters || {})),
    at + " SQL parameters differ",
  );
}
function parameter(value) {
  const p =
    typeof value === "string"
      ? /^#|^[^#]+#\//.test(value)
        ? { schema: value }
        : { type: value }
      : value;
  assert(
    p &&
      typeof p === "object" &&
      Object.keys(p).every((k) =>
        ["type", "schema", "optional", "nullable", "default"].includes(k),
      ) &&
      own(p, "type") !== own(p, "schema"),
    "Expected type or schema binding",
  );
  for (const k of ["optional", "nullable"])
    if (own(p, k)) assert(typeof p[k] === "boolean", "Expected boolean " + k);
  const declaration = p.schema ?? p.type;
  assert(typeof declaration === "string" && declaration.trim(), "Expected type or schema");
  return p;
}
function pointers(doc, lookup) {
  const seen = new Set();
  const link = (p, at) => {
    assert(typeof p === "string" && /^[^#]*#\//.test(p), at + " expected global reference");
    const target = lookup(p);
    assert(target !== undefined, at + " unresolved " + p);
    seen.add(p);
    return target;
  };
  for (const [key, op] of E(doc.operations || {})) {
    const at = "#/operations/" + escape(key);
    for (const p of [...(op.reads || []), ...(op.writes || [])]) link(p, at);
    if (op.result?.schema) link(op.result.schema, at);
    for (const [name, value] of E(op.command?.parameters || {})) {
      const p = parameter(value),
        path = at + "/command/parameters/" + escape(name);
      if (p.type && /^[^#]*#\//.test(p.type)) link(p.type, path);
      if (own(p, "default") && p.default === null)
        assert(p.nullable, path + " null default requires nullable");
      if (p.schema) {
        if (p.schema.includes("#/")) link(p.schema, path);
        else assert(lookup(p.schema) !== undefined, path + " unresolved schema");
      }
      if (op.command.statement) {
        assert(!p.optional || own(p, "default"), path + " cannot omit a placeholder");
        assert(
          /^\d+$/.test(name)
            ? Number(name) > 0 && Number(name) <= op.command.statement.split("?").length - 1
            : op.command.statement.includes(name),
          path + " missing parameter slot",
        );
      }
    }
    // Anonymous slots use a dense, one-based sequence. Skip quoted literals,
    // quoted identifiers and comments in the supported positional dialects.
    if (
      [
        "sqlite",
        "mysql",
        "mariadb",
        "duckdb",
        "db2",
        "access",
        "h2",
        "snowflake",
        "redshift",
        "cassandra",
      ].includes(doc.database.type) &&
      op.command?.statement
    ) {
      const code = op.command.statement.replace(
        /'(?:''|[^'])*'|"(?:""|[^"])*"|`(?:``|[^`])*`|--[^\n]*|\/\*[\s\S]*?\*\//g,
        " ",
      );
      const count = code.match(/\?(?![0-9])/g)?.length || 0;
      const names = Object.keys(op.command.parameters || {});
      if (count && names.every((k) => /^\d+$/.test(k)))
        assert(
          count === names.length && names.every((k, i) => k === String(i + 1)),
          at + " positional parameters differ",
        );
    }
    function visit(o) {
      if (typeof o === "string" && o.startsWith("#/runtime/")) {
        const prefix = "#/runtime/operations/" + escape(key) + "/parameters/";
        assert(o.startsWith(prefix), at + " foreign runtime binding");
        link(at + "/command/parameters/" + o.slice(prefix.length), at);
      } else if (o && typeof o === "object")
        for (const [k, v] of E(o))
          if (!["literal", "$ext"].includes(k) && !(o === op.command && k === "parameters"))
            visit(v);
    }
    visit(op.command);
    if (
      ["postgresql", "supabase"].includes(doc.database.type) &&
      op.command?.language === "sql" &&
      op.command.statement
    )
      checkSQL(doc, op, at, lookup);
  }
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
  // Scope is always from the live export. Empty operation allowlists deny by default.
  function align(l, r, path) {
    for (const k of ["id", "serialization", "actions"]) {
      if (!own(r, k)) continue;
      if (k === "actions" && Array.isArray(l[k]) && !l[k].length && r[k].length)
        blocked.push(path + "/actions");
      else missing(l, k, r[k], path);
    }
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
      !own(inventory.tables[k].properties[keys[3]], "nullable") &&
      Object.values(a.operations || {}).some(
        (op) =>
          op.writes?.includes("#/tables/" + escape(k)) &&
          ["cql", "hbase-java", "line-protocol"].includes(op.command?.language),
      );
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
  for (const key of ["operations", "components"]) if (a[key]) missing(live, key, a[key], "#");
  if (a.extensions?.validators) {
    if (!live.extensions?.validators) verify.push("#/extensions/validators");
    live.extensions ??= {};
    missing(live.extensions, "validators", a.extensions.validators, "#/extensions");
  }
  // A reviewed API release supplies the published title and version.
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
module.exports = { compose, pointers, parameter };

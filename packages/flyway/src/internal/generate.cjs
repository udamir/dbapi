// SQL generation for the single-namespace catalog profile. Accepts DBAPI only, no migration sources.
const {
  resolve,
  escape,
  normalizeConstraints,
} = require("../../../tools/src/internal/references.cjs");
const assert = require("node:assert/strict");
const { isDeepStrictEqual: same } = require("node:util");
const omit = (obj, ...keys) =>
  Object.fromEntries(Object.entries(obj).filter(([k]) => !keys.includes(k)));
const { foreignKeyMap } = require("../../../tools/src/internal/foreign-keys.mjs");
const pointerKey = (ref) =>
  decodeURIComponent(ref.split("/").pop()).replaceAll("~1", "/").replaceAll("~0", "~");
const { identifier } = require("../../../tools/src/internal/identifiers.mjs");
function expr(x) {
  assert(
    typeof x === "string" && x.trim() && !/;|--|\/\*/.test(x),
    "Expected one trusted native expression",
  );
  return x;
}
const quote = (s) => "'" + s.replaceAll("'", "''") + "'";
function supported(o, keys) {
  const extras = Object.keys(omit(o, ...keys.split(" ")));
  assert(!extras.length, "Unmodeled fields: " + extras.join(", "));
}
function generate(d, previous, reviewed = []) {
  const clause = (o, re) => {
    assert(
      o?.language === "sql" && typeof o.value === "string" && re.test(o.value),
      "Unsupported SQL extension",
    );
    return expr(o.value);
  };
  const literal = (v) =>
    v === null
      ? "NULL"
      : typeof v === "string"
        ? quote(v)
        : typeof v === "object"
          ? quote(JSON.stringify(v))
          : String(v);

  const { sqlPayload, toCatalogModel } = require("../../../tools/src/internal/format.mjs");
  d = normalizeConstraints(toCatalogModel(d));
  if (previous) previous = normalizeConstraints(toCatalogModel(previous));
  // Only a single-column record has an unambiguous implicit order.
  for (const source of [d, previous]) {
    for (const [k, t] of Object.entries(source?.tables ?? {})) {
      const fields = Object.keys(t.properties ?? {});
      if (!t.propertyOrder && fields.length === 1)
        t.propertyOrder = ["#/tables/" + escape(k) + "/properties/" + escape(fields[0])];
    }
  }
  assert.equal(d.dbapi, "0.1.0");
  require("../../../tools/src/internal/native.cjs").inspect(d, {
    internal: true,
    lookup: (p) => resolve(d, p),
  });
  for (const x of [d, previous].filter(Boolean))
    assert(
      !require("../../../tools/src/internal/validation.cjs").bindings(x, (p) => resolve(x, p))
        .length,
      "External validation requires a separate verified writer migration",
    );
  if (previous) assert.equal(previous.dbapi, d.dbapi);
  assert(["clickhouse", "postgresql"].includes(d.database.type));
  const namespace = d.database.defaultNamespace;
  const pg = d.database.type === "postgresql";
  const ident = (name) => identifier(name, pg);
  const prefix = ident(namespace);
  supported(
    d,
    "dbapi components info database namespaces enums tables views materializedViews operations functions",
  );
  if (d.namespaces) assert.deepEqual(d.namespaces, { [namespace]: {} });
  const table = (k) => prefix + "." + ident(d.tables?.[k]?.name || k);
  const lines = [],
    views = [],
    reviews = [];
  const sql = (v) => expr(sqlPayload(v, d.database.language, d.database.type));
  if (d.operations)
    reviews.push({
      kind: "operations",
      message: "Application commands are excluded from schema DDL.",
      keys: Object.keys(d.operations),
    });
  const field = (k, ref) => {
    const key = pointerKey(ref);
    assert.equal(ref, "#/tables/" + escape(k) + "/properties/" + escape(key));
    assert(resolve(d, ref));
    return ident(resolve(d, ref).name || key);
  };
  function column(n, p) {
    supported(p, "id name document type generation default nullable foreignKeys");
    assert(typeof p.type === "string" && p.type.trim(), "Missing native type");
    let native = p.type;
    if (native.includes("#/")) {
      assert(
        pg && /^#\/enums\/[A-Za-z_][a-z0-9_]*$/.test(native),
        "Expected local enum pointer in catalog profile",
      );
      const target = resolve(d, native);
      native = prefix + "." + ident(target.name ?? pointerKey(native));
    }
    let sql = ident(p.name || n) + " " + expr(native);
    assert(!(p.generation && p.default));
    if (p.default)
      assert(
        Object.keys(p.default).length === 1 &&
          ("literal" in p.default || "expression" in p.default),
        "Unsupported column default",
      );
    if (p.default)
      sql +=
        " DEFAULT " +
        (Object.hasOwn(p.default, "literal")
          ? literal(p.default.literal)
          : expr(p.default.expression));
    const g = p.generation;
    if (g?.kind === "identity") {
      supported(g, "kind mode name start increment min max cache cycle");
      assert(pg && ["always", "byDefault"].includes(g.mode));
      for (const key of ["start", "increment", "min", "max", "cache"])
        assert.match(String(g[key]), /^-?\d+$/);
      sql +=
        " GENERATED " +
        (g.mode === "always" ? "ALWAYS" : "BY DEFAULT") +
        " AS IDENTITY (SEQUENCE NAME " +
        table(g.name) +
        " START WITH " +
        g.start +
        " INCREMENT BY " +
        g.increment +
        " MINVALUE " +
        g.min +
        " MAXVALUE " +
        g.max +
        " CACHE " +
        g.cache +
        (g.cycle ? " CYCLE" : " NO CYCLE") +
        ")";
    } else if (g) {
      supported(g, "kind mode expression");
      assert.equal(g.kind, "computed");
      assert.equal(g.mode, "stored");
      sql += pg
        ? " GENERATED ALWAYS AS (" + expr(g.expression) + ") STORED"
        : " MATERIALIZED " + expr(g.expression);
    }
    if (pg && !p.nullable) sql += " NOT NULL";
    if (!pg) assert.equal(!!p.nullable, /^(LowCardinality\()?Nullable\(/.test(native));
    return sql;
  }
  function constraint(k, n, c) {
    supported(
      c,
      "name id kind implicit anonymous validation fields include nullsNotDistinct expression targets target match onUpdate onDelete deleteFields initially deferrable",
    );
    if (!["primaryKey", "unique"].includes(c.kind)) assert(!c.include);
    if (c.kind !== "foreignKey") assert(!c.deleteFields);
    if (c.kind !== "unique") assert(!c.nullsNotDistinct);
    const lead = !c.anonymous && (c.name || n) ? "CONSTRAINT " + ident(c.name || n) + " " : "";
    const pending =
      pg && ["foreignKey", "check"].includes(c.kind) && c.validation?.state === "unvalidated";
    const suffix = pending ? " NOT VALID" : "";
    if (c.kind !== "foreignKey" || c.validation)
      assert(
        c.validation.mode === "native" &&
          (pending || [undefined, "validated"].includes(c.validation.state)) &&
          [undefined, "enabled", ...(pg ? [] : ["newWritesOnly"])].includes(
            c.validation.enforcement,
          ),
        "Unsupported validation state",
      );
    if (c.kind === "check") return lead + "CHECK (" + expr(c.expression) + ")" + suffix;
    assert(pg);
    assert(c.fields.length);
    const local = " (" + c.fields.map((p) => field(k, p)).join(", ") + ")";
    const timing = c.deferrable ? " DEFERRABLE INITIALLY " + expr(c.initially || "immediate") : "";
    if (["primaryKey", "unique"].includes(c.kind))
      return (
        lead +
        (c.kind === "primaryKey"
          ? "PRIMARY KEY"
          : c.nullsNotDistinct
            ? "UNIQUE NULLS NOT DISTINCT"
            : "UNIQUE") +
        local +
        (c.include ? " INCLUDE (" + c.include.map((p) => field(k, p)).join(", ") + ")" : "") +
        timing
      );
    assert.equal(c.kind, "foreignKey");
    assert(c.targets.length === c.fields.length, "Foreign key arity mismatch");
    const target = pointerKey(c.target);
    assert.equal(
      c.target,
      "#/tables/" + escape(target),
      "External FK targets require separate catalog replay",
    );
    assert.equal(resolve(d, c.target), d.tables[target]);
    let selective = "";
    if (c.deleteFields) {
      assert(
        ["SET NULL", "SET DEFAULT"].includes(c.onDelete) &&
          c.deleteFields.length &&
          c.deleteFields.every((p) => c.fields.includes(p)),
      );
      selective = " (" + c.deleteFields.map((p) => field(k, p)).join(", ") + ")";
    }
    const targetColumns = c.implicit
      ? ""
      : " (" + c.targets.map((p) => field(target, p)).join(", ") + ")";
    return (
      lead +
      "FOREIGN KEY" +
      local +
      " REFERENCES " +
      table(target) +
      targetColumns +
      " MATCH " +
      expr(c.match || "simple") +
      " ON UPDATE " +
      expr(c.onUpdate || "NO ACTION") +
      " ON DELETE " +
      expr(c.onDelete || "NO ACTION") +
      selective +
      timing +
      suffix
    );
  }
  function index(k, n, i) {
    supported(i, "name id method unique keys where include nullsNotDistinct");
    const keys = i.keys.map((term) => {
      if (term.nativeTerm) return expr(term.nativeTerm);
      supported(term, "field path expression extension direction nulls");
      assert.equal([term.field, term.expression, term.path].filter(Boolean).length, 1);
      if (term.path) {
        assert(
          term.path.result === "text" &&
            term.path.segments.length &&
            !term.extension &&
            !term.direction &&
            !term.nulls,
        );
        return (
          "(" +
          field(k, term.path.field) +
          " #>> ARRAY[" +
          term.path.segments.map(quote).join(", ") +
          "])"
        );
      }
      let s = term.field ? field(k, term.field) : "(" + expr(term.expression) + ")";
      if (term.extension) s += " " + ident(clause(term.extension, /^[a-z_][a-z0-9_]*$/));
      if (term.direction) s += " " + expr(term.direction);
      if (term.nulls) s += " NULLS " + expr(term.nulls);
      return s;
    });
    return (
      "CREATE " +
      (i.unique ? "UNIQUE " : "") +
      "INDEX " +
      ident(i.name ?? n) +
      " ON " +
      table(k) +
      " USING " +
      ident(i.method ?? "btree") +
      " (" +
      keys.join(", ") +
      ")" +
      (i.include ? " INCLUDE (" + i.include.map((p) => field(k, p)).join(", ") + ")" : "") +
      (i.nullsNotDistinct ? " NULLS NOT DISTINCT" : "") +
      (i.where ? " WHERE " + expr(i.where) : "")
    );
  }
  function storage(k, t) {
    supported(t.storage, "extension");
    supported(t.layout, "primaryKey orderBy");
    clause(t.storage.extension, /^ENGINE = MergeTree$/);
    const term = (v) => (v.nativeTerm ? expr(v.nativeTerm) : field(k, v.field));
    const terms = (ts) => "(" + ts.map(term).join(", ") + ")";
    let tail = " ENGINE = MergeTree";
    if (t.partitioning) {
      supported(t.partitioning, "terms method");
      assert.equal(t.partitioning.method, "expression");
      const list = t.partitioning.terms;
      assert(list?.length, "Expected partition terms");
      tail += " PARTITION BY " + (list.length === 1 ? term(list[0]) : terms(list));
    }
    if (t.layout.primaryKey && !same(t.layout.primaryKey, t.layout.orderBy))
      tail += " PRIMARY KEY " + terms(t.layout.primaryKey);
    tail += " ORDER BY " + terms(t.layout.orderBy);
    if (t.lifecycle) {
      const rules = t.lifecycleOrder?.map((p) => resolve(d, p)) || Object.values(t.lifecycle);
      assert.equal(new Set(rules).size, Object.keys(t.lifecycle).length);
      tail +=
        " TTL " +
        rules
          .map((rule) => {
            assert(Object.values(t.lifecycle).includes(rule));
            if (rule.action === "delete") return expr(rule.expression);
            assert(rule.action === "move" && rule.destination.kind === "volume");
            return expr(rule.expression) + " TO VOLUME " + quote(rule.destination.name);
          })
          .join(", ");
    }
    if (t.extension) tail += " " + clause(t.extension, /^SETTINGS /);
    return tail;
  }
  if (!previous) {
    if (namespace !== (pg ? "public" : "default"))
      lines.push((pg ? "CREATE SCHEMA " : "CREATE DATABASE ") + prefix);
    for (const [k, e] of Object.entries(d.enums || {})) {
      assert(pg);
      supported(e, "name id values order");
      lines.push(
        "CREATE TYPE " +
          table(e.name || k) +
          " AS ENUM (" +
          e.order.map((p) => quote(resolve(d, p).value)).join(", ") +
          ")",
      );
    }
  } else {
    assert.deepEqual(
      omit(previous, "info", "tables", "views", "materializedViews"),
      omit(d, "info", "tables", "views", "materializedViews"),
    );
    assert.deepEqual(
      Object.keys(previous.tables ?? {}).sort(),
      Object.keys(d.tables ?? {}).sort(),
      "Table additions or drops outside delta profile",
    );
    for (const g of ["views", "materializedViews"])
      for (const [k, v] of Object.entries(previous[g] || {}))
        assert.deepEqual(d[g]?.[k], v, "Modified or removed views require review");
  }
  // This profile supports self-contained SQL functions with named IN arguments.
  if (!previous)
    for (const [key, f] of Object.entries(d.functions ?? {})) {
      assert(pg);
      supported(f, "id name parameters parameterOrder returns volatility security $body");
      supported(f.returns, "type cardinality");
      assert.equal(f.returns.cardinality, "one");
      assert.equal(f.security, "invoker");
      assert(["immutable", "stable", "volatile"].includes(f.volatility));
      assert.deepEqual([...f.parameterOrder].sort(), Object.keys(f.parameters).sort());
      const args = f.parameterOrder.map((n) => {
        const p = f.parameters[n];
        supported(p, "type mode name");
        assert.equal(p.mode, "in");
        return ident(p.name ?? n) + " " + expr(p.type);
      });
      const body = sql(f.$body);
      assert(/^SELECT\s/i.test(body), "Expected SQL SELECT function");
      lines.push(
        "CREATE FUNCTION " +
          prefix +
          "." +
          ident(f.name ?? key) +
          "(" +
          args.join(", ") +
          ") RETURNS " +
          expr(f.returns.type) +
          " LANGUAGE SQL " +
          f.volatility.toUpperCase() +
          " SECURITY INVOKER AS " +
          quote(body),
      );
    }
  const fks = [],
    indexes = [];
  for (const [k, t] of Object.entries(d.tables || {})) {
    supported(
      t,
      "id name properties propertyOrder keys constraints indexes owner actions policies rowSecurity layout partitioning lifecycle lifecycleOrder storage extension",
    );
    ident(t.name || k);
    if (!pg) assert(!t.policies && !t.rowSecurity, "Unsupported security policy");
    if (pg) assert(!t.extension && !t.storage && !t.layout && !t.lifecycle && !t.partitioning);
    assert(!t.actions?.length);
    if (t.owner) assert(pg && t.owner.principal === "postgres", "Unsupported table owner");
    assert(Array.isArray(t.propertyOrder), "Missing propertyOrder for " + k);
    assert.deepEqual(
      t.propertyOrder.slice().sort(),
      Object.keys(t.properties)
        .map((n) => "#/tables/" + escape(k) + "/properties/" + escape(n))
        .sort(),
    );
    const order = t.propertyOrder.map(pointerKey);
    const a = previous?.tables[k];
    const root = "#/tables/" + escape(k);
    const relations = foreignKeyMap(t, root);
    if (!pg) assert(!relations.size, "ClickHouse does not support enforced foreign keys");
    if (a)
      assert.deepEqual(
        relations,
        foreignKeyMap(a, root),
        "Foreign key alteration outside delta profile",
      );
    if (!a) {
      if (t.policies || t.rowSecurity) {
        assert(pg && t.rowSecurity?.mode === "enabled", "Expected enabled PostgreSQL row security");
        supported(t.rowSecurity, "mode");
        fks.push("ALTER TABLE " + table(k) + " ENABLE ROW LEVEL SECURITY");
        for (const [name, p] of Object.entries(t.policies ?? {})) {
          supported(p, "name command mode roles $using");
          assert(
            p.command === "select" && p.mode === "permissive",
            "Expected permissive SELECT policy",
          );
          assert.deepEqual(p.roles, [{ principal: "PUBLIC" }]);
          fks.push(
            "CREATE POLICY " +
              ident(p.name ?? name) +
              " ON " +
              table(k) +
              " AS PERMISSIVE FOR SELECT TO PUBLIC USING (" +
              sql(p.$using) +
              ")",
          );
        }
      }
      const members = order.map((n) => column(n, t.properties[n]));
      for (const [n, c] of Object.entries(t.constraints || {})) {
        const text = constraint(k, n, c);
        if (c.validation?.state === "unvalidated")
          fks.push("ALTER TABLE " + table(k) + " ADD " + text);
        else members.push(text);
      }
      for (const fk of relations.values()) {
        fks.push(
          "ALTER TABLE " + table(k) + " ADD " + constraint(k, null, { ...fk, kind: "foreignKey" }),
        );
      }
      if (!pg)
        for (const [n, i] of Object.entries(t.indexes || {})) {
          supported(i, "id name purpose method keys extension");
          assert.equal(i.purpose, "skipping");
          assert.equal(i.keys.length, 1);
          members.push(
            "INDEX " +
              ident(i.name ?? n) +
              " " +
              (i.keys[0].field ? field(k, i.keys[0].field) : expr(i.keys[0].nativeTerm)) +
              " TYPE " +
              expr(i.method) +
              " " +
              clause(i.extension, /^GRANULARITY [1-9][0-9]*$/),
          );
        }
      lines.push(
        "CREATE TABLE " +
          table(k) +
          " (\n  " +
          members.join(",\n  ") +
          "\n)" +
          (pg ? "" : storage(k, t)),
      );
    } else {
      // A check's optional dependency list is metadata. Its native expression owns the DDL.
      const fixed = (x) => {
        const copy = omit(x, "propertyOrder", "properties", "indexes");
        if (copy.constraints)
          copy.constraints = Object.fromEntries(
            Object.entries(copy.constraints).map(([n, c]) => [
              n,
              c.kind === "check" ? omit(c, "fields") : c,
            ]),
          );
        return copy;
      };
      assert.deepEqual(fixed(a), fixed(t), "Unsupported table change");
      const added = order.filter((n) => !Object.hasOwn(a.properties, n));
      const removed = Object.keys(a.properties).filter((n) => !Object.hasOwn(t.properties, n));
      const renamed = new Map();
      for (const n of removed) {
        const hits = added.filter((m) => same(a.properties[n], t.properties[m]));
        assert(
          hits.length === 1 &&
            removed.filter((m) => same(a.properties[m], a.properties[n])).length === 1,
          "Drop or ambiguous rename blocked",
        );
        const route = "#/tables/" + escape(k) + "/properties/";
        const stable = a.properties[n].id && a.properties[n].id === t.properties[hits[0]].id;
        assert(
          stable || reviewed.includes(route + escape(n) + "->" + route + escape(hits[0])),
          "Review inferred rename",
        );
        renamed.set(n, hits[0]);
        lines.push(
          "ALTER TABLE " +
            table(k) +
            " RENAME COLUMN " +
            ident(a.properties[n].name || n) +
            " TO " +
            ident(t.properties[hits[0]].name || hits[0]),
        );
        reviews.push({
          kind: stable ? "confirmed rename" : "reviewed rename",
          table: k,
          from: n,
          to: hits[0],
          basis: stable ? "stable ID" : "unique identical definition",
        });
      }
      const expected = a.propertyOrder.map(pointerKey).map((n) => renamed.get(n) || n);
      for (const n of order)
        if (!expected.includes(n)) {
          const p = t.properties[n];
          assert(p.nullable || p.default, "Missing backfill policy");
          lines.push("ALTER TABLE " + table(k) + " ADD COLUMN " + column(n, p));
          expected.push(n);
        } else if (a.properties[n])
          assert.deepEqual(a.properties[n], t.properties[n], "Column alteration outside profile");
      assert.deepEqual(expected, order, "Reordering blocked");
      for (const [n, i] of Object.entries(a.indexes || {}))
        assert.deepEqual(i, t.indexes?.[n], "Index drop or modification blocked");
      if (!pg) assert.deepEqual(a.indexes, t.indexes);
    }
    if (pg)
      for (const [n, i] of Object.entries(t.indexes || {}))
        if (!a?.indexes?.[n]) indexes.push(index(k, n, i));
  }
  lines.push(...fks, ...indexes);
  for (const group of ["materializedViews", "views"])
    for (const [k, v] of Object.entries(d[group] || {})) {
      ident(v.name || k);
      supported(
        v,
        "name id owner query dependsOn properties propertyOrder actions " +
          (group === "materializedViews" ? "extension materialization" : "security"),
      );
      assert(
        !v.actions?.length && (!v.owner || (pg && v.owner.principal === "postgres")),
        "Unsupported view owner or actions",
      );
      for (const p of v.dependsOn || []) {
        assert(p.startsWith("#/tables/") || (pg && p.startsWith("#/functions/")));
        resolve(d, p);
      }
      const query = expr(v.query.trim().replace(/;$/, ""));
      if (group === "views" && !previous?.views?.[k]) {
        assert(
          !v.security || (pg && ["invoker", "definer"].includes(v.security)),
          "Unsupported view security",
        );
        views.push(
          "CREATE OR REPLACE VIEW " +
            table(v.name || k) +
            (v.security === "invoker" ? " WITH (security_invoker = true)" : "") +
            " AS " +
            query,
        );
      } else if (group === "materializedViews" && !previous?.[group]?.[k]) {
        assert(!pg);
        const engine = require("../../../tools/src/internal/clickhouse.cjs").renderStorage(
          v,
          k,
          ident,
          expr,
        );
        lines.push(
          "CREATE MATERIALIZED VIEW " + table(v.name || k) + " " + engine + " AS " + query,
        );
        reviews.push({
          kind: "historical coverage",
          view: k,
          message: "No old rows are populated by this DDL.",
        });
      }
    }
  const files = {};
  if (lines.length)
    files[previous ? "V2__upgrade.sql" : "V1__schema.sql"] = lines.join(";\n\n") + ";\n";
  if (views.length) files["R__views.sql"] = views.join(";\n\n") + ";\n";
  return { files, reviews };
}
module.exports = { generate };

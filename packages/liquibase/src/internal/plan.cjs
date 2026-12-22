// Plan a delta between two trusted, resolved DBAPI catalog exports.
// No SQL history, database connection or fixture data participates in planning.
const { isDeepStrictEqual: eq } = require("node:util");
const { createHash } = require("node:crypto");
const { escape, resolve } = require("../../../tools/src/internal/references.cjs");
const { compact } = require("../../../tools/src/internal/flags.cjs");
const ptr = (...keys) => "#/" + keys.map(escape).join("/");
const hash = (x) => createHash("sha256").update(JSON.stringify(x)).digest("hex");
const omit = (o, keys) => Object.fromEntries(Object.entries(o).filter(([k]) => !keys.includes(k)));
const union = (a = {}, b = {}) => [...new Set([...Object.keys(a), ...Object.keys(b)])].sort();
const sameShape = (a, b) => eq(omit(a, ["id", "name"]), omit(b, ["id", "name"]));
const { foreignKeyMap } = require("../../../tools/src/internal/foreign-keys.mjs");
const { identifier } = require("../../../tools/src/internal/identifiers.mjs");
function expr(s) {
  // A deliberately narrow input profile, not a SQL sandbox.
  if (typeof s !== "string" || !s.trim() || /;|--|\/\*/.test(s))
    throw Error("Expected single native expression");
  return s;
}
function plan(before, after, approvals = [], verifiedScopes = []) {
  const { toCatalogModel } = require("../../../tools/src/internal/format.mjs");
  const a = compact(toCatalogModel(before)),
    b = compact(toCatalogModel(after)),
    db = b.database.type,
    pg = db === "postgresql";
  if (
    !["postgresql", "clickhouse"].includes(db) ||
    a.dbapi !== "0.1.0" ||
    a.dbapi !== b.dbapi ||
    !eq(a.database, b.database) ||
    !b.database.defaultNamespace
  )
    throw Error("Incompatible dialect, scope or DBAPI version");
  for (const x of [a, b])
    if (
      require("../../../tools/src/internal/validation.cjs").bindings(x, (p) => resolve(x, p)).length
    )
      throw Error("External validation requires a separate verified writer migration");
  const schema = b.database.defaultNamespace;
  const ident = (name) => identifier(name, pg);
  const qualified = (name) => ident(schema) + "." + ident(name);
  const changes = [],
    blockers = [],
    notes = [];
  const block = (path, reason) => blockers.push({ path, reason });
  const note = (path, reason) => notes.push({ path, reason });
  const add = (path, kind, sql, details = {}) => changes.push({ path, kind, sql, ...details });
  const modeled = ["info", "tables", "views", "materializedViews"];
  for (const k of union(a, b))
    if (!modeled.includes(k) && !eq(a[k], b[k]))
      block(ptr(k), "Unsupported collection or contract change");
  for (const key of union(a.tables, b.tables)) {
    const t = a.tables?.[key],
      u = b.tables?.[key],
      path = ptr("tables", key);
    if (!t || !u) {
      block(path, "Table creation, removal or move needs a separate plan");
      continue;
    }
    const table = qualified(u.name || key);
    if (t.namespace || u.namespace) {
      block(path, "Namespace override outside this profile");
      continue;
    }
    const clean = (x) => omit(x, ["properties", "indexes", "propertyOrder"]);
    for (const k of union(clean(t), clean(u)))
      if (!eq(clean(t)[k], clean(u)[k])) block(path + "/" + escape(k), "Unsupported table change");
    if (!eq(foreignKeyMap(t, path), foreignKeyMap(u, path))) {
      block(path, "Foreign key changes require a separate plan");
      continue;
    }
    const old = t.properties,
      next = u.properties;
    for (const fields of [old, next]) {
      const ids = Object.values(fields)
        .map((c) => c.id)
        .filter(Boolean);
      if (new Set(ids).size !== ids.length) block(path, "Duplicate column ID");
    }
    const removed = Object.keys(old).filter((k) => !Object.hasOwn(next, k));
    const added = Object.keys(next).filter((k) => !Object.hasOwn(old, k));
    if (u.propertyOrder) {
      const rank = new Map(u.propertyOrder.map((ref, i) => [ref, i]));
      const pos = (n) => rank.get(path + "/properties/" + escape(n));
      added.sort((a, b) => pos(a) - pos(b));
    }
    const physical = (k, p) => p.name || k;
    const match = (x, y) => (x.id || y.id ? !!x.id && x.id === y.id : sameShape(x, y));
    const used = new Set();
    const renamed = new Map();
    for (const k of Object.keys(old)) {
      const col = old[k],
        p = path + "/properties/" + escape(k);
      let dest = k;
      if (!Object.hasOwn(next, k)) {
        const candidates = added.filter((n) => match(col, next[n]));
        if (!candidates.length) continue;
        dest = candidates[0];
        if (
          candidates.length !== 1 ||
          removed.filter((n) => match(old[n], next[dest])).length !== 1
        ) {
          block(p, "Ambiguous rename. Supply stable IDs");
          continue;
        }
        used.add(dest);
      }
      const target = next[dest];
      if (!sameShape(col, target) || col.id !== target.id) {
        block(p, "Column alteration needs an explicit conversion and backfill policy");
        continue;
      }
      const from = physical(k, col),
        to = physical(dest, target);
      renamed.set(k, dest);
      if (from !== to) {
        if (
          !col.id &&
          k !== dest &&
          !approvals.includes(p + "->" + path + "/properties/" + escape(dest))
        ) {
          block(p, "Review inferred rename");
          continue;
        }
        add(p, "rename", `ALTER TABLE ${table} RENAME COLUMN ${ident(from)} TO ${ident(to)}`, {
          to: path + "/properties/" + escape(dest),
          basis: col.id ? "stable ID" : k === dest ? "same key" : "unique identical definition",
        });
      }
    }
    for (const k of removed.filter((k) => !added.some((n) => match(old[k], next[n])))) {
      const p = path + "/properties/" + escape(k);
      if (!verifiedScopes.includes(path + "/properties")) {
        block(p, "Verify both column inventories before removal");
        continue;
      }
      if (!approvals.includes(p)) {
        block(p, "Destructive drop requires a reviewed pointer");
        continue;
      }
      add(p, "drop", `ALTER TABLE ${table} DROP COLUMN ${ident(physical(k, old[k]))}`, {
        irreversible: true,
      });
    }
    for (const k of added.filter((k) => !used.has(k))) {
      const c = next[k],
        p = path + "/properties/" + escape(k);
      const literal = c.default?.literal;
      const scalar =
        typeof literal === "string" || typeof literal === "boolean" || Number.isFinite(literal);
      if (
        !c.type ||
        c.type.startsWith("#/") ||
        Object.keys(omit(c, ["name", "id", "type", "nullable", "default"])).length ||
        (c.default &&
          ((!scalar && typeof c.default.expression !== "string") ||
            Object.keys(c.default).length !== 1)) ||
        (!pg && !!c.nullable !== /^Nullable\(/.test(c.type)) ||
        (!c.nullable && !c.default)
      ) {
        block(p, "Unsupported column or missing population policy");
        continue;
      }
      const value =
        typeof literal === "string" ? "'" + literal.replaceAll("'", "''") + "'" : String(literal);
      const def = c.default ? " DEFAULT " + (scalar ? value : expr(c.default.expression)) : "";
      add(
        p,
        "add",
        `ALTER TABLE ${table} ADD COLUMN ${ident(physical(k, c))} ${expr(c.type)}${def}${pg && !c.nullable ? " NOT NULL" : ""}`,
      );
    }
    if (t.propertyOrder || u.propertyOrder) {
      const ids = (props) =>
        Object.keys(props)
          .map((n) => path + "/properties/" + escape(n))
          .sort();
      const valid = (order, props) => Array.isArray(order) && eq([...order].sort(), ids(props));
      const names = new Map(Object.keys(old).map((n) => [path + "/properties/" + escape(n), n]));
      const expected = (t.propertyOrder ?? [])
        .map((p) => names.get(p))
        .map((n) => renamed.get(n) ?? n)
        .filter((n) => Object.hasOwn(next, n))
        .concat(added.filter((n) => !used.has(n)))
        .map((n) => path + "/properties/" + escape(n));
      if (
        !valid(t.propertyOrder, old) ||
        !valid(u.propertyOrder, next) ||
        !eq(expected, u.propertyOrder)
      )
        block(
          path + "/propertyOrder",
          "Order must follow existing columns, renames and appended columns",
        );
    }
    for (const n of union(t.indexes, u.indexes)) {
      const i = u.indexes?.[n],
        p = path + "/indexes/" + escape(n);
      if (eq(t.indexes?.[n], i)) continue;
      if (!pg || t.indexes?.[n] || !i?.keys?.length) {
        block(p, "Unsupported index operation");
        continue;
      }
      if (
        Object.keys(
          omit(i, [
            "name",
            "id",
            "method",
            "keys",
            "unique",
            "where",
            "include",
            "nullsNotDistinct",
          ]),
        ).length ||
        (i.nullsNotDistinct && !i.unique) ||
        i.keys.some((term) =>
          term.nativeTerm
            ? Object.keys(term).length !== 1
            : Object.keys(omit(term, ["field", "direction", "nulls"])).length ||
              (term.direction && !["asc", "desc"].includes(term.direction)) ||
              (term.nulls && !["first", "last"].includes(term.nulls)) ||
              !term.field,
        )
      ) {
        block(p, "Unsupported index term or option");
        continue;
      }
      const field = (ref) => {
        if (!ref.startsWith(path + "/properties/") || ref.split("/").length !== 5)
          throw Error("Nonlocal index field");
        const column = resolve(b, ref);
        return ident(
          column.name ||
            decodeURIComponent(ref.split("/").pop()).replaceAll("~1", "/").replaceAll("~0", "~"),
        );
      };
      const keys = i.keys.map((term) => {
        if (term.nativeTerm) return expr(term.nativeTerm);
        return (
          field(term.field) +
          (term.direction ? " " + term.direction : "") +
          (term.nulls ? " NULLS " + term.nulls : "")
        );
      });
      const include = i.include?.length ? " INCLUDE (" + i.include.map(field).join(", ") + ")" : "";
      const nulls = i.nullsNotDistinct ? " NULLS NOT DISTINCT" : "";
      add(
        p,
        "index",
        `CREATE ${i.unique ? "UNIQUE " : ""}INDEX ${ident(i.name || n)} ON ${table} USING ${ident(i.method || "btree")} (${keys.join(", ")})${include}${nulls}${i.where ? " WHERE " + expr(i.where) : ""}`,
      );
    }
  }
  for (const group of ["views", "materializedViews"])
    for (const k of union(a[group], b[group])) {
      const path = ptr(group, k),
        v = b[group]?.[k];
      if (eq(a[group]?.[k], v)) continue;
      if (
        a[group]?.[k] ||
        !v ||
        v.namespace ||
        !v.query ||
        !v.dependsOn?.length ||
        v.dependsOn.some((p) => !p.startsWith("#/tables/") || !resolve(b, p))
      ) {
        block(path, "Only new views with table dependencies are supported");
        continue;
      }
      if (
        v.actions?.length ||
        (v.owner && (!pg || v.owner.principal !== "postgres")) ||
        Object.keys(
          omit(v, [
            "name",
            "id",
            "owner",
            "query",
            "dependsOn",
            "properties",
            "propertyOrder",
            "actions",
            ...(group === "materializedViews" ? ["extension", "materialization"] : []),
          ]),
        ).length ||
        (v.extension && v.extension.language !== "sql")
      ) {
        block(path, "Unsupported view metadata or enabled actions");
        continue;
      }
      if (group === "views")
        add(
          path,
          "view",
          `CREATE VIEW ${qualified(v.name || k)} AS ${expr(v.query.trim().replace(/;$/, ""))}`,
        );
      else if (!pg) {
        try {
          const storage = require("../../../tools/src/internal/clickhouse.cjs").renderStorage(
            v,
            k,
            ident,
            expr,
          );
          add(
            path,
            "materializedView",
            `CREATE MATERIALIZED VIEW ${qualified(v.name || k)} ${storage} AS ${expr(v.query)}`,
          );
        } catch (e) {
          block(path, e.message);
          continue;
        }
        note(path, "No historical backfill inferred. Check pre-existing rows.");
      } else block(path, "Unsupported materialized view");
    }
  const databaseChangeLog = changes.map(({ sql, kind, path }) => ({
    changeSet: {
      id: kind + "-" + hash([db, a.info?.version, b.info?.version, path, sql]).slice(0, 16),
      author: "dbapi",
      dbms: db,
      ...(!pg ? { runInTransaction: false } : {}),
      changes: [{ sql: { splitStatements: false, sql } }],
    },
  }));
  return {
    db,
    from: a.info?.version,
    to: b.info?.version,
    changes,
    blockers,
    notes,
    changelog: blockers.length ? null : { databaseChangeLog },
  };
}
module.exports = { plan };

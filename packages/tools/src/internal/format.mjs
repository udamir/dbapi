import { derived } from "./unique-allocation.mjs";
// Boundary between the PG/CH catalog projections and the public DBAPI document.
// Only traverse known declaration positions. Defaults and provider data are opaque.
import { compact, expand } from "./compact.mjs";
import { identifier } from "./identifiers.mjs";
import { foreignKeys, attachForeignKey } from "./foreign-keys.mjs";
const entries = (obj) => Object.entries(obj ?? {});
const esc = (s) => encodeURIComponent(s.replaceAll("~", "~0").replaceAll("/", "~1"));
const last = (ref) =>
  decodeURIComponent(ref.split("/").at(-1)).replaceAll("~1", "/").replaceAll("~0", "~");
const ok = (condition, msg) => {
  if (!condition) throw Error(msg);
};
export const member = (map, k, v) => {
  ok(k && !Object.hasOwn(map, k), "Duplicate or empty key " + k);
  Object.defineProperty(map, k, { value: v, configurable: true, enumerable: true, writable: true });
};
const expressions = {
  query: "$query",
  where: "$where",
  body: "$body",
  when: "$when",
  using: "$using",
};
export function sqlPayload(value, language = "sql", engine) {
  if (
    value &&
    typeof value === "object" &&
    "language" in value &&
    "expression" in value &&
    Object.keys(value).length === 2
  ) {
    language = value.language;
    value = value.expression;
  }
  if (engine && language !== "sql") {
    const supported =
      engine === "postgresql"
        ? ["postgres", "postgresql", "postgresql-sql"]
        : ["clickhouse", "clickhouse-sql"];
    ok(supported.includes(language), "Incompatible SQL expression language for " + engine);
  }
  ok(
    ["sql", "postgresql", "clickhouse", "postgres", "postgresql-sql", "clickhouse-sql"].includes(
      language,
    ) &&
      typeof value === "string" &&
      value.trim(),
    "Expected SQL expression",
  );
  return value;
}
function convert(doc, out) {
  const d = structuredClone(doc);
  const sql = (v) => sqlPayload(v, d.database.language, d.database.type);
  // A constraint's explicit name can distinguish an anonymous derived key.
  // Never elide it here or rewrite keys to match an alias.
  for (const kind of [
    "namespaces",
    "enums",
    "tables",
    "views",
    "materializedViews",
    "foreignTables",
    "functions",
  ]) {
    for (const [k, item] of entries(d[kind])) {
      if (item.name === k) delete item.name;
      for (const key of ["properties", "indexes", "parameters", "policies"])
        for (const [keyName, member] of entries(item[key]))
          if (member.name === keyName) delete member.name;
    }
  }
  const ext = (o, formula) => {
    if (formula && out && "expression" in o) {
      o[formula] = o.expression;
      delete o.expression;
    } else if (formula && !out && formula in o) {
      o.expression = sql(o[formula]);
      delete o[formula];
    }
    if (out && o.extension) {
      const { language, value } = o.extension;
      o.$ext = language === "sql" ? value : { language, expression: value };
      delete o.extension;
    } else if (!out && "$ext" in o) {
      o.extension = { language: "sql", value: sql(o.$ext) };
      delete o.$ext;
    }
    for (const [a, b] of entries(expressions)) {
      if (out && a in o) {
        o[b] = o[a];
        delete o[a];
      }
      if (!out && b in o) {
        o[a] = sql(o[b]);
        delete o[b];
      }
    }
  };
  // Native lists are opaque ordered SQL terms. Only their owner supplies
  // delimiters. Never split a function argument list or treat SQL as a key.
  const nativeList = (owner, key) => {
    const field = "$" + key;
    if (out || !(field in owner)) return;
    ok(!(key in owner), "Use either " + key + " or " + field);
    const value = owner[field];
    const wrapped = value && typeof value === "object" && !Array.isArray(value);
    const list = wrapped ? value.expression : value;
    ok(
      !wrapped || (typeof value.language === "string" && Object.keys(value).length === 2),
      "Invalid " + field + " override",
    );
    ok(Array.isArray(list) && list.length, "Empty or invalid " + field);
    owner[key] = list.map((term) => {
      ok(typeof term === "string", "Expected one SQL term per " + field + " item");
      return { nativeTerm: sql(wrapped ? { language: value.language, expression: term } : term) };
    });
    delete owner[field];
  };
  for (const [k, e] of entries(d.enums)) {
    if (out && e.values) {
      e.enum = (e.order?.map(last) ?? Object.keys(e.values)).map((n) => e.values[n].value);
      delete e.values;
      delete e.order;
    } else if (!out && e.enum) {
      e.values = Object.fromEntries(e.enum.map((value) => [value, { value }]));
      e.order = e.enum.map((value) => "#/enums/" + esc(k) + "/values/" + esc(value));
      delete e.enum;
    }
  }
  for (const group of ["tables", "views", "materializedViews", "foreignTables"])
    for (const [k, t] of entries(d[group])) {
      const root = "#/" + group + "/" + esc(k),
        ref = (n) => root + "/properties/" + esc(n);
      const local = out ? last : ref;
      const compiled = out ? foreignKeys(t, root) : [];
      if (out) delete t.keys;
      const mapFields = (o) => {
        for (const key of ["fields", "include", "deleteFields"])
          if (Array.isArray(o[key])) o[key] = o[key].map(local);
        if (o.field) o.field = local(o.field);
        if (o.path?.field) o.path.field = local(o.path.field);
      };
      const behavior = (o) => {
        if (out && o.validation) {
          if (o.validation.state === "unvalidated")
            o.extension = { language: "sql", value: "NOT VALID" };
          delete o.validation;
        } else if (!out) {
          const notValid = "$ext" in o && sql(o.$ext).trim().toUpperCase() === "NOT VALID";
          ok(!notValid || d.database.type === "postgresql", "NOT VALID requires PostgreSQL");
          o.validation =
            d.database.type === "clickhouse"
              ? { mode: "native", enforcement: "newWritesOnly" }
              : { mode: "native", state: notValid ? "unvalidated" : "validated" };
          if (notValid) delete o.$ext;
        }
        ext(o, "$check");
        mapFields(o);
      };
      ext(t);
      for (const obj of [t.storage, t.materialization?.storage]) if (obj) ext(obj);
      for (const rule of Object.values(t.lifecycle ?? {})) ext(rule, "$at");
      if (t.partitioning) {
        const part = t.partitioning;
        ext(part);
        if (out && part.expression) {
          part.$terms = [part.expression];
          delete part.expression;
        }
        nativeList(part, "terms");
        for (const term of part.terms ?? []) mapFields(term);
      }
      for (const layout of [t.layout, t.materialization?.storage?.layout]) {
        if (!layout) continue;
        for (const key of ["primaryKey", "orderBy", "clusterBy", "shardBy"]) {
          nativeList(layout, key);
          for (const term of layout[key] ?? []) mapFields(term);
        }
      }
      for (const [, idx] of entries(t.indexes)) {
        ext(idx);
        mapFields(idx);
        nativeList(idx, "keys");
        if (out && idx.keys?.some((v) => v.expression || v.extension)) {
          const pg = d.database.type === "postgresql";
          idx.$keys = idx.keys.map((v) => {
            const key = v.field && last(v.field);
            const term = key
              ? identifier(t.properties[key].name ?? key, pg)
              : pg
                ? "(" + v.expression + ")"
                : v.expression;
            return (
              term +
              (v.extension ? " " + identifier(v.extension.value, pg) : "") +
              (v.direction ? " " + v.direction.toUpperCase() : "") +
              (v.nulls ? " NULLS " + v.nulls.toUpperCase() : "")
            );
          });
          delete idx.keys;
        } else if (idx.keys)
          idx.keys = idx.keys.map((v) => {
            if (typeof v === "string") return out ? v : { field: ref(v) };
            mapFields(v);
            ext(v);
            return out && v.field && Object.keys(v).length === 1 ? v.field : v;
          });
      }
      const fks = [];
      for (const [n, p] of entries(t.properties)) {
        ext(p);
        if (p.generation) ext(p.generation, "$compute");
        if (out && p.default && typeof p.default === "object") {
          if (Object.hasOwn(p.default, "literal")) p.default = p.default.literal;
          else if (Object.hasOwn(p.default, "expression")) {
            p.$default = p.default.expression;
            delete p.default;
          }
        } else if (!out) {
          if (Object.hasOwn(p, "default")) p.default = { literal: p.default };
          if ("$default" in p) {
            p.default = { expression: sql(p.$default) };
            delete p.$default;
          }
          for (const [key, fk] of entries(p.foreignKeys)) {
            const { references, fields, ...opts } =
              typeof fk === "string" ? { references: fk } : fk;
            const arr = Array.isArray(references) ? references.flatMap((o) => entries(o)) : null;
            const src = arr ? arr.map((a) => a[0]) : (fields ?? [n]);
            let dst = arr ? arr.map((a) => a[1]) : [references];
            if (typeof references === "string" && /^#\/tables\/[^/]+$/.test(references)) {
              opts.implicit = true;
              const parent = doc.tables[last(references)];
              const pk = primaryFields(parent);
              ok(pk?.length === src.length, "Unresolved implicit target");
              dst = pk.map((x) => references + "/properties/" + esc(x));
            }
            dst = dst.map((x) => (x.startsWith("#/") ? x : ref(x)));
            const base = last(dst[0].split("/properties/")[0]);
            if (!derived(key, base)) opts.name ??= key;
            behavior(opts);
            fks.push([src.map(ref), dst, opts]);
          }
        }
        delete p.foreignKeys;
      }
      if (t.lifecycleOrder)
        t.lifecycleOrder = t.lifecycleOrder.map((n) =>
          out ? last(n) : root + "/lifecycle/" + esc(n),
        );
      if (t.temporal?.period) t.temporal.period = t.temporal.period.map(local);
      if (t.propertyOrder) t.propertyOrder = t.propertyOrder.map(local);
      for (const [src, dst, opts] of fks) attachForeignKey(t, src, dst, opts);
      for (const { fields, targets, target, implicit, ...opts } of compiled) {
        behavior(opts);
        const refs = targets.map((x) => (target === root ? last(x) : x));
        const name = opts.name ?? last(target);
        if (opts.name && !derived(name, last(target))) delete opts.name;
        if (implicit && fields.length > 1) opts.fields = fields.map(last);
        const references = implicit
          ? target
          : refs.length === 1
            ? refs[0]
            : refs.map((x, i) => ({ [last(fields[i])]: x }));
        const map = (t.properties[last(fields[0])].foreignKeys ??= {});
        member(
          map,
          name,
          typeof references === "string" && !Object.keys(opts).length
            ? references
            : { references, ...opts },
        );
      }
      const old = t.constraints;
      delete t.constraints;
      if (out) {
        for (const [name, c] of entries(old)) {
          const { kind, ...rest } = c;
          behavior(rest);
          if (!rest.fields?.length) delete rest.fields;
          const group = kind === "check" ? "checks" : kind;
          if (kind === "unique" && derived(name, rest.fields.join("_"))) rest.name = name;
          const val = rest.fields && Object.keys(rest).length === 1 ? rest.fields : rest;
          member(((t.constraints ??= {})[group] ??= {}), name, val);
        }
      } else {
        const rules = constraintList({ ...t, constraints: old });
        const reserved = new Set(rules.map(([name]) => name));
        let i = 0;
        for (const [name, kind, c] of rules) {
          const props = { ...c };
          behavior(props);
          let key = name;
          if (!name) {
            props.anonymous = true;
            do {
              key = "anonymous_" + i++;
            } while (reserved.has(key));
          }
          member((t.constraints ??= {}), key, { kind, ...props });
        }
        for (const p of Object.values(t.properties ?? {})) {
          delete p.primaryKey;
          delete p.unique;
          delete p.checks;
        }
        delete t.checks;
      }
    }
  return d;
}
export const fromCatalogModel = (d) => compact(convert(d, true));
export const toCatalogModel = (d) => convert(expand(d), false);
export { derived };
export function primaryFields(t) {
  if (!t) return;
  const pk = t.constraints?.primaryKey;
  if (Array.isArray(pk)) return pk;
  if (Array.isArray(pk?.fields) && pk.fields.length > 1) return pk.fields;
  if (pk) {
    const detail = Object.values(pk)[0];
    return Array.isArray(detail) ? detail : detail?.fields;
  }
  const p = entries(t.properties).find(([, v]) => v.primaryKey);
  if (p) return [p[0]];
}
export function constraintList(t) {
  const list = [];
  for (const [n, p] of entries(t.properties)) {
    for (const kind of ["primaryKey", "unique"])
      if (p[kind]) {
        for (const opt of Array.isArray(p[kind]) ? p[kind] : [p[kind]])
          list.push([null, kind, { fields: [n], ...(opt === true ? {} : opt) }]);
      }
    for (const check of p.checks ?? []) list.push([null, "check", { ...check, fields: [n] }]);
  }
  for (const c of t.checks ?? []) list.push([null, "check", c]);
  for (const [kind, map] of entries(t.constraints)) {
    if (
      kind === "primaryKey" &&
      (Array.isArray(map) || (Array.isArray(map.fields) && map.fields.length > 1))
    ) {
      list.push([null, kind, Array.isArray(map) ? { fields: map } : map]);
      continue;
    }
    if (!["unique", "checks", "primaryKey"].includes(kind)) {
      list.push([map.name ?? kind, map.kind, map]);
      continue;
    }
    for (const [key, val] of entries(map)) {
      const { name, ...opts } = Array.isArray(val) ? { fields: val } : val;
      const anonymous =
        kind === "unique" && opts.fields?.length > 1 && derived(key, opts.fields.join("_"));
      list.push([name ?? (anonymous ? null : key), kind === "checks" ? "check" : kind, opts]);
    }
  }
  return list;
}

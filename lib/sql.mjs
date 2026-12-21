// Static DDL profile. No evaluation, connection or file access in this module.
import { identifier } from "../tools/identifiers.mjs";
const ensure = (ok, message) => {
  if (!ok) throw Error(message);
};
const escape = (s) => encodeURIComponent(s.replaceAll("~", "~0").replaceAll("/", "~1"));
const tokens =
  /\s+|--[^\n]*|\/\*[\s\S]*?\*\/|'(?:''|[^'])*'|"(?:""|[^"])*"|`(?:``|[^`])*`|[a-zA-Z_][\w$]*|[0-9]+|[^'"\s`]/gy;
function scan(source) {
  const result = [];
  let i = 0,
    depth = 0;
  while (i < source.length) {
    tokens.lastIndex = i;
    const raw = tokens.exec(source)?.[0];
    ensure(
      raw && (!source.startsWith("/*", i) || raw.endsWith("*/")),
      "Unterminated quote or comment at " + i,
    );
    ensure(
      !raw.startsWith("/*") || !raw.slice(2).includes("/*"),
      "Nested comments require catalog replay",
    );
    ensure(
      !["$", "\\"].includes(raw) && !(raw.startsWith("'") && raw.includes("\\")),
      "Escapes and dollar quotes require catalog replay",
    );
    i += raw.length;
    if (/^\s|^--|^\/\*/.test(raw)) continue;
    if (raw === ")" || raw === "]") depth--;
    ensure(depth >= 0, "Unexpected " + raw);
    result.push({ raw, upper: raw.toUpperCase(), depth, start: i - raw.length, end: i });
    if (raw === "(" || raw === "[") depth++;
  }
  ensure(!depth, "Unclosed parentheses or brackets");
  return result;
}
function parts(s, delimiter) {
  const out = [];
  let start = 0;
  for (const t of scan(s))
    if (!t.depth && t.raw === delimiter) {
      out.push(s.slice(start, t.start).trim());
      start = t.end;
    }
  out.push(s.slice(start).trim());
  return out;
}
function put(map, key, v) {
  ensure(key && !Object.hasOwn(map, key), "Empty or duplicate declaration " + key);
  Object.defineProperty(map, key, {
    value: v,
    enumerable: true,
    configurable: true,
    writable: true,
  });
}
// Split only top-level clauses. Nested calls and quoted strings stay intact.
function storageClauses(source) {
  const tokens = scan(source).filter((t) => !t.depth);
  const cuts = [];
  for (const [i, t] of tokens.entries()) {
    if (["PARTITION", "ORDER", "PRIMARY"].includes(t.upper) &&
        tokens[i + 1]?.upper === (t.upper === "PRIMARY" ? "KEY" : "BY"))
      cuts.push({ key: t.upper, start: t.start, end: tokens[i + 1].end });
    if (["TTL", "SETTINGS"].includes(t.upper)) cuts.push({ key: t.upper, ...t });
  }
  const engine = source.slice(0, cuts[0]?.start).trim();
  ensure(/^ENGINE\s*=\s*\w+(?:\s*\([\s\S]*\))?$/i.test(engine), "Expected ClickHouse ENGINE");
  const clauses = { engine };
  for (const [i, c] of cuts.entries()) {
    const value = source.slice(c.end, cuts[i + 1]?.start).trim();
    ensure(value && !Object.hasOwn(clauses, c.key), "Invalid " + c.key);
    clauses[c.key] = value;
  }
  return clauses;
}
const dialects = ["postgresql", "clickhouse"];
export function fromSql(sql, engine = "postgresql", options = {}) {
  ensure(dialects.includes(engine), "Choose postgresql or clickhouse");
  const pg = engine === "postgresql";
  const db = { type: engine };
  for (const key of ["name", "version"])
    if (options[key] && options[key] !== "unknown") db[key] = options[key];
  const doc = { dbapi: "0.1.0", database: db };
  if (options.info) doc.info = options.info;
  const ident = (token) => {
    const s = token?.raw || "";
    if (/^["`]/.test(s)) {
      ensure(!pg || s[0] === '"', "PostgreSQL requires double quotes");
      return s.slice(1, -1).replaceAll(s[0] + s[0], s[0]);
    }
    ensure(/^[a-z_][\w$]*$/i.test(s), "Expected identifier, received " + s);
    return pg ? s.toLowerCase() : s;
  };
  function relation(ts) {
    const first = ident(ts.shift());
    if (ts[0]?.raw !== ".") return { name: first };
    ts.shift();
    return { namespace: first, name: ident(ts.shift()) };
  }
  function key(r) {
    return r.namespace ? r.namespace + "." + r.name : r.name;
  }
  function addColumn(t, k, fragment) {
    const ts = scan(fragment),
      name = ident(ts.shift());
    ensure(!/^(IF|EXISTS|ONLY|TEMPORARY)$/i.test(name), "Unsupported DDL modifier " + name);
    ensure(
      !/^(PRIMARY|UNIQUE|CHECK|FOREIGN|CONSTRAINT|INDEX|PROJECTION|LIKE)$/i.test(name),
      "Use catalog replay for table member " + name,
    );
    const top = ts.filter((t) => !t.depth);
    let i = top.findIndex((t) =>
      /^(DEFAULT|NOT|NULL|PRIMARY|UNIQUE|CONSTRAINT|REFERENCES|CHECK|GENERATED|COLLATE|MATERIALIZED|ALIAS|CODEC|TTL|COMMENT|EPHEMERAL)$/i.test(
        t.raw,
      ),
    );
    if (i < 0) i = top.length;
    ensure(i, "Missing type on " + name);
    ensure(
      !top
        .slice(0, i)
        .some((t) =>
          ["DROP", "ADD", "ALTER", "RENAME", "MODIFY", "SET", "RESET", "AFTER", "FIRST"].includes(
            t.upper,
          ),
        ),
      "Unsupported ALTER clause",
    );
    const p = { type: fragment.slice(top[0].start, top[i - 1].end) };
    let nullable = pg || /^(?:LowCardinality\()?Nullable\(/i.test(p.type);
    while (i < top.length) {
      const word = top[i++].upper;
      if (pg && word === "NOT" && top[i]?.upper === "NULL") {
        nullable = false;
        i++;
      } else if (pg && word === "NULL") nullable = true;
      else if (pg && (word === "UNIQUE" || (word === "PRIMARY" && top[i++]?.upper === "KEY"))) {
        const primary = word === "PRIMARY";
        if (primary) nullable = false;
        put((t.constraints ??= {}), primary ? t.name + "_pkey" : t.name + "_" + name + "_key", {
          kind: primary ? "primaryKey" : "unique",
          fields: ["#/tables/" + escape(k) + "/properties/" + escape(name)],
        });
      } else if (word === "DEFAULT" && top[i]) {
        const start = i++;
        while (
          i < top.length &&
          !/^(NOT|PRIMARY|UNIQUE|CONSTRAINT|REFERENCES|CHECK|GENERATED|COLLATE|COMMENT|CODEC|TTL)$/.test(
            top[i].upper,
          )
        )
          i++;
        p.default = { expression: fragment.slice(top[start].start, top[i - 1].end) };
      } else throw Error("Unsupported column clause " + word + " on " + name);
    }
    if (nullable) p.nullable = true;
    put(t.properties, name, p);
    t.propertyOrder.push("#/tables/" + escape(k) + "/properties/" + escape(name));
  }
  for (const [index, s] of parts(sql, ";").entries()) {
    const ts = scan(s);
    if (!ts.length) continue;
    try {
      const take = (word) => ts[0]?.upper === word && ts.shift();
      const need = (word) => ensure(take(word), "Expected " + word);
      const group = () => {
        const open = take("("),
          end = ts.findIndex((t) => t.depth === 0 && t.raw === ")");
        ensure(open && end !== -1, "Expected a parenthesized list");
        return s.slice(open.end, ts.splice(0, end + 1).pop().start);
      };
      const rest = () => (ts.length ? s.slice(ts[0].start, ts.splice(0).pop().end) : "");
      if (take("ALTER")) {
        need("TABLE");
        const k = key(relation(ts));
        ensure(Object.hasOwn(doc.tables || {}, k), "Unknown table " + k);
        need("ADD");
        take("COLUMN");
        addColumn(doc.tables[k], k, rest());
      } else {
        need("CREATE");
        if (take(pg ? "SCHEMA" : "DATABASE")) {
          const name = ident(ts.shift());
          put((doc.namespaces ??= {}), name, { name });
        } else if (take("TABLE")) {
          const r = relation(ts),
            k = key(r),
            t = { ...r, properties: {}, propertyOrder: [] };
          put((doc.tables ??= {}), k, t);
          for (const f of parts(group(), ",")) {
            const words = scan(f);
            if (pg && words[0]?.upper === "CONSTRAINT") {
              const name = ident(words[1]);
              const kind = words[2]?.upper === "UNIQUE" ? "unique" : "primaryKey";
              const i = kind === "unique" ? 3 : 4;
              ensure(
                (i === 3 || (words[2]?.upper === "PRIMARY" && words[3]?.upper === "KEY")) &&
                  words[i]?.raw === "(" &&
                  words.at(-1)?.raw === ")",
                "Expected named primary or unique key",
              );
              const fields = parts(f.slice(words[i].end, words.at(-1).start), ",").map((part) => {
                const names = scan(part);
                ensure(names.length === 1, "Expected simple column name");
                return "#/tables/" + escape(k) + "/properties/" + escape(ident(names[0]));
              });
              put((t.constraints ??= {}), name, { kind, fields });
            } else addColumn(t, k, f);
          }
          for (const c of Object.values(t.constraints || {}))
            for (const ref of c.fields) {
              const name = Object.keys(t.properties).find(
                (n) => ref === "#/tables/" + escape(k) + "/properties/" + escape(n),
              );
              ensure(name, "Unknown constraint column " + ref);
              if (c.kind === "primaryKey") delete t.properties[name].nullable;
            }
          if (!pg) {
            const c = storageClauses(rest());
            t.storage = { extension: { language: "sql", value: c.engine } };
            if (c.PARTITION) t.partitioning = { method: "expression", expression: c.PARTITION };
            for (const [clause, key] of [["PRIMARY", "primaryKey"], ["ORDER", "orderBy"]]) {
              if (!c[clause]) continue;
              const value = c[clause], tokens = scan(value);
              const tuple = tokens[0].raw === "(" && tokens.filter((x) => !x.depth).length === 2;
              (t.layout ??= {})[key] = parts(tuple ? value.slice(1, -1) : value, ",").map((item) => {
                const terms = scan(item);
                if (terms.length !== 1) return { expression: item };
                const name = ident(terms[0]);
                ensure(Object.hasOwn(t.properties, name), "Unknown layout column " + name);
                return { field: "#/tables/" + escape(k) + "/properties/" + escape(name) };
              });
            }
            if (c.TTL) {
              ensure(parts(c.TTL, ",").length === 1 && !/\b(TO|GROUP|RECOMPRESS|WHERE)\b/i.test(c.TTL), "Unsupported TTL");
              t.lifecycle = { expiry: { action: "delete", expression: c.TTL.replace(/\s+DELETE$/i, "") } };
            }
            if (c.SETTINGS) t.extension = { language: "sql", value: "SETTINGS " + c.SETTINGS };
          }
        } else if (take("VIEW")) {
          const r = relation(ts);
          need("AS");
          const query = rest();
          ensure(query, "Expected view query");
          put((doc.views ??= {}), key(r), { ...r, query });
        } else if (pg) {
          const unique = !!take("UNIQUE");
          need("INDEX");
          const name = ident(ts.shift());
          need("ON");
          const k = key(relation(ts));
          ensure(Object.hasOwn(doc.tables || {}, k), "Unknown table " + k);
          const method = take("USING") && ident(ts.shift());
          const keys = parts(group(), ",").map((part) => {
            const col = scan(part).filter((t) => !t.depth);
            const term = {};
            if (col[0]?.raw === "(") {
              ensure(col[1]?.raw === ")", "Expected parenthesized index expression");
              term.expression = fragment(part.slice(col[0].end, col[1].start).trim());
              col.splice(0, 2);
            } else {
              const field = ident(col.shift());
              ensure(Object.hasOwn(doc.tables[k].properties, field), "Unknown index column " + field);
              term.field = "#/tables/" + escape(k) + "/properties/" + escape(field);
            }
            if (col.length && !["ASC", "DESC", "NULLS"].includes(col[0].upper)) {
              ident(col[0]);
              term.extension = { language: "sql", value: col.shift().raw };
            }
            if (["ASC", "DESC"].includes(col[0]?.upper)) term.direction = col.shift().upper.toLowerCase();
            if (col[0]?.upper === "NULLS" && ["FIRST", "LAST"].includes(col[1]?.upper)) {
              term.nulls = col[1].upper.toLowerCase();
              col.splice(0, 2);
            }
            ensure(!col.length, "Unsupported index key clause");
            return term;
          });
          const index = { keys };
          if (method) index.method = method;
          if (unique) index.unique = true;
          if (take("WHERE")) index.where = fragment(rest());
          put((doc.tables[k].indexes ??= {}), name, index);
        } else throw Error("Unsupported CREATE statement");
      }
      ensure(!ts.length, "Unsupported trailing clause " + ts[0]?.raw);
    } catch (e) {
      throw Error("Statement " + (index + 1) + " · " + e.message);
    }
  }
  ensure(doc.tables || doc.views || doc.namespaces, "No declarations found");
  return doc;
}
const keys = (obj, allowed) => {
  ensure(obj && typeof obj === "object" && !Array.isArray(obj), "Expected declaration");
  for (const k of Object.keys(obj))
    ensure(allowed.split(" ").includes(k), "Unsupported field " + k);
};
const fragment = (s) => {
  ensure(typeof s === "string" && s.trim() && !s.startsWith("#/"), "Expected SQL fragment");
  const t = scan(s);
  ensure(
    t.length && !t.some((t) => t.raw === ";") && t.at(-1).end === s.trimEnd().length,
    "Expected one SQL fragment",
  );
  return s;
};
const entries = (o) => Object.entries(o || {});
export function toSql(doc) {
  keys(doc, "info database dbapi namespaces tables views");
  ensure(
    doc.dbapi === "0.1.0" &&
      dialects.includes(doc.database?.type),
    "Expected a DBAPI 0.1.0 SQL document",
  );
  keys(doc.database, "type name defaultNamespace version");
  const pg = doc.database.type === "postgresql";
  const quote = (name) => identifier(name, pg);
  const lines = [];
  const full = (k, t) =>
    [t.namespace ?? doc.database.defaultNamespace, t.name ?? k]
      .filter((s) => s !== undefined)
      .map(quote)
      .join(".");
  for (const [k, n] of entries(doc.namespaces)) {
    keys(n, "name id");
    lines.push("CREATE " + (pg ? "SCHEMA " : "DATABASE ") + quote(n.name ?? k));
  }
  for (const [k, t] of entries(doc.tables)) {
    keys(t, "id name namespace properties propertyOrder constraints indexes storage shape" + (!pg ? " layout partitioning extension lifecycle" : ""));
    ensure(!t.shape || t.shape === "closed", "Open table shape");
    const refs = new Map(
      entries(t.properties).map(([name, p]) => [
        "#/tables/" + escape(k) + "/properties/" + escape(name),
        [name, p],
      ]),
    );
    const field = (ref) => {
      ensure(refs.has(ref), "Invalid property pointer " + ref);
      const [name, p] = refs.get(ref);
      return quote(p.name ?? name);
    };
    ensure(t.propertyOrder || refs.size === 1, "Specify propertyOrder for physical reconstruction");
    const order = t.propertyOrder ?? [...refs.keys()];
    ensure(
      refs.size && new Set(order).size === refs.size && order.length === refs.size,
      "Incomplete or duplicate propertyOrder",
    );
    const columns = order.map((ref) => {
      const name = field(ref),
        [, p] = refs.get(ref);
      keys(p, "id name type nullable default");
      ensure(p.nullable === undefined || typeof p.nullable === "boolean", "Invalid nullable");
      ensure(!/^[^#]*#\//.test(p.type), "Resolve named types before SQL generation");
      let text = name + " " + fragment(p.type);
      if (pg && !p.nullable) text += " NOT NULL";
      if (!pg)
        ensure(
          !!p.nullable === /^(?:LowCardinality\()?Nullable\(/i.test(p.type),
          "Nullable flag and ClickHouse type disagree",
        );
      if (p.default !== undefined) {
        keys(p.default, "expression literal");
        ensure(Object.keys(p.default).length === 1, "Choose a literal or expression");
        const v = p.default.literal;
        ensure(
          v === undefined || v === null || ["number", "string", "boolean"].includes(typeof v),
          "Expected scalar literal",
        );
        text +=
          " DEFAULT " +
          (v === undefined
            ? fragment(p.default.expression)
            : typeof v === "string"
              ? fragment("'" + v.replaceAll("'", "''") + "'")
              : String(v));
      }
      return text;
    });
    for (const [name, c] of entries(t.constraints)) {
      keys(c, "name id kind fields");
      ensure(
        pg && ["primaryKey", "unique"].includes(c.kind) && c.fields?.length,
        "Unsupported constraint " + name,
      );
      columns.push(
        "CONSTRAINT " +
          quote(c.name ?? name) +
          " " +
          (c.kind === "primaryKey" ? "PRIMARY KEY" : "UNIQUE") +
          " (" +
          c.fields.map(field).join(", ") +
          ")",
      );
    }
    let stmt = "CREATE TABLE " + full(k, t) + " (\n  " + columns.join(",\n  ") + "\n)";
    if (!pg) {
      keys(t.storage, "extension");
      keys(t.storage.extension, "language value");
      ensure(
        t.storage.extension.language === "sql" && /^ENGINE\s*=/i.test(t.storage.extension.value),
        "Expected SQL engine clause",
      );
      const engine = fragment(t.storage.extension.value);
      ensure(storageClauses(engine).engine === engine, "Expected engine only");
      stmt += "\n" + engine;
      if (t.partitioning) {
        keys(t.partitioning, "method expression");
        ensure(t.partitioning.method === "expression", "Unsupported partitioning");
        stmt += "\nPARTITION BY " + fragment(t.partitioning.expression);
      }
      if (t.layout) {
        keys(t.layout, "orderBy primaryKey");
        for (const [key, clause] of [["primaryKey", "PRIMARY KEY"], ["orderBy", "ORDER BY"]]) {
          if (!t.layout[key]) continue;
          const values = t.layout[key].map((term) => {
            keys(term, "field expression");
            ensure(!!term.field !== !!term.expression, "Expected one layout term");
            return term.field ? field(term.field) : fragment(term.expression);
          });
          ensure(values.length, "Empty layout");
          stmt += "\n" + clause + " " + (values.length === 1 ? values[0] : "(" + values.join(", ") + ")");
        }
      }
      if (t.lifecycle) {
        keys(t.lifecycle, "expiry");
        keys(t.lifecycle.expiry, "action expression");
        ensure(t.lifecycle.expiry.action === "delete", "Unsupported lifecycle");
        stmt += "\nTTL " + fragment(t.lifecycle.expiry.expression);
      }
      if (t.extension) {
        keys(t.extension, "language value");
        ensure(t.extension.language === "sql" && /^SETTINGS /i.test(t.extension.value), "Expected SQL settings");
        stmt += "\n" + fragment(t.extension.value);
      }
    } else ensure(!t.storage, "Unsupported storage");
    lines.push(stmt);
    for (const [name, x] of entries(t.indexes)) {
      keys(x, "name id unique keys method where");
      ensure(
        pg && x.keys?.length && (x.unique === undefined || typeof x.unique === "boolean"),
        "Unsupported index",
      );
      lines.push(
        "CREATE " +
          (x.unique ? "UNIQUE " : "") +
          "INDEX " +
          quote(x.name ?? name) +
          " ON " +
          full(k, t) +
          (x.method ? " USING " + quote(x.method) : "") +
          " (" +
          x.keys
            .map((v) => {
              keys(v, "field expression extension direction nulls");
              ensure(!!v.field !== !!v.expression, "Expected one index term");
              let term = v.field ? field(v.field) : "(" + fragment(v.expression) + ")";
              if (v.extension) {
                keys(v.extension, "language value");
                ensure(
                  v.extension.language === "sql" && /^(?:[a-z_][\w$]*|"(?:[^"]|"")+")$/i.test(v.extension.value),
                  "Expected one PostgreSQL operator class",
                );
                term += " " + v.extension.value;
              }
              if (v.direction) {
                ensure(["asc", "desc"].includes(v.direction), "Invalid index direction");
                term += " " + v.direction.toUpperCase();
              }
              if (v.nulls) {
                ensure(["first", "last"].includes(v.nulls), "Invalid NULL ordering");
                term += " NULLS " + v.nulls.toUpperCase();
              }
              return term;
            })
            .join(", ") +
          ")" + (x.where ? " WHERE " + fragment(x.where) : ""),
      );
    }
  }
  for (const [k, v] of entries(doc.views)) {
    keys(v, "id name namespace query");
    lines.push("CREATE VIEW " + full(k, v) + " AS " + fragment(v.query));
  }
  ensure(lines.length, "No schema declarations");
  return lines.join(";\n\n") + ";\n";
}
export const statements = (sql) => parts(sql, ";").filter((s) => scan(s).length);

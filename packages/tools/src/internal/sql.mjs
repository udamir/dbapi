import { allocateUnique } from "./unique-allocation.mjs";
import { compact, expand } from "./compact.mjs";
// Static DDL profile. No evaluation, connection or file access in this module.
import { constraintList, derived, sqlPayload } from "./format.mjs";
import { checkRevision, links, resolveImplicitParents } from "./links.mjs";
import { identifier } from "./identifiers.mjs";
const ensure = (ok, message) => {
  if (!ok) throw Error(message);
};
const escape = (s) => encodeURIComponent(s.replaceAll("~", "~0").replaceAll("/", "~1"));
const tokens =
  /\s+|--[^\r\n]*|\/\*[\s\S]*?\*\/|'(?:''|[^'])*'|"(?:""|[^"])*"|`(?:``|[^`])*`|[a-zA-Z_][\w$]*|[0-9]+|[^'"\s`]/gy;
function scan(source) {
  ensure(typeof source === "string" && !source.includes("\0"), "Expected SQL text without NUL");
  const result = [],
    closers = [];
  let i = 0;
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
    if (raw === ")" || raw === "]")
      ensure(closers.pop() === raw, "Unexpected " + raw + " at " + (i - raw.length));
    result.push({
      raw,
      upper: raw.toUpperCase(),
      depth: closers.length,
      start: i - raw.length,
      end: i,
    });
    if (raw === "(" || raw === "[") closers.push(raw === "(" ? ")" : "]");
  }
  ensure(!closers.length, "Unclosed parentheses or brackets");
  return result;
}
export function parts(s, delimiter) {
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
    if (
      ["PARTITION", "ORDER", "PRIMARY"].includes(t.upper) &&
      tokens[i + 1]?.upper === (t.upper === "PRIMARY" ? "KEY" : "BY")
    )
      cuts.push({ key: t.upper, start: t.start, end: tokens[i + 1].end });
    ensure(!(t.upper === "SAMPLE" && tokens[i + 1]?.upper === "BY"), "Unsupported SAMPLE BY");
    ensure(
      !(t.upper === "AS" && ["SELECT", "WITH"].includes(tokens[i + 1]?.upper)),
      "Unsupported CREATE AS query",
    );
    ensure(
      !(t.upper === "COMMENT" && tokens[i + 1]?.raw.startsWith("'")),
      "Unsupported table COMMENT",
    );
    if (["TTL", "SETTINGS"].includes(t.upper)) cuts.push({ key: t.upper, ...t });
  }
  const engine = source.slice(0, cuts[0]?.start).trim();
  ensure(/^ENGINE\s*=\s*\w+(?:\s*\([\s\S]*\))?$/i.test(engine), "Expected ClickHouse ENGINE");
  const header = scan(engine).filter((t) => !t.depth);
  ensure(
    header.length === 3 || (header.length === 5 && header[3].raw === "(" && header[4].raw === ")"),
    "Unsupported ClickHouse engine suffix",
  );
  const clauses = { engine };
  for (const [i, c] of cuts.entries()) {
    const value = source.slice(c.end, cuts[i + 1]?.start).trim();
    ensure(value && !Object.hasOwn(clauses, c.key), "Invalid " + c.key);
    clauses[c.key] = value;
  }
  return clauses;
}
const actions = ["NO ACTION", "CASCADE", "RESTRICT", "SET NULL", "SET DEFAULT"];
const propertyRef = (k, name) => "#/tables/" + escape(k) + "/properties/" + escape(name);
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
      ensure(
        s.length > 2 && !s.includes("\\"),
        "Empty or escaped identifier requires catalog replay",
      );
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
  const identity = (r) => JSON.stringify([r.namespace, r.name]);
  const { revision, dependencies = [], draft = false, diagnostics } = options;
  ensure(!draft || Array.isArray(diagnostics), "A draft requires a diagnostics array");
  const statements = dependencies
    .flatMap((source) => {
      checkRevision(revision, source);
      ensure(typeof source.sql === "string", "Expected dependency DDL");
      return parts(source.sql, ";");
    })
    .concat(parts(sql, ";"));
  const names = { TABLE: new Map(), VIEW: new Map(), MATERIALIZED: new Map(), TYPE: new Map() };
  for (const statement of statements) {
    const ts = scan(statement);
    const kind = ts[1]?.upper;
    if (ts[0]?.upper === "CREATE" && Object.hasOwn(names, kind)) {
      const r = relation(ts.slice(kind === "MATERIALIZED" ? 3 : 2));
      names[kind].set(identity(r), r);
    }
  }
  for (const map of Object.values(names)) {
    const reserved = new Set([...map.values()].map((r) => r.name)),
      used = new Set();
    const compare = (a, b) => {
      const x = Array.from(a.namespace ?? ""),
        y = Array.from(b.namespace ?? "");
      for (let i = 0; i < Math.min(x.length, y.length); i++)
        if (x[i] !== y[i]) return x[i].codePointAt(0) - y[i].codePointAt(0);
      return x.length - y.length;
    };
    for (const r of [...map.values()].sort(compare)) {
      let k = r.name,
        i = 2;
      if (used.has(k))
        do {
          k = r.name + "~" + i++;
        } while (reserved.has(k) || used.has(k));
      used.add(k);
      map.set(identity(r), k);
    }
  }
  function key(r, kind = "TABLE") {
    const k = names[kind].get(identity(r));
    ensure(k, "Unknown table " + r.name);
    return k;
  }
  // Resolve after all statements, including forward references and cycles.
  const pending = [];
  function readForeignKey(k, ts, column) {
    const take = (word) => ts[0]?.upper === word && ts.shift();
    const need = (word) => ensure(take(word), "Expected " + word);
    const list = () => {
      need("(");
      const names = [ident(ts.shift())];
      while (take(",")) names.push(ident(ts.shift()));
      need(")");
      return names;
    };
    const options = {};
    if (take("CONSTRAINT")) options.name = ident(ts.shift());
    if (!column) {
      need("FOREIGN");
      need("KEY");
    }
    const fields = column ? [column] : list();
    need("REFERENCES");
    const relationTarget = relation(ts);
    const targets = ts[0]?.raw === "(" ? list() : undefined;
    // An unqualified missing parent can remain a pending local pointer. Never
    // conflate a qualified or colliding relation with an existing declaration.
    const target =
      !targets &&
      !relationTarget.namespace &&
      ![...names.TABLE.values()].includes(relationTarget.name)
        ? relationTarget.name
        : key(relationTarget);
    if (take("MATCH")) {
      ensure(["SIMPLE", "FULL"].includes(ts[0]?.upper), "Unsupported MATCH");
      options.match = ts.shift().upper.toLowerCase();
    }
    while (take("ON")) {
      const mode = ts.shift()?.upper;
      ensure(["UPDATE", "DELETE"].includes(mode), "Expected UPDATE or DELETE");
      let action = ts.shift()?.upper;
      if (action === "NO" || action === "SET") action += " " + ts.shift()?.upper;
      ensure(actions.includes(action), "Unsupported foreign key action");
      put(options, mode === "DELETE" ? "onDelete" : "onUpdate", action);
      if (mode === "DELETE" && action.startsWith("SET ") && ts[0]?.raw === "(")
        options.deleteFields = list();
    }
    const immediateOnly = ts[0]?.upper === "NOT" && ts[1]?.upper === "DEFERRABLE";
    if (immediateOnly) ts.splice(0, 2);
    else if (take("DEFERRABLE")) options.deferrable = true;
    if (take("INITIALLY")) {
      ensure(["IMMEDIATE", "DEFERRED"].includes(ts[0]?.upper), "Invalid timing");
      const timing = ts.shift().upper.toLowerCase();
      ensure(!immediateOnly || timing === "immediate", "Invalid NOT DEFERRABLE timing");
      if (timing === "deferred") options.deferrable = true;
      if (options.deferrable) options.initially = timing;
    }
    if (ts[0]?.upper === "NOT" && ts[1]?.upper === "VALID") {
      ts.splice(0, 2);
      options.$ext = "NOT VALID";
    }
    ensure(column || !ts.length, "Unsupported foreign key clause " + ts[0]?.raw);
    pending.push({ k, fields, target, targets, options });
  }
  const rules = [];
  function readRule(k, source, ts, column) {
    const take = (word) => ts[0]?.upper === word && ts.shift();
    const name = take("CONSTRAINT") ? ident(ts.shift()) : undefined;
    let kind,
      fields = column ? [column] : [],
      opt = {};
    if (take("PRIMARY")) {
      ensure(take("KEY"), "Expected PRIMARY KEY");
      kind = "primaryKey";
    } else if (take("UNIQUE")) {
      kind = "unique";
      if (take("NULLS")) {
        if (take("NOT")) opt.nullsNotDistinct = true;
        ensure(take("DISTINCT"), "Expected DISTINCT after NULLS");
      }
    } else {
      ensure(take("CHECK"), "Unsupported constraint");
      kind = "check";
    }
    if (kind === "check") {
      const open = take("("),
        end = ts.findIndex((t) => t.depth === 0 && t.raw === ")");
      ensure(open && end >= 0, "Expected check expression");
      opt.$check = fragment(source.slice(open.end, ts.splice(0, end + 1).at(-1).start).trim());
    } else if (!column) {
      ensure(take("("), "Expected key columns");
      do {
        fields.push(ident(ts.shift()));
      } while (take(","));
      ensure(take(")"), "Expected key columns");
    }
    if (kind !== "check" && take("INCLUDE")) {
      ensure(take("("), "Expected INCLUDE columns");
      opt.include = [];
      do {
        opt.include.push(ident(ts.shift()));
      } while (take(","));
      ensure(take(")"), "Expected end of INCLUDE columns");
    }
    const immediateOnly = ts[0]?.upper === "NOT" && ts[1]?.upper === "DEFERRABLE";
    if (immediateOnly) ts.splice(0, 2);
    else if (take("DEFERRABLE")) opt.deferrable = true;
    ensure(
      kind !== "check" || (!opt.deferrable && !immediateOnly && ts[0]?.upper !== "INITIALLY"),
      "Unsupported CHECK timing",
    );
    if (take("INITIALLY")) {
      ensure(["DEFERRED", "IMMEDIATE"].includes(ts[0]?.upper), "Expected constraint timing");
      opt.initially = ts.shift().upper.toLowerCase();
      ensure(!immediateOnly || opt.initially === "immediate", "Invalid NOT DEFERRABLE timing");
      if (opt.initially === "deferred") opt.deferrable = true;
      if (!opt.deferrable) delete opt.initially;
    }
    if (kind === "check" && ts[0]?.upper === "NOT" && ts[1]?.upper === "VALID") {
      ts.splice(0, 2);
      opt.$ext = "NOT VALID";
    }
    ensure(column || !ts.length, "Unsupported constraint clause " + ts[0]?.raw);
    rules.push({ k, name, kind, fields, opt });
  }
  function finishRules(k, t) {
    const reserved = new Set();
    const own = rules.filter((r) => r.k === k);
    for (const { name } of own)
      if (name) {
        ensure(!reserved.has(name), "Duplicate constraint " + name);
        reserved.add(name);
      }
    for (const fk of pending) {
      const name = fk.options.name;
      if (fk.k !== k || !name) continue;
      ensure(!reserved.has(name), "Duplicate constraint name " + name);
      reserved.add(name);
    }
    const composite = (r) => !r.name && r.kind === "unique" && r.fields.length > 1;
    const prior = options.prior?.tables?.[k];
    const previous =
      prior &&
      (prior.name ?? k) === (t.name ?? k) &&
      (prior.namespace ?? options.prior.database?.defaultNamespace) ===
        (t.namespace ?? db.defaultNamespace)
        ? prior.constraints?.unique
        : undefined;
    const sorted = allocateUnique(own.filter(composite), reserved, previous);
    let primary = false;
    for (const { kind, name, fields, opt, key } of [
      ...own.filter((r) => !composite(r)),
      ...sorted,
    ]) {
      for (const field of [...fields, ...(opt.include ?? [])])
        ensure(Object.hasOwn(t.properties, field), "Unknown constraint column " + field);
      if (opt.include)
        ensure(
          new Set([...fields, ...opt.include]).size === fields.length + opt.include.length,
          "Duplicate included column",
        );
      if (kind === "check") {
        if (name) put(((t.constraints ??= {}).checks ??= {}), name, opt);
        else {
          const touched = scan(opt.$check)
            .filter((w) => /^["a-z_]/i.test(w.raw))
            .map(ident)
            .filter((x) => Object.hasOwn(t.properties, x));
          const dest = new Set(touched).size === 1 ? t.properties[touched[0]] : t;
          (dest.checks ??= []).push(opt);
        }
        continue;
      }
      ensure(new Set(fields).size === fields.length, "Duplicate constraint column");
      if (kind === "primaryKey") {
        ensure(!primary, "Multiple primary keys");
        primary = true;
        for (const field of fields) delete t.properties[field].nullable;
      }
      if (!name && fields.length === 1) {
        const p = t.properties[fields[0]],
          v = Object.keys(opt).length ? opt : true;
        p[kind] = p[kind] ? [].concat(p[kind], v) : v;
      } else {
        const base = fields.join("_");
        if (name && kind === "unique" && fields.length > 1 && derived(name, base)) opt.name = name;
        const value =
          Object.keys(opt).length || (kind === "primaryKey" && name === "fields")
            ? { fields, ...opt }
            : fields;
        if (!name && kind === "primaryKey") (t.constraints ??= {}).primaryKey = value;
        else {
          put(((t.constraints ??= {})[kind] ??= {}), name ?? key, value);
        }
      }
    }
    return reserved;
  }

  function addColumn(t, k, fragment) {
    const ts = scan(fragment),
      token = ts.shift(),
      name = ident(token);
    ensure(!/^(IF|EXISTS|ONLY|TEMPORARY)$/i.test(token.raw), "Unsupported DDL modifier " + name);
    ensure(
      !/^(PRIMARY|UNIQUE|CHECK|FOREIGN|CONSTRAINT|INDEX|PROJECTION|LIKE|EXCLUDE)$/i.test(token.raw),
      "Use catalog replay for table member " + name,
    );
    const top = ts.filter((t) => !t.depth);
    ensure(!top.some((t) => t.raw === ","), "Multiple ALTER actions require separate statements");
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
    const p = { type: typeText(fragment.slice(top[0].start, top[i - 1].end)) };
    if (pg && names.TYPE.size) {
      const type = scan(p.type);
      if (type.length === 1 || (type.length === 3 && type[1].raw === ".")) {
        const enumKey = names.TYPE.get(identity(relation(type)));
        if (enumKey !== undefined) p.type = "#/enums/" + escape(enumKey);
      }
    }
    let nullable = pg || clickhouseNullable(p.type),
      explicitNullability = false;
    while (i < top.length) {
      const word = top[i++].upper;
      if (pg && (word === "NULL" || (word === "NOT" && top[i]?.upper === "NULL"))) {
        ensure(!explicitNullability, "Duplicate nullability on " + name);
        explicitNullability = true;
      }
      if (pg && word === "NOT" && top[i]?.upper === "NULL") {
        nullable = false;
        i++;
      } else if (pg && word === "NULL") nullable = true;
      else if (pg && ["PRIMARY", "UNIQUE", "REFERENCES", "CHECK", "CONSTRAINT"].includes(word)) {
        const rest = ts.slice(ts.indexOf(top[i - 1]));
        if (word === "REFERENCES" || (word === "CONSTRAINT" && rest[2]?.upper === "REFERENCES"))
          readForeignKey(k, rest, name);
        else readRule(k, fragment, rest, name);
        i = rest.length ? top.indexOf(rest[0]) : top.length;
        ensure(i >= 0, "Invalid column constraint");
      } else if (word === "DEFAULT" && top[i]) {
        ensure(!("default" in p || "$default" in p), "Duplicate DEFAULT on " + name);
        const start = i++;
        while (
          i < top.length &&
          !/^(DEFAULT|NOT|PRIMARY|UNIQUE|CONSTRAINT|REFERENCES|CHECK|GENERATED|COLLATE|COMMENT|CODEC|TTL|MATERIALIZED|ALIAS|EPHEMERAL|AFTER|FIRST|STORAGE|COMPRESSION)$/.test(
            top[i].upper,
          )
        )
          i++;
        // An explicit NULL after a literal is a separate column clause.
        if (pg && i > start + 1 && top[i - 1].upper === "NULL" && top[i - 2].upper !== "IS") i--;
        const raw = fragment.slice(top[start].start, top[i - 1].end);
        if (/^'(?:''|[^'])*'$/.test(raw) && !raw.includes("\\"))
          p.default = raw.slice(1, -1).replaceAll("''", "'");
        else if (/^(true|false|null)$/i.test(raw)) p.default = JSON.parse(raw.toLowerCase());
        else if (
          /^-?\d+(\.\d+)?$/.test(raw) &&
          String(Number(raw)) === raw &&
          Math.abs(Number(raw)) <= Number.MAX_SAFE_INTEGER
        )
          p.default = Number(raw);
        else p.$default = raw;
      } else throw Error("Unsupported column clause " + word + " on " + name);
    }
    if (nullable) p.nullable = true;
    put(t.properties, name, p);
    t.propertyOrder.push(name);
  }
  function readStorage(t, source) {
    const c = storageClauses(source);
    t.storage = { $ext: c.engine };
    for (const [clause, key] of [
      ["PARTITION", "terms"],
      ["PRIMARY", "primaryKey"],
      ["ORDER", "orderBy"],
    ]) {
      if (!c[clause]) continue;
      const owner =
        clause === "PARTITION" ? (t.partitioning = { method: "expression" }) : (t.layout ??= {});
      const value = c[clause],
        tokens = scan(value);
      const tuple = tokens[0]?.raw === "(" && tokens.filter((x) => !x.depth).length === 2;
      const items = parts(tuple ? value.slice(tokens[0].end, tokens.at(-1).start) : value, ",");
      ensure(tuple || items.length === 1, "Expected parenthesized " + clause + " list");
      const parsed = items.map((item) => scan(fragment(item)));
      if (
        !t.properties ||
        parsed.some((term) => term.length !== 1 || !/^[a-z_"`]/i.test(term[0].raw))
      ) {
        owner["$" + key] = items;
        continue;
      }
      owner[key] = parsed.map((term) => {
        const name = ident(term[0]);
        ensure(Object.hasOwn(t.properties, name), "Unknown layout column " + name);
        return { field: name };
      });
    }
    if (c.TTL) {
      ensure(
        parts(c.TTL, ",").length === 1 && !/\b(TO|GROUP|RECOMPRESS|WHERE)\b/i.test(c.TTL),
        "Unsupported TTL",
      );
      t.lifecycle = { expiry: { action: "delete", $at: c.TTL.replace(/\s+DELETE$/i, "") } };
    }
    if (c.SETTINGS) t.$ext = "SETTINGS " + c.SETTINGS;
  }
  for (const [index, s] of statements.entries()) {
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
        if (pg && ts[ts[0]?.upper === "CONSTRAINT" ? 2 : 0]?.upper === "FOREIGN")
          readForeignKey(k, ts);
        else if (pg && ["CONSTRAINT", "CHECK", "PRIMARY", "UNIQUE"].includes(ts[0]?.upper))
          readRule(k, s, ts);
        else {
          take("COLUMN");
          addColumn(doc.tables[k], k, rest());
        }
      } else {
        need("CREATE");
        if (take(pg ? "SCHEMA" : "DATABASE")) {
          const name = ident(ts.shift());
          put((doc.namespaces ??= {}), name, {});
        } else if (pg && take("TYPE")) {
          const r = relation(ts);
          need("AS");
          need("ENUM");
          const body = group();
          const labels = (scan(body).length ? parts(body, ",") : []).map((item) => {
            const values = scan(item);
            ensure(
              values.length === 1 && values[0].raw.startsWith("'"),
              "Expected string enum label",
            );
            return values[0].raw.slice(1, -1).replaceAll("''", "'");
          });
          ensure(new Set(labels).size === labels.length, "Duplicate enum label");
          put((doc.enums ??= {}), key(r, "TYPE"), { ...r, enum: labels });
        } else if (take("TABLE")) {
          const r = relation(ts),
            k = key(r),
            t = { ...r, properties: {}, propertyOrder: [] };
          put((doc.tables ??= {}), k, t);
          for (const f of parts(group(), ",")) {
            const words = scan(f);
            const offset = words[0]?.upper === "CONSTRAINT" ? 2 : 0;
            if (pg && words[offset]?.upper === "FOREIGN") readForeignKey(k, words);
            else if (pg && (offset || ["CHECK", "PRIMARY", "UNIQUE"].includes(words[0]?.upper)))
              readRule(k, f, words);
            else addColumn(t, k, f);
          }
          if (!pg) {
            readStorage(t, rest());
          }
        } else if (!pg && take("MATERIALIZED")) {
          need("VIEW");
          const r = relation(ts),
            k = key(r, "MATERIALIZED");
          const v = { ...r, refresh: "onInsert" };
          const target = take("TO") && key(relation(ts));
          if (ts[0]?.raw === "(") {
            v.properties = {};
            v.propertyOrder = [];
            for (const f of parts(group(), ",")) addColumn(v, k, f);
          }
          if (target) {
            v.storage = "#/tables/" + escape(target);
          } else {
            const end = ts.findIndex((t) => !t.depth && t.upper === "AS");
            ensure(end > 0, "Expected materialized view ENGINE and AS query");
            const storage = ts.splice(0, end);
            ensure(
              !storage.some((t) => !t.depth && ["POPULATE", "EMPTY", "REFRESH"].includes(t.upper)),
              "Unsupported materialized view population or refresh policy",
            );
            const owner = { properties: v.properties };
            readStorage(owner, s.slice(storage[0].start, storage.at(-1).end));
            ensure(
              !owner.partitioning && !owner.lifecycle,
              "Unsupported materialized view partitioning or TTL",
            );
            v.storage = { mode: "owned", ...owner.storage };
            if (owner.layout) v.storage.layout = owner.layout;
            if (owner.$ext) v.$ext = owner.$ext;
          }
          need("AS");
          ensure(
            ["SELECT", "WITH"].includes(ts[0]?.upper),
            "Expected materialized view SELECT query",
          );
          v.$query = rest();
          put((doc.materializedViews ??= {}), k, v);
        } else if (take("VIEW")) {
          const r = relation(ts);
          need("AS");
          const query = rest();
          ensure(query, "Expected view query");
          put((doc.views ??= {}), key(r, "VIEW"), { ...r, $query: query });
        } else if (pg) {
          const unique = !!take("UNIQUE");
          need("INDEX");
          const name = ident(ts.shift());
          need("ON");
          const k = key(relation(ts));
          ensure(Object.hasOwn(doc.tables || {}, k), "Unknown table " + k);
          const method = take("USING") && ident(ts.shift());
          const terms = parts(group(), ",");
          let native = false;
          const keys = terms.map((part) => {
            const col = scan(part).filter((t) => !t.depth);
            const term = {};
            if (col[1]?.raw === "(" && col[2]?.raw === ")") {
              ident(col[0]);
              fragment(part.slice(0, col[2].end));
              native = true;
              col.splice(0, 3);
            } else if (col[0]?.raw === "(") {
              ensure(col[1]?.raw === ")", "Expected parenthesized index expression");
              native = true;
              fragment(part.slice(col[0].end, col[1].start).trim());
              col.splice(0, 2);
            } else {
              const field = ident(col.shift());
              ensure(
                Object.hasOwn(doc.tables[k].properties, field),
                "Unknown index column " + field,
              );
              term.field = field;
            }
            if (col.length && !["ASC", "DESC", "NULLS"].includes(col[0].upper)) {
              ident(col[0]);
              native = true;
              col.shift();
            }
            if (["ASC", "DESC"].includes(col[0]?.upper))
              term.direction = col.shift().upper.toLowerCase();
            if (col[0]?.upper === "NULLS" && ["FIRST", "LAST"].includes(col[1]?.upper)) {
              term.nulls = col[1].upper.toLowerCase();
              col.splice(0, 2);
            }
            ensure(!col.length, "Unsupported index key clause");
            return term.field && Object.keys(term).length === 1 ? term.field : term;
          });
          const index = native ? { $keys: terms } : { keys };
          if (method) index.method = method;
          if (unique) index.unique = true;
          if (take("INCLUDE"))
            index.include = parts(group(), ",").map((v) => {
              const tokens = scan(v);
              ensure(tokens.length === 1, "Expected included column");
              const column = ident(tokens[0]);
              ensure(
                Object.hasOwn(doc.tables[k].properties, column),
                "Unknown included column " + column,
              );
              return column;
            });
          if (index.include)
            ensure(
              new Set(index.include).size === index.include.length,
              "Duplicate included column",
            );
          if (take("NULLS")) {
            ensure(unique, "NULLS DISTINCT requires a unique index");
            if (take("NOT")) index.nullsNotDistinct = true;
            need("DISTINCT");
          }
          if (take("WHERE")) index.$where = fragment(rest());
          put((doc.tables[k].indexes ??= {}), name, index);
        } else throw Error("Unsupported CREATE statement");
      }
      ensure(!ts.length, "Unsupported trailing clause " + ts[0]?.raw);
    } catch (e) {
      throw Error("Statement " + (index + 1) + " · " + e.message);
    }
  }
  // Reserve explicit names first, even if they occur after an unnamed key.
  const reserved = new Map(entries(doc.tables).map(([k, t]) => [k, finishRules(k, t)]));
  const signature = ({ target, fields, targets, options }) =>
    JSON.stringify([target, fields, targets, options]);
  pending.sort((a, b) => (signature(a) < signature(b) ? -1 : signature(a) > signature(b) ? 1 : 0));
  for (const { k, fields, target, targets, options } of pending) {
    if (targets) {
      ensure(Object.hasOwn(doc.tables, target), "Unknown foreign key target " + target);
      ensure(targets.length === fields.length, "Mismatched foreign key arity");
      ensure(
        targets.every((p) => doc.tables[target].propertyOrder.includes(p)),
        "Unknown referenced property",
      );
      ensure(new Set(targets).size === targets.length, "Duplicate referenced property");
    }
    ensure(
      fields.every((p) => doc.tables[k].propertyOrder.includes(p)),
      "Unknown foreign key property",
    );
    ensure(
      !options.deleteFields || options.deleteFields.every((p) => fields.includes(p)),
      "Invalid ON DELETE column",
    );
    const names = reserved.get(k);
    let name = options.name ?? target,
      i = 2;
    if (!options.name) while (names.has(name)) name = target + "~" + i++;
    names.add(name);
    if (!derived(name, target)) delete options.name;
    const dst = (n) => (target === k ? n : propertyRef(target, n));
    const references = !targets
      ? "#/tables/" + escape(target)
      : targets.length === 1
        ? dst(targets[0])
        : targets.map((n, j) => ({ [fields[j]]: dst(n) }));
    if (!targets && fields.length > 1) options.fields = fields;
    put(
      (doc.tables[k].properties[fields[0]].foreignKeys ??= {}),
      name,
      typeof references === "string" && !Object.keys(options).length
        ? references
        : { references, ...options },
    );
  }
  ensure(
    doc.tables || doc.views || doc.materializedViews || doc.namespaces || doc.enums,
    "No declarations found",
  );
  for (const group of [doc.tables, doc.views, doc.materializedViews, doc.enums])
    for (const [k, v] of entries(group)) if (k === v.name) delete v.name;
  if (pending.some((fk) => !fk.targets))
    resolveImplicitParents(doc, { revision, draft, diagnostics });
  return compact(doc);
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
const clickhouseNullable = (type) => /^(?:LowCardinality\s*\(\s*)?Nullable\s*\(/i.test(type);
// Keep complete native type text, including modifiers and nested tuple types.
// Top-level column clauses cannot be carried inside the type field.
function typeText(value) {
  const text = fragment(value);
  const ts = scan(text).filter((t) => !t.depth);
  ensure(
    /^[a-z_"`]/i.test(ts[0].raw) &&
      !ts.some((t) =>
        /^(,|=|DEFAULT|NOT|NULL|PRIMARY|UNIQUE|CONSTRAINT|REFERENCES|CHECK|GENERATED|COLLATE|MATERIALIZED|ALIAS|CODEC|TTL|COMMENT|EPHEMERAL|STORAGE|COMPRESSION|DEFERRABLE|INITIALLY|IDENTITY|STATISTICS|AUTO_INCREMENT|AUTOINCREMENT|EXCLUDE|SETTINGS)$/i.test(
          t.raw,
        ),
      ),
    "Unsupported type or embedded column clause: " + text,
  );
  return text;
}
export function toSql(doc) {
  doc = expand(doc);
  keys(doc, "info database dbapi namespaces tables views materializedViews enums");
  ensure(
    doc.dbapi === "0.1.0" && dialects.includes(doc.database?.type),
    "Expected a DBAPI 0.1.0 SQL document",
  );
  keys(doc.database, "type name defaultNamespace version language");
  const pg = doc.database.type === "postgresql";
  const sql = (v) => fragment(sqlPayload(v, doc.database.language, doc.database.type));
  const nativeList = (v) => {
    const list = Array.isArray(v) ? v : v?.expression;
    ensure(
      Array.isArray(list) &&
        list.length &&
        (Array.isArray(v) || (v.language && Object.keys(v).length === 2)),
      "Expected native list",
    );
    return list.map((item) => {
      ensure(typeof item === "string", "Expected SQL term");
      const term = sql(Array.isArray(v) ? item : { language: v.language, expression: item });
      ensure(parts(term, ",").length === 1, "Expected one term");
      return term;
    });
  };
  const quote = (name) => {
    ensure(typeof name === "string" && !name.includes("\\"), "Invalid or escaped identifier");
    return identifier(name, pg);
  };
  const quoteField = (name) =>
    (!pg && /^(TTL|SETTINGS)$/i.test(name)) ||
    /^(IF|EXISTS|ONLY|TEMPORARY|PRIMARY|UNIQUE|CHECK|FOREIGN|CONSTRAINT|INDEX|PROJECTION|LIKE|EXCLUDE)$/i.test(
      name,
    )
      ? '"' + name + '"'
      : quote(name);
  const lines = [],
    deferredKeys = [];
  const tables = new Map(entries(doc.tables).map(([k, t]) => ["#/tables/" + escape(k), [k, t]]));
  const full = (k, t) =>
    [t.namespace ?? doc.database.defaultNamespace, t.name ?? k]
      .filter((s) => s !== undefined)
      .map(quote)
      .join(".");
  for (const [k, n] of entries(doc.namespaces)) {
    keys(n, "name id");
    lines.push("CREATE " + (pg ? "SCHEMA " : "DATABASE ") + quote(n.name ?? k));
  }
  const enumNames = new Map();
  for (const [k, e] of entries(doc.enums)) {
    ensure(pg, "PostgreSQL enum expected");
    keys(e, "name id namespace enum");
    const type = full(k, e);
    ensure(
      Array.isArray(e.enum) && new Set(e.enum).size === e.enum.length,
      "Expected distinct enum labels",
    );
    const labels = e.enum.map((label) => {
      ensure(
        typeof label === "string" && !label.includes("\\") && !label.includes("\0"),
        "Expected an unescaped enum label",
      );
      return "'" + label.replaceAll("'", "''") + "'";
    });
    lines.push("CREATE TYPE " + type + " AS ENUM (" + labels.join(", ") + ")");
    enumNames.set("#/enums/" + escape(k), type);
  }
  function physicalColumns(k, t) {
    const refs = new Map(entries(t.properties).map(([name, p]) => [name, [name, p]]));
    const field = (ref) => {
      ensure(refs.has(ref), "Invalid property pointer " + ref);
      const [name, p] = refs.get(ref);
      return quoteField(p.name ?? name);
    };
    ensure(t.propertyOrder || refs.size === 1, "Specify propertyOrder for physical reconstruction");
    const order = t.propertyOrder ?? [...refs.keys()];
    ensure(
      refs.size && new Set(order).size === refs.size && order.length === refs.size,
      "Incomplete or duplicate propertyOrder",
    );
    ensure(new Set(order.map(field)).size === refs.size, "Duplicate physical column name");
    const columns = order.map((ref) => {
      const name = field(ref),
        [, p] = refs.get(ref);
      keys(
        p,
        "id name type nullable default $default" +
          (pg ? " primaryKey unique checks foreignKeys" : ""),
      );
      ensure(p.nullable === undefined || typeof p.nullable === "boolean", "Invalid nullable");
      ensure(
        enumNames.has(p.type) || !/^[^#]*#\//.test(p.type),
        "Resolve named types before SQL generation",
      );
      let text = name + " " + (enumNames.get(p.type) ?? typeText(p.type));
      if (pg && !p.nullable) text += " NOT NULL";
      if (!pg)
        ensure(
          !!p.nullable === clickhouseNullable(p.type),
          "Nullable flag and ClickHouse type disagree",
        );
      ensure(!("default" in p && "$default" in p), "Choose a literal or expression");
      if ("$default" in p) {
        const value = sql(p.$default);
        ensure(parts(value, ",").length === 1, "Expected one default expression");
        ensure(
          !scan(value).some(
            (t) =>
              !t.depth &&
              [
                "DEFAULT",
                "PRIMARY",
                "UNIQUE",
                "REFERENCES",
                "CONSTRAINT",
                "CHECK",
                "CODEC",
                "TTL",
                "COMMENT",
                "ALIAS",
                "MATERIALIZED",
              ].includes(t.upper),
          ),
          "Embedded clause in default expression",
        );
        text += " DEFAULT " + value;
      }
      if ("default" in p) {
        const v = p.default;
        ensure(
          v === null || typeof v === "string" || typeof v === "boolean" || Number.isFinite(v),
          "Expected scalar literal",
        );
        text +=
          " DEFAULT " +
          (typeof v === "string" ? fragment("'" + v.replaceAll("'", "''") + "'") : String(v));
      }
      return text;
    });
    return { field, columns };
  }
  function storageSql(t, field) {
    let stmt = "";
    keys(t.storage, "$ext");
    const engine = sql(t.storage.$ext);
    ensure(/^ENGINE\s*=/i.test(engine), "Expected SQL engine clause");
    ensure(storageClauses(engine).engine === engine, "Expected engine only");
    stmt += "\n" + engine;
    if (t.partitioning) {
      keys(t.partitioning, "method terms $terms");
      ensure(t.partitioning.method === "expression", "Unsupported partitioning");
      ensure(
        "terms" in t.partitioning !== "$terms" in t.partitioning,
        "Expected one partition term list",
      );
      const terms =
        "$terms" in t.partitioning
          ? nativeList(t.partitioning.$terms)
          : t.partitioning.terms.map((term) => {
              keys(term, "field");
              return field(term.field);
            });
      ensure(terms.length, "Empty partition terms");
      stmt += "\nPARTITION BY " + (terms.length === 1 ? terms[0] : "(" + terms.join(", ") + ")");
    }
    if (t.layout) {
      keys(t.layout, "orderBy primaryKey $orderBy $primaryKey");
      for (const [key, clause] of [
        ["primaryKey", "PRIMARY KEY"],
        ["orderBy", "ORDER BY"],
      ]) {
        const native = t.layout["$" + key];
        if (!t.layout[key] && native === undefined) continue;
        ensure(!t.layout[key] || native === undefined, "Conflicting layout terms");
        const values =
          native !== undefined
            ? nativeList(native)
            : t.layout[key].map((term) => {
                keys(term, "field");
                return field(term.field);
              });
        ensure(values.length, "Empty layout");
        stmt +=
          "\n" + clause + " " + (values.length === 1 ? values[0] : "(" + values.join(", ") + ")");
      }
    }
    if (t.lifecycle) {
      keys(t.lifecycle, "expiry");
      keys(t.lifecycle.expiry, "action $at");
      ensure(t.lifecycle.expiry.action === "delete", "Unsupported lifecycle");
      stmt += "\nTTL " + sql(t.lifecycle.expiry.$at);
    }
    if ("$ext" in t) {
      ensure(/^SETTINGS /i.test(sql(t.$ext)), "Expected SQL settings");
      stmt += "\n" + sql(t.$ext);
    }
    return stmt;
  }
  for (const [k, t] of entries(doc.tables)) {
    keys(
      t,
      "id name namespace properties propertyOrder constraints checks indexes storage additionalProperties" +
        (!pg ? " layout partitioning $ext lifecycle" : ""),
    );
    ensure(!t.additionalProperties, "Open table shape");
    const { field, columns } = physicalColumns(k, t);
    if (t.constraints) keys(t.constraints, "primaryKey unique checks");
    for (const [name, kind, c] of constraintList(t)) {
      ensure(pg, "Unsupported constraint");
      keys(
        c,
        kind === "check"
          ? "id fields $check $ext"
          : "id fields deferrable initially include nullsNotDistinct",
      );
      if (c.fields) {
        ensure(
          Array.isArray(c.fields) && new Set(c.fields).size === c.fields.length,
          "Duplicate or invalid constraint fields",
        );
        c.fields.forEach(field);
      }
      if ("nullsNotDistinct" in c)
        ensure(
          kind === "unique" && typeof c.nullsNotDistinct === "boolean",
          "Invalid nullsNotDistinct",
        );
      let rule = name ? "CONSTRAINT " + quote(name) + " " : "";
      if (kind === "check") rule += "CHECK (" + sql(c.$check) + ")";
      else {
        ensure(c.fields?.length, "Missing constraint fields");
        rule +=
          (kind === "primaryKey"
            ? "PRIMARY KEY"
            : c.nullsNotDistinct
              ? "UNIQUE NULLS NOT DISTINCT"
              : "UNIQUE") +
          " (" +
          c.fields.map(field).join(", ") +
          ")";
      }
      if ("include" in c) {
        ensure(
          Array.isArray(c.include) &&
            c.include.length &&
            new Set([...c.fields, ...c.include]).size === c.fields.length + c.include.length,
          "Invalid included columns",
        );
        rule += " INCLUDE (" + c.include.map(field).join(", ") + ")";
      }
      if (c.deferrable) rule += " DEFERRABLE";
      if (c.initially) {
        ensure(c.deferrable && ["deferred", "immediate"].includes(c.initially), "Invalid timing");
        rule += " INITIALLY " + c.initially.toUpperCase();
      }
      if ("$ext" in c) {
        ensure(kind === "check" && sql(c.$ext) === "NOT VALID", "Unsupported constraint extension");
        deferredKeys.push("ALTER TABLE " + full(k, t) + " ADD " + rule + " NOT VALID");
      } else columns.push(rule);
    }
    for (const fk of links(
      t,
      "#/tables/" + escape(k),
      (p) => tables.get(p)?.[1],
      doc.database.type,
    )) {
      ensure(pg, "Unsupported foreign key dialect");
      keys(
        fk,
        "id name fields targets target implicit match onDelete onUpdate deleteFields deferrable initially $ext",
      );
      ensure(tables.has(fk.target), "Unknown foreign key target " + fk.target);
      const [parentKey, parent] = tables.get(fk.target);
      const remote = new Map(entries(parent.properties).map(([n, p]) => [n, p.name ?? n]));
      let ddl = "ALTER TABLE " + full(k, t) + " ADD ";
      if (fk.name) ddl += "CONSTRAINT " + quote(fk.name) + " ";
      ddl +=
        "FOREIGN KEY (" +
        fk.fields.map(field).join(", ") +
        ") REFERENCES " +
        full(parentKey, parent) +
        (fk.implicit ? "" : " (" + fk.targets.map((p) => quote(remote.get(p))).join(", ") + ")");
      if (fk.match) {
        ensure(["simple", "full"].includes(fk.match), "Unsupported MATCH");
        ddl += " MATCH " + fk.match.toUpperCase();
      }
      for (const [key, clause] of [
        ["onUpdate", " ON UPDATE "],
        ["onDelete", " ON DELETE "],
      ]) {
        if (!fk[key]) continue;
        ensure(actions.includes(fk[key]), "Invalid referential action");
        ddl += clause + fk[key];
      }
      if (fk.deleteFields) {
        ensure(["SET NULL", "SET DEFAULT"].includes(fk.onDelete), "Invalid deleteFields");
        ddl += " (" + fk.deleteFields.map(field).join(", ") + ")";
      }
      if (fk.deferrable) ddl += " DEFERRABLE";
      if (fk.initially) {
        ensure(fk.deferrable && ["immediate", "deferred"].includes(fk.initially), "Invalid timing");
        ddl += " INITIALLY " + fk.initially.toUpperCase();
      }
      if ("$ext" in fk) {
        ensure(sql(fk.$ext) === "NOT VALID", "Unsupported foreign key extension");
        ddl += " NOT VALID";
      }
      deferredKeys.push(ddl);
    }
    let stmt = "CREATE TABLE " + full(k, t) + " (\n  " + columns.join(",\n  ") + "\n)";
    if (!pg) {
      stmt += storageSql(t, field);
    } else ensure(!t.storage, "Unsupported storage");
    lines.push(stmt);
    for (const [name, x] of entries(t.indexes)) {
      keys(x, "name id unique keys $keys method $where include nullsNotDistinct");
      if ("nullsNotDistinct" in x)
        ensure(
          (!x.nullsNotDistinct || x.unique) && typeof x.nullsNotDistinct === "boolean",
          "NULLS NOT DISTINCT requires a unique index",
        );
      if ("include" in x)
        ensure(
          Array.isArray(x.include) &&
            x.include.length &&
            new Set(x.include).size === x.include.length,
          "Invalid included columns",
        );
      ensure(
        pg &&
          "keys" in x !== "$keys" in x &&
          (!("keys" in x) || (Array.isArray(x.keys) && x.keys.length)) &&
          (x.unique === undefined || typeof x.unique === "boolean"),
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
          (x.$keys !== undefined
            ? nativeList(x.$keys)
            : x.keys.map((v) => {
                if (typeof v === "string") return field(v);
                keys(v, "field direction nulls");
                let term = field(v.field);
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
          ).join(", ") +
          ")" +
          (x.include ? " INCLUDE (" + x.include.map(field).join(", ") + ")" : "") +
          (x.nullsNotDistinct ? " NULLS NOT DISTINCT" : "") +
          ("$where" in x ? " WHERE " + sql(x.$where) : ""),
      );
    }
  }
  lines.push(...deferredKeys);
  for (const [k, v] of entries(doc.views)) {
    keys(v, "id name namespace $query");
    lines.push("CREATE VIEW " + full(k, v) + " AS " + sql(v.$query));
  }
  for (const [k, v] of entries(doc.materializedViews)) {
    ensure(!pg, "PostgreSQL materialized views require catalog replay");
    keys(v, "name id namespace properties propertyOrder $query dependsOn materialization $ext");
    keys(v.materialization, "refresh storage");
    const { refresh, storage } = v.materialization;
    ensure(refresh === "onInsert", "Expected incremental materialized view");
    const query = sql(v.$query);
    ensure(
      ["SELECT", "WITH"].includes(scan(query)[0]?.upper),
      "Expected materialized view SELECT query",
    );
    let stmt = "CREATE MATERIALIZED VIEW " + full(k, v);
    const external = storage?.mode === "external";
    if (external) {
      keys(storage, "mode target");
      ensure(tables.has(storage.target), "Unknown materialized view target " + storage.target);
      ensure(!("$ext" in v), "Unsupported TO view settings");
      stmt += " TO " + full(...tables.get(storage.target));
    }
    let field = () => {
      throw Error("Declare materialized view columns for layout field references");
    };
    if (v.properties) {
      const defs = physicalColumns(k, v);
      field = defs.field;
      stmt += " (\n  " + defs.columns.join(",\n  ") + "\n)";
    } else ensure(!("propertyOrder" in v), "Missing materialized view properties");
    if (!external) {
      keys(storage, "mode layout $ext");
      ensure(storage.mode === "owned", "Expected owned or external storage");
      const owner = { storage: { $ext: storage.$ext }, layout: storage.layout };
      if ("$ext" in v) owner.$ext = v.$ext;
      stmt += storageSql(owner, field);
    }
    lines.push(stmt + "\nAS " + query);
  }
  ensure(lines.length, "No schema declarations");
  return lines.join(";\n\n") + ";\n";
}
export const statements = (sql) => parts(sql, ";").filter((s) => scan(s).length);

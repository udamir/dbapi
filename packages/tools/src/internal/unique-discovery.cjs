// G05 and G10. This adapter consumes a scoped, UNIQUE-only projection.
// It never connects to a server, executes input, infers origin from spelling,
// or treats an index label as an authored constraint name.
const assert = require("node:assert/strict");
const { allocateUnique, compareText, derived, signature } = require("./unique-allocation.mjs");
const { parts } = require("./sql.mjs");
const providers = [
  "PostgreSQL 17",
  "SQLite",
  "MySQL 8.4",
  "MariaDB",
  "Microsoft SQL Server",
  "Oracle Database 21c",
  "IBM Db2 LUW",
  "DuckDB",
  "H2",
  "Microsoft Access",
  "CockroachDB",
  "Supabase",
  "Amazon Redshift",
  "Snowflake",
  "TimescaleDB",
];
const upper = new Set(["Oracle Database 21c", "H2", "IBM Db2 LUW", "Snowflake"]);
const lower = new Set([
  "PostgreSQL 17",
  "Amazon Redshift",
  "Supabase",
  "TimescaleDB",
  "CockroachDB",
]);
const string = (s) => typeof s === "string" && s.length > 0;
const escape = (s) => encodeURIComponent(s.replaceAll("~", "~0").replaceAll("/", "~1"));
const record = (x) => x !== null && typeof x === "object" && !Array.isArray(x);
const set = (obj, key, v) =>
  Object.defineProperty(obj, key, {
    value: v,
    enumerable: true,
    writable: true,
    configurable: true,
  });

// Deliberately narrow grammar for a single CREATE TABLE. Reject unsupported
// key expressions, partial clauses, auxiliary statements and trailing syntax.
const id = /(?:"(?:[^"]|"")+"|`(?:[^`]|``)+`|\[(?:[^\]]|\]\])+\]|[A-Za-z_][\w$]*)/;
const ident = (provider, word) => {
  assert(
    new RegExp("^" + id.source + "$").test(word),
    "Expected a column or constraint identifier",
  );
  const end = word.at(-1);
  if (['"', "`", "]"].includes(end)) return word.slice(1, -1).replaceAll(end + end, end);
  return upper.has(provider) ? word.toUpperCase() : lower.has(provider) ? word.toLowerCase() : word;
};
function source(provider, table, sql, namespace) {
  assert(string(sql), "Expected original CREATE TABLE");
  const statements = parts(sql, ";").filter(Boolean);
  assert.equal(statements.length, 1, "Supply exactly one CREATE TABLE");
  const start = new RegExp(
    "^CREATE\\s+TABLE\\s+(?:(" + id.source + ")\\s*\\.\\s*)?(" + id.source + ")\\s*\\((.*)\\)$",
    "is",
  );
  const header = start.exec(statements[0]);
  assert(header, "Expected scoped CREATE TABLE");
  assert.equal(ident(provider, header[2]), table, "Different table");
  if (header[1])
    assert.equal(ident(provider, header[1]), namespace, "Different or missing namespace");
  const rows = [],
    columns = new Set(),
    reserved = [];
  for (const item of parts(header[3], ",")) {
    const tokens =
      item.match(
        /"(?:[^"]|"")*"|`(?:[^`]|``)*`|\[(?:[^\]]|\]\])*\]|'(?:[^']|'')*'|[A-Za-z_][\w$]*|\d+|[^\s]/g,
      ) ?? [];
    const word = () => tokens[0]?.toUpperCase();
    const take = (s) => word() === s && tokens.shift();
    let column;
    if (!["CONSTRAINT", "UNIQUE", "PRIMARY", "FOREIGN", "CHECK"].includes(word())) {
      column = ident(provider, tokens.shift() ?? "");
      assert(!columns.has(column), "Duplicate column " + column);
      columns.add(column);
      // Skip the native type and ordinary column decorators. Anything
      // following UNIQUE must be understood to establish option equality.
      while (tokens.length && !["CONSTRAINT", "UNIQUE"].includes(word())) tokens.shift();
      if (!tokens.length) continue;
    }
    const name = take("CONSTRAINT") ? ident(provider, tokens.shift() ?? "") : undefined;
    if (!take("UNIQUE")) {
      assert(
        ["PRIMARY", "FOREIGN", "CHECK", "REFERENCES", "NOT"].includes(word()) &&
          !tokens.some((t) => t.toUpperCase() === "UNIQUE"),
        "Unsupported declaration",
      );
      if (name) reserved.push(name);
      continue;
    }
    if (provider === "Microsoft Access")
      assert(name, "Access profile requires named UNIQUE constraints");
    const fields = [],
      opt = {};
    if (take("NULLS")) {
      if (take("NOT")) opt.nullsNotDistinct = true;
      assert(take("DISTINCT"), "Expected DISTINCT");
    }
    if (column) fields.push(column);
    else {
      assert(take("("), "Expected UNIQUE columns");
      do {
        fields.push(ident(provider, tokens.shift() ?? ""));
      } while (take(","));
      assert(take(")"), "Expected end of UNIQUE columns");
    }
    if (take("DEFERRABLE")) opt.deferrable = true;
    if (take("INITIALLY")) {
      assert(["DEFERRED", "IMMEDIATE"].includes(word()), "Expected timing");
      opt.initially = tokens.shift().toLowerCase();
      if (opt.initially === "deferred") opt.deferrable = true;
    }
    assert(!tokens.length, "Unsupported UNIQUE options");
    rows.push({ name, fields, opt });
  }
  for (const row of rows)
    for (const col of row.fields) assert(columns.has(col), "Unknown source column " + col);
  return { rows, reserved };
}

function originFlag(provider, row) {
  if (provider === "Microsoft SQL Server" && row.is_system_named != null) {
    const value = row.is_system_named;
    assert([true, false, 1, 0].includes(value), "Invalid is_system_named");
    return {
      origin: value ? "generated" : "authored",
      evidence: "sys.key_constraints.is_system_named",
    };
  }
  if (provider === "Oracle Database 21c" && row.generated != null) {
    assert(["USER NAME", "GENERATED NAME"].includes(row.generated), "Invalid GENERATED");
    return {
      origin: row.generated === "USER NAME" ? "authored" : "generated",
      evidence: "ALL_CONSTRAINTS.GENERATED",
    };
  }
  return { origin: "unknown", evidence: "catalog" };
}

function discoverUnique({
  provider,
  table,
  namespace,
  catalog,
  sourceSql,
  storedSql,
  prior,
  reserved = [],
}) {
  assert(providers.includes(provider), "Expected a supported provider profile");
  assert(string(table), "Expected one table name");
  assert(namespace === undefined || string(namespace), "Expected a namespace");
  assert(Array.isArray(reserved) && reserved.every(string), "Invalid reserved names");
  if (prior?.namespace) assert.equal(prior.namespace, namespace, "Prior namespace mismatch");
  assert(storedSql === undefined || provider === "SQLite", "Stored SQL evidence requires SQLite");
  assert(
    catalog === undefined || Array.isArray(catalog),
    "Expected a scoped array of unique constraints",
  );
  assert(
    catalog !== undefined || sourceSql !== undefined || storedSql !== undefined,
    "Missing discovery evidence",
  );
  const authored = sourceSql === undefined ? null : source(provider, table, sourceSql, namespace);
  const stored = storedSql === undefined ? null : source(provider, table, storedSql, namespace);
  const snapshot = catalog !== undefined || stored !== null;
  const evidence = stored ?? authored;
  const diagnostics = [],
    unique = {},
    properties = {};
  const known = new Set([...reserved, ...(evidence?.reserved ?? [])]);
  const rows =
    catalog === undefined
      ? evidence.rows.map((row) => ({
          ...row,
          origin: row.name ? "authored" : "generated",
          evidence: stored ? "sqlite_schema.sql" : "sourceSql",
        }))
      : catalog.map((raw) => {
          assert(record(raw) && Array.isArray(raw.fields), "Expected ordered fields");
          if (raw.table !== undefined) assert.equal(raw.table, table, "Different table");
          if (raw.namespace !== undefined)
            assert.equal(raw.namespace, namespace, "Different namespace");
          const synthetic = ["SQLite", "DuckDB"].includes(provider);
          assert(raw.name == null || string(raw.name), "Invalid physical name");
          return {
            fields: raw.fields,
            opt: raw.options ?? {},
            name: synthetic ? undefined : raw.name,
            ...(synthetic && raw.name ? { catalogLabel: raw.name } : {}),
            ...originFlag(provider, raw),
          };
        });
  for (const row of rows) {
    assert(row.fields.length && row.fields.every(string), "Invalid ordered fields");
    assert(record(row.opt) && !("fields" in row.opt) && !("name" in row.opt), "Invalid options");
    if (row.name) {
      assert(!known.has(row.name), "Duplicate or reserved constraint name " + row.name);
      known.add(row.name);
    }
  }
  function reconcile(input, label) {
    const seen = new Set();
    for (const row of rows) {
      const matches = input.rows.filter(
        (r) =>
          signature(r) === signature(row) &&
          (!r.name ||
            r.name === row.name ||
            provider === "DuckDB" ||
            (provider === "SQLite" && !row.name)),
      );
      const candidates = rows.filter((r) => signature(r) === signature(row));
      const exact = matches.filter((r) => r.name && row.name === r.name);
      const selection = exact.length ? exact : matches;
      if (
        selection.length !== 1 ||
        (!exact.length && candidates.length > 1) ||
        seen.has(selection[0])
      ) {
        row.issue = matches.length ? "ambiguous match" : "conflicting tuple, name or options";
        continue;
      }
      const match = selection[0];
      seen.add(match);
      const origin = match.name ? "authored" : "generated";
      if (row.origin !== "unknown" && row.origin !== origin) {
        row.issue = "conflicting name origin";
        continue;
      }
      if (provider === "SQLite" && match.name && label === "sqlite_schema.sql") {
        row.name = match.name;
        known.add(row.name);
      }
      row.origin = origin;
      row.evidence = label;
      if (match.name) row.sourceName = match.name;
    }
    if (seen.size !== input.rows.length)
      diagnostics.push({
        origin: "unknown",
        evidence: label,
        issue: "unmatched source declarations",
      });
  }
  if (catalog !== undefined && stored) reconcile(stored, "sqlite_schema.sql");
  if (snapshot && authored) reconcile(authored, "sourceSql");
  if (prior?.name) assert.equal(prior.name, table, "Prior table mismatch");
  const anonymous = rows.filter((r) => !r.name && r.fields.length > 1);
  const allocated = allocateUnique(anonymous, known, prior?.constraints?.unique);
  const singles = rows.filter((r) => !r.name && r.fields.length === 1);
  if (catalog) singles.sort((a, b) => compareText(signature(a), signature(b)));
  const named = rows.filter((r) => r.name).sort((a, b) => compareText(a.name, b.name));
  const root = "#/tables/" + escape(table);
  for (const { fields, opt, name, key, origin, evidence, issue, catalogLabel, sourceName } of [
    ...named,
    ...allocated,
    ...singles,
  ]) {
    const k = name ?? key;
    let path;
    if (k) {
      const detail = { ...opt };
      if (name && fields.length > 1 && derived(name, fields.join("_"))) detail.name = name;
      assert(!Object.hasOwn(unique, k), "Duplicate key " + k);
      set(unique, k, Object.keys(detail).length ? { fields, ...detail } : fields);
      path = root + "/constraints/unique/" + escape(k);
    } else {
      const col = fields[0];
      if (!Object.hasOwn(properties, col)) set(properties, col, {});
      const p = properties[col],
        v = Object.keys(opt).length ? opt : true;
      p.unique = p.unique ? [].concat(p.unique, v) : v;
      path = root + "/properties/" + escape(col) + "/unique";
    }
    diagnostics.push({
      path,
      origin,
      evidence,
      ...(name ? { physicalName: name } : {}),
      ...(sourceName ? { sourceName } : {}),
      ...(catalogLabel ? { catalogLabel } : {}),
      ...(issue ? { issue } : {}),
    });
  }
  return {
    unique,
    properties,
    diagnostics,
    complete: diagnostics.every((d) => !d.issue && d.origin !== "unknown"),
  };
}

module.exports = { discoverUnique, providers };

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const { PGlite } = require("@electric-sql/pglite");
const { generate } = require("../packages/flyway/src/internal/generate.cjs");
const { discover } = require("../packages/flyway/src/internal/discover.cjs");
const { validateFile, validateDocument } = require("../packages/tools/src/internal/validate.cjs");
const { fromSql, toSql } = require("../packages/tools/src/internal/sql.mjs");

test("all database profiles ship a self-contained schema", () => {
  const files = fs.globSync("examples/*/schema.dbapi.yaml");
  assert.equal(files.length, 37);
  const providers = new Set();
  for (const file of files) {
    const doc = validateFile(file);
    providers.add(doc.database.type);
  }
  assert.equal(providers.size, 37);
});

// The Flyway generator renders a fixed subset of DBAPI. It rejects every other root kind.
const unmodeled = [
  "tablespaces",
  "modules",
  "sequences",
  "collations",
  "domains",
  "types",
  "foreignTables",
  "procedures",
  "aggregates",
  "roles",
  "grants",
  "defaultPrivileges",
  "servers",
  "mappings",
  "publications",
  "subscriptions",
  "extensions",
];

// Derive the generated part of an example: drop unmodeled root kinds, functions with
// routine options or a procedural body, then every declaration or owned index, trigger
// or policy that points to a dropped declaration.
function modeled(source) {
  const doc = structuredClone(source);
  for (const kind of unmodeled) delete doc[kind];
  for (const [key, f] of Object.entries(doc.functions ?? {})) {
    const language = f.$body?.language ?? doc.database.language;
    if ("nullInput" in f || "$ext" in f || language !== "sql") delete doc.functions[key];
  }
  const pointers = (value, out = []) => {
    if (typeof value === "string" && value.startsWith("#/")) out.push(value);
    else if (value && typeof value === "object")
      for (const [k, v] of Object.entries(value)) if (k !== "components") pointers(v, out);
    return out;
  };
  const exists = (pointer) => {
    const [kind, key] = pointer.slice(2).split("/").map(decodeURIComponent);
    return kind === "components" || kind === "database" || Object.hasOwn(doc[kind] ?? {}, key);
  };
  for (let changed = true; changed; ) {
    changed = false;
    for (const [kind, map] of Object.entries(doc)) {
      if (["dbapi", "info", "database", "components"].includes(kind)) continue;
      for (const [key, entity] of Object.entries(map)) {
        for (const group of ["indexes", "triggers", "policies"])
          for (const [name, member] of Object.entries(entity[group] ?? {}))
            if (!pointers(member).every(exists)) {
              delete entity[group][name];
              if (!Object.keys(entity[group]).length) delete entity[group];
              changed = true;
            }
        if (!pointers(entity).every(exists)) {
          delete map[key];
          changed = true;
        }
      }
    }
  }
  return doc;
}

test("Flyway generation rejects the unmodeled part of the full PostgreSQL example", () => {
  const source = validateFile("examples/postgresql/schema.dbapi.yaml");
  assert.throws(() => generate(source), { message: "Unmodeled fields: " + unmodeled.join(", ") });
});

test("full PostgreSQL example supports discovery, fresh generation and its view and function", async () => {
  const source = modeled(validateFile("examples/postgresql/schema.dbapi.yaml"));
  async function replay(doc) {
    const db = new PGlite();
    try {
      const ddl = Object.values(generate(doc).files).join("\n");
      assert(!ddl.includes("net::text"));
      assert(!ddl.includes("CONSTRAINT anonymous_"));
      await db.exec(ddl);
      await db.exec(
        "INSERT INTO sales.customers VALUES(1,'customer@example.org'); INSERT INTO sales.orders(customer_id,reference,state,total,discount) VALUES(1,'ref','paid',10,2)",
      );
      const { rows } = await db.query(
        "SELECT reference, net::text AS amount FROM sales.receipts WHERE customer_id = $1 AND reference = $2",
        [1, "ref"],
      );
      assert.deepEqual(rows, [{ reference: "ref", amount: "8.00" }]);
      const { doc: result } = await discover(
        "postgresql",
        async (sql) => (await db.query(sql)).rows,
        false,
        "sales",
      );
      validateDocument(result);
      assert.equal(result.views.receipts.security, "invoker");
      assert(result.views.receipts.dependsOn.includes("#/functions/net_amount"));
      assert.equal(result.tables.orders.rowSecurity, "enabled");
      assert.match(result.tables.orders.policies.paid_read.$using, /paid/);
      return result;
    } finally {
      await db.close();
    }
  }
  const first = await replay(source);
  assert.deepEqual(await replay(first), first);
});

test("static SQL retains repeated mappings, literal defaults, checks and compact key terms", () => {
  const doc = fromSql(
    "CREATE TABLE p (a int,b int,PRIMARY KEY(a,b)); CREATE TABLE c (x int DEFAULT 0 CHECK(x>=0), s text DEFAULT 'new', ts timestamp DEFAULT now(), FOREIGN KEY(x,x) REFERENCES p(a,b)); CREATE INDEX ix ON c (x,s DESC) INCLUDE (ts) WHERE x>0",
  );
  validateDocument(doc);
  const c = doc.tables.c;
  assert.equal(c.properties.s.default, "new");
  assert.equal(c.properties.x.default, 0);
  assert.equal(c.properties.ts.$default, "now()");
  assert.deepEqual(c.indexes.ix.keys, ["x", { field: "s", direction: "desc" }]);
  assert.deepEqual(c.properties.x.foreignKeys.p.references, [
    { x: "#/tables/p/properties/a" },
    { x: "#/tables/p/properties/b" },
  ]);
  assert.deepEqual(fromSql(toSql(doc)), doc);
  c.properties.ts.$default = { language: "sql", expression: "now()" };
  assert.match(toSql(doc), /DEFAULT now\(\)/);
  c.properties.ts.$default.language = "mongo";
  assert.throws(() => toSql(doc));
});

test("vendor payloads and defaults remain opaque while obsolete authoring fields fail", () => {
  const doc = fromSql("CREATE TABLE a (id int PRIMARY KEY, payload jsonb)");
  const p = doc.tables.a.properties.payload;
  p.default = { $ref: "./missing.json", id: "a", extension: false, ref: "#/missing" };
  p.$ext = { language: "json", expression: { nullable: false, ref: "#/missing" } };
  assert.deepEqual(validateDocument(doc), doc);
  for (const extra of [
    { extension: {} },
    { $default: "now()" },
    { constraints: { pk: { kind: "primaryKey" } } },
    { unique: [true] },
  ]) {
    const copy = structuredClone(doc);
    Object.assign(copy.tables.a.properties.payload, extra);
    assert.throws(() => validateDocument(copy));
  }
});

test("catalog generation keeps pending checks and foreign keys on ALTER TABLE", async () => {
  const doc = modeled(validateFile("examples/postgresql/schema.dbapi.yaml"));
  const orders = doc.tables.orders;
  orders.constraints.checks.payload_object.$ext = { language: "sql", expression: "NOT VALID" };
  orders.properties.customer_id.foreignKeys.customer_fk.$ext = "NOT VALID";
  const sql = Object.values(generate(doc).files).join("\n");
  const db = new PGlite();
  try {
    await db.exec(sql);
    const snapshot = await discover(
      "postgresql",
      async (s) => (await db.query(s)).rows,
      false,
      "sales",
    );
    const t = validateDocument(snapshot.doc).tables.orders;
    assert.equal(t.constraints.checks.payload_object.$ext, "NOT VALID");
    assert.equal(t.properties.customer_id.foreignKeys.customer_fk.$ext, "NOT VALID");
    assert.match(
      generate(snapshot.doc).files["V1__schema.sql"],
      /ADD CONSTRAINT payload_object CHECK .* NOT VALID;/,
    );
  } finally {
    await db.close();
  }
});

test("the getting-started schema normalizes and round-trips through the public package", () => {
  const { normalize, validateDocument, toNative, fromNative } = require("@dbapi/tools");
  const source = fs.readFileSync("docs/guide.md", "utf8").match(/```yaml\n([\s\S]*?)\n```/);
  assert(source, "Expected the guide to include a DBAPI YAML example");
  const full = normalize(validateDocument(require("yaml").parse(source[1])));
  const sql = toNative(validateDocument(full));
  assert.deepEqual(normalize(fromNative("postgresql", sql)), full);
});

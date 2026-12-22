const test = require("node:test");
const assert = require("node:assert/strict");
const { PGlite } = require("@electric-sql/pglite");
const { fromSql, toSql, statements } = require("../src/internal/sql.mjs");
const { validateDocument } = require("../src/internal/validate.cjs");

function roundTrip(ddl, engine = "postgresql") {
  const doc = fromSql(ddl, engine);
  validateDocument(doc);
  const generated = toSql(doc);
  assert.deepEqual(fromSql(generated, engine), doc);
  return { doc, generated };
}

test("PostgreSQL replay retains null equality, covering keys and unique index semantics", async () => {
  const ddl = `CREATE TABLE items (
    id int, tenant int NOT NULL, label text, state text DEFAULT 'O''Brien, paid;',
    CONSTRAINT fields PRIMARY KEY (id,tenant) INCLUDE (state),
    CONSTRAINT uq UNIQUE NULLS NOT DISTINCT (tenant,label) INCLUDE (id) DEFERRABLE INITIALLY DEFERRED
  );
  CREATE UNIQUE INDEX uq_id_label ON items (id, label DESC NULLS LAST)
    INCLUDE (state) NULLS NOT DISTINCT WHERE tenant > 0;`;
  const { doc, generated } = roundTrip(ddl);
  const t = doc.tables.items;
  assert.equal(t.constraints.unique.uq.nullsNotDistinct, true);
  assert.deepEqual(t.constraints.primaryKey.fields.include, ["state"]);
  assert.equal(t.indexes.uq_id_label.nullsNotDistinct, true);
  const db = new PGlite();
  try {
    async function replay(sql) {
      await db.exec(sql);
      const rows = (
        await db.query(`SELECT indexrelid::regclass::text AS name,
        pg_get_indexdef(indexrelid) AS definition, indnullsnotdistinct, indnkeyatts, indnatts
        FROM pg_index WHERE indrelid='items'::regclass ORDER BY name`)
      ).rows;
      await db.exec("INSERT INTO items(id,tenant) VALUES(1,1)");
      assert.equal((await db.query("SELECT state FROM items")).rows[0].state, "O'Brien, paid;");
      await assert.rejects(
        db.exec("INSERT INTO items(id,tenant) VALUES(2,1)"),
        (e) => e.code === "23505",
      );
      await db.exec("DROP TABLE items");
      return rows;
    }
    assert.deepEqual(await replay(generated), await replay(ddl));
  } finally {
    await db.close();
  }
});

test("quoted member names remain identifiers and delimiters inside literals remain data", () => {
  const ddl = `CREATE TABLE "select" ("if" int, "index" text, "constraint" text,
    "a""b" text DEFAULT '); -- [ /*', val numeric(12,2) DEFAULT 123456789012345678.01);
    /* harmless comment ; */ CREATE INDEX by_id ON "select" ("if")`;
  assert.equal(statements(ddl).length, 2);
  const { doc } = roundTrip(ddl);
  assert.equal(doc.tables.select.properties['a"b'].default, "); -- [ /*");
  assert.equal(doc.tables.select.properties.val.$default, "123456789012345678.01");
});

test("ClickHouse partition and sort tuples retain ordered terms, settings and nested commas", () => {
  const { doc } = roundTrip(
    `CREATE TABLE events (
      account UInt64, ts DateTime('UTC'), code UInt32, comment1 LowCardinality(Nullable(String))
    ) ENGINE = MergeTree()
      PARTITION BY (toYYYYMM(ts), intDiv(code, 100))
      PRIMARY KEY (account, ts)
      ORDER BY (account, ts, ifNull(comment1, 'a,b'))
      TTL ts + INTERVAL 14 DAY DELETE SETTINGS index_granularity=4096`,
    "clickhouse",
  );
  const t = doc.tables.events;
  assert.deepEqual(t.partitioning.$terms, ["toYYYYMM(ts)", "intDiv(code, 100)"]);
  assert.deepEqual(t.layout.primaryKey, ["account", "ts"]);
  assert.deepEqual(t.layout.$orderBy, ["account", "ts", "ifNull(comment1, 'a,b')"]);
  assert.equal(t.lifecycle.expiry.$at, "ts + INTERVAL 14 DAY");
  assert(t.properties.comment1.nullable);
  const simple = roundTrip(
    "CREATE TABLE t(a UInt8,b UInt8) ENGINE=MergeTree PARTITION BY (a,b) ORDER BY tuple()",
    "clickhouse",
  );
  assert.deepEqual(simple.doc.tables.t.partitioning.terms, ["a", "b"]);
});

test("malformed statements and unsupported clauses cannot silently become types or defaults", () => {
  for (const bad of [
    "CREATE TABLE t(x text DEFAULT 'one' DEFAULT 'two')",
    "CREATE TABLE t(x int NOT NULL NULL)",
    "CREATE TABLE t(x int CHECK (x>0) DEFERRABLE)",
    "CREATE TABLE t(x text COMPRESSION lz4)",
    "CREATE TABLE t(x text STORAGE MAIN)",
    "CREATE TABLE t(x text); ALTER TABLE t ADD COLUMN n int DEFAULT 0, DROP COLUMN x",
    "CREATE TABLE t(x text); CREATE INDEX i ON t(x) INCLUDE (missing)",
    "CREATE TABLE t(x int DEFAULT ([)])",
    "CREATE TABLE t(x text DEFAULT 'bad\\u0000data')".replace("\\u0000", "\x00"),
    "CREATE TABLE t(x int DEFAULT 1); /* comment",
  ])
    assert.throws(() => fromSql(bad), bad);
  for (const clause of [
    "ENGINE = MergeTree ORDER BY x SAMPLE BY x",
    "ENGINE = MergeTree() SAMPLE BY (x) ORDER BY x",
    "ENGINE = MergeTree ORDER BY (x,)",
    "ENGINE = MergeTree ORDER BY x AS SELECT 1",
    "ENGINE = MergeTree ORDER BY x COMMENT 'table'",
    "ENGINE = MergeTree ORDER BY x TTL x DELETE WHERE x > 1",
  ])
    assert.throws(() => fromSql("CREATE TABLE t(x UInt64) " + clause, "clickhouse"), clause);
});

test("SQL generation rejects hidden clauses, competing term lists and invalid expression payloads", () => {
  const base = fromSql("CREATE TABLE t(x int, y text); CREATE INDEX ix ON t USING btree(x)");
  for (const edit of [
    (t) => (t.properties.x.type = "integer, hidden text"),
    (t) => (t.properties.x.type = "integer PRIMARY KEY"),
    (t) => (t.properties.x.name = "y"),
    (t) => (t.properties.x.$default = "1, hidden int"),
    (t) => (t.properties.x.$default = "0; DROP TABLE t"),
    (t) => (t.indexes.ix.$where = false),
    (t) => (t.indexes.ix.$keys = ["lower(x)"]),
    (t) => (t.indexes.ix.include = ["y", "y"]),
    (t) => (t.indexes.ix.nullsNotDistinct = true),
  ]) {
    const changed = structuredClone(base);
    edit(changed.tables.t);
    assert.throws(() => toSql(changed), String(edit));
  }
});

test("ClickHouse materialized views separate engine, keys, settings, target and query", () => {
  const { doc, generated } = roundTrip(
    `
    CREATE DATABASE sales;
    CREATE TABLE sales.orders (customer_id UInt64, total Decimal(18,2))
      ENGINE=MergeTree ORDER BY customer_id;
    CREATE TABLE sales.sink (customer_id UInt64, amount Decimal(38,2))
      ENGINE=SummingMergeTree ORDER BY customer_id;
    CREATE MATERIALIZED VIEW sales.totals (\`customer_id\` UInt64, \`amount\` Decimal(38, 2))
      ENGINE = SummingMergeTree ORDER BY customer_id
      SETTINGS index_granularity = 8192, auto_statistics_types = '', default_compression_codec = 'LZ4'
      AS SELECT customer_id, sum(total) AS amount FROM sales.orders GROUP BY customer_id;
    CREATE MATERIALIZED VIEW sales.copy TO sales.sink
      AS SELECT customer_id, sum(total) AS amount FROM sales.orders GROUP BY customer_id;
  `,
    "clickhouse",
  );
  const { totals, copy } = doc.materializedViews;
  assert.equal(totals.refresh, "onInsert");
  assert.deepEqual(totals.storage, {
    mode: "owned",
    $ext: "ENGINE = SummingMergeTree",
    layout: { orderBy: ["customer_id"] },
  });
  assert.equal(
    totals.$ext,
    "SETTINGS index_granularity = 8192, auto_statistics_types = '', default_compression_codec = 'LZ4'",
  );
  assert.equal(
    totals.$query,
    "SELECT customer_id, sum(total) AS amount FROM sales.orders GROUP BY customer_id",
  );
  assert.deepEqual(totals.properties, { customer_id: "UInt64", amount: "Decimal(38, 2)" });
  assert.deepEqual(totals.propertyOrder, ["customer_id", "amount"]);
  assert.equal(copy.storage, "#/tables/sink");
  assert.equal(copy.$query, totals.$query);
  assert.match(generated, /CREATE MATERIALIZED VIEW sales.copy TO sales.sink/);
  assert.equal(generated.match(/CREATE MATERIALIZED VIEW/g).length, 2);
});

test("ClickHouse inferred output fields stay implicit and TO may declare result columns", () => {
  const { doc } = roundTrip(
    `
    CREATE TABLE t(x UInt64) ENGINE = MergeTree ORDER BY x;
    CREATE MATERIALIZED VIEW inferred ENGINE = MergeTree ORDER BY x AS SELECT x FROM t;
    CREATE TABLE sink(x UInt64) ENGINE = Memory;
    CREATE MATERIALIZED VIEW copied TO sink (x UInt64) AS SELECT x FROM t;
  `,
    "clickhouse",
  );
  const { inferred, copied } = doc.materializedViews;
  assert(!("properties" in inferred));
  assert.deepEqual(inferred.storage.layout.$orderBy, ["x"]);
  assert.deepEqual(copied.properties, { x: "UInt64" });
  assert.equal(copied.storage, "#/tables/sink");
});

test("ClickHouse materialized views reject unknown targets and unsupported storage or refresh clauses", () => {
  for (const clause of [
    "TO absent",
    "ENGINE = MergeTree ORDER BY x POPULATE",
    "ENGINE = MergeTree PARTITION BY x ORDER BY x",
    "ENGINE = MergeTree ORDER BY x TTL x + INTERVAL 1 DAY",
    "REFRESH EVERY 1 DAY ENGINE = Memory",
  ])
    assert.throws(
      () => fromSql("CREATE MATERIALIZED VIEW v " + clause + " AS SELECT x FROM t", "clickhouse"),
      clause,
    );
  const doc = fromSql("CREATE MATERIALIZED VIEW v ENGINE = Memory AS SELECT 1 AS x", "clickhouse");
  for (const edit of [
    (v) => (v.refresh = "manual"),
    (v) => (v.storage = "#/tables/absent"),
    (v) => (v.storage.$ext = "CREATE MATERIALIZED VIEW v ENGINE = Memory AS SELECT 1 AS x"),
    (v) => (v.storage.layout = { orderBy: ["x"] }),
    (v) => (v.withData = true),
  ]) {
    const changed = structuredClone(doc);
    edit(changed.materializedViews.v);
    assert.throws(() => toSql(changed), String(edit));
  }
});

test("PostgreSQL enum references preserve namespaces, label order, quoting and empty types", async () => {
  const sql = `CREATE SCHEMA sales;
 CREATE TYPE sales.state AS ENUM ('new','paid','can''t ship');
 CREATE TYPE state AS ENUM ();
 CREATE TABLE orders (id integer primary key, s sales.state NOT NULL DEFAULT 'new');`;
  const { doc, generated } = roundTrip(sql);
  assert.equal(
    doc.tables.orders.properties.s.type,
    "#/enums/" + Object.keys(doc.enums).find((k) => doc.enums[k].namespace === "sales").replaceAll("~", "~0"),
  );
  const db = new PGlite();
  try {
    await db.exec(generated);
    await db.exec("insert into orders(id) values(1)");
    assert.equal((await db.query("SELECT s FROM orders")).rows[0].s, "new");
    assert.deepEqual(
      (await db.query("SELECT unnest(enum_range(NULL::sales.state))::text AS label")).rows.map(
        (r) => r.label,
      ),
      ["new", "paid", "can't ship"],
    );
  } finally {
    await db.close();
  }
});

const { test } = require("node:test");
const assert = require("node:assert/strict");
const { PGlite } = require("@electric-sql/pglite");
const { fromSql, toSql } = require("../lib/sql.mjs");

test("inline, cyclic and multiple PostgreSQL keys belong only to properties", () => {
  const d = fromSql(`
    CREATE TABLE shop.orders (
      id int PRIMARY KEY,
      customer_id int CONSTRAINT customer_fk REFERENCES shop.customers ON DELETE CASCADE NOT NULL
    );
    CREATE TABLE shop.customers (id int PRIMARY KEY, last_order int REFERENCES shop.orders (id));
    ALTER TABLE shop.orders ADD FOREIGN KEY (customer_id) REFERENCES shop.orders (id);`);
  const orders = d.tables["shop.orders"];
  assert.deepEqual(orders.properties.customer_id.foreignKeys, [
    { name: "customer_fk", references: "#/tables/shop.customers/properties/id", onDelete: "CASCADE" },
    { references: "#/tables/shop.orders/properties/id" },
  ]);
  assert.equal(orders.constraints.customer_fk, undefined);
  const sql = toSql(d);
  assert(sql.indexOf("ALTER TABLE") > sql.lastIndexOf("CREATE TABLE"));
  assert.deepEqual(fromSql(sql), d);
});

test("named and unnamed composite keys preserve pairing, order and actions", async () => {
  const d = fromSql(`
    CREATE TABLE accounts (tenant int, id int, PRIMARY KEY (tenant,id));
    CREATE TABLE orders (
      customer_id int, tenant int NOT NULL, other int,
      CONSTRAINT account_fk FOREIGN KEY (tenant,customer_id) REFERENCES accounts
        ON UPDATE CASCADE ON DELETE SET NULL (customer_id) DEFERRABLE INITIALLY DEFERRED,
      FOREIGN KEY (tenant,other) REFERENCES accounts (tenant,id) MATCH FULL
    );`);
  assert.equal(d.tables.orders.constraints, undefined);
  assert(!JSON.stringify(d).includes('"position":'));
  const sql = toSql(d);
  assert.match(sql, /CONSTRAINT account_fk FOREIGN KEY \(tenant, customer_id\) REFERENCES accounts \(tenant, id\)/);
  assert.match(sql, /ADD FOREIGN KEY \(tenant, other\) REFERENCES accounts \(tenant, id\) MATCH FULL/);
  assert.deepEqual(fromSql(sql), d);
  const db = new PGlite();
  try {
    await db.exec(sql);
    const { rows } = await db.query("SELECT pg_get_constraintdef(oid) AS ddl FROM pg_constraint WHERE conname='account_fk'");
    assert.match(rows[0].ddl, /ON UPDATE CASCADE ON DELETE SET NULL \(customer_id\) DEFERRABLE INITIALLY DEFERRED/);
  } finally {
    await db.close();
  }
});

test("FK generation uses physical names and rejects dangling or incomplete mappings", () => {
  const d = fromSql('CREATE TABLE "a/b" ("~" int PRIMARY KEY); CREATE TABLE t (x int REFERENCES "a/b" ("~"))');
  d.tables["a/b"].name = "customers";
  d.tables["a/b"].properties["~"].name = "id";
  assert.match(toSql(d), /REFERENCES customers \(id\)/);
  assert.throws(() => fromSql("CREATE TABLE t(id int REFERENCES missing (id))"));
  assert.throws(() => fromSql("CREATE TABLE t(id int REFERENCES t)"));
  assert.throws(() => fromSql("CREATE TABLE t(id int REFERENCES t (bad))"));
  assert.throws(() => fromSql("CREATE TABLE t(id int REFERENCES t (id, id))"));
});

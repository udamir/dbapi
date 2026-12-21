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
  assert.deepEqual(orders.properties.customer_id.foreignKeys, {
    customer_fk: { references: "#/tables/shop.customers/properties/id", onDelete: "CASCADE" },
    "shop.orders": { references: "#/tables/shop.orders/properties/id" },
  });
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
  assert(!JSON.stringify(d).includes('"group":'));
  assert.deepEqual(Object.keys(d.tables.orders.properties.tenant.foreignKeys), ["account_fk", "accounts"]);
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
  assert.deepEqual(Object.keys(d.tables.t.properties.x.foreignKeys), ["a/b"]);
  d.tables["a/b"].name = "customers";
  d.tables["a/b"].properties["~"].name = "id";
  assert.match(toSql(d), /REFERENCES customers \(id\)/);
  assert.throws(() => fromSql("CREATE TABLE t(id int REFERENCES missing (id))"));
  assert.throws(() => fromSql("CREATE TABLE t(id int REFERENCES t)"));
  assert.throws(() => fromSql("CREATE TABLE t(id int REFERENCES t (bad))"));
  assert.throws(() => fromSql("CREATE TABLE t(id int REFERENCES t (id, id))"));
});

test("foreign key maps reserve explicit names before numbering repeated targets", () => {
  const d = fromSql(`
    CREATE TABLE users (id int PRIMARY KEY);
    CREATE TABLE jobs (
      creator int REFERENCES users(id),
      editor int REFERENCES users(id),
      approver int CONSTRAINT users REFERENCES users(id),
      reviewer int CONSTRAINT "users~2" REFERENCES users(id)
    );
    CREATE TABLE teams (manager int REFERENCES users(id));`);
  const p = d.tables.jobs.properties;
  assert.deepEqual(Object.keys(p.creator.foreignKeys), ["users~3"]);
  assert.deepEqual(Object.keys(p.editor.foreignKeys), ["users~4"]);
  assert.equal(p.approver.foreignKeys.users.name, "users");
  assert.equal(p.reviewer.foreignKeys["users~2"].name, "users~2");
  assert.deepEqual(Object.keys(d.tables.teams.properties.manager.foreignKeys), ["users"]);
  const sql = toSql(d);
  assert.match(sql, /CONSTRAINT users FOREIGN KEY \(approver\)/);
  assert.match(sql, /CONSTRAINT "users~2" FOREIGN KEY \(reviewer\)/);
  assert.doesNotMatch(sql, /users~[34]/);
  assert.deepEqual(fromSql(sql), d);
});

test("multiple references to one table on a single property get distinct keys", () => {
  const d = fromSql(`
    CREATE TABLE contacts (id int PRIMARY KEY, code int UNIQUE);
    CREATE TABLE reports (contact int REFERENCES contacts(id) REFERENCES contacts(code));`);
  const keys = d.tables.reports.properties.contact.foreignKeys;
  assert.equal(keys.contacts.references, "#/tables/contacts/properties/id");
  assert.equal(keys["contacts~2"].references, "#/tables/contacts/properties/code");
  assert.deepEqual(fromSql(toSql(d)), d);
});

test("repeated targets round trip when ALTER statements reverse property order", () => {
  const d = fromSql(`
    CREATE TABLE users (id int PRIMARY KEY);
    CREATE TABLE jobs (creator int, editor int);
    ALTER TABLE jobs ADD FOREIGN KEY (editor) REFERENCES users(id);
    ALTER TABLE jobs ADD FOREIGN KEY (creator) REFERENCES users(id);`);
  assert.deepEqual(fromSql(toSql(d)), d);
});

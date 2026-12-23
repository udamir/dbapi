const test = require("node:test");
const assert = require("node:assert/strict");
const Ajv = require("ajv/dist/2020");
const schema = require("../dbapi.schema.json");
const check = new Ajv({ strict: true, allErrors: true }).compile(schema);
const valid = (input) => assert(check(input), JSON.stringify(check.errors));
const doc = (database, fields) => ({ dbapi: "0.1.0", database, ...fields });

test("routines accept untyped and unnamed parameters, untyped results and procedure returns", () => {
  valid(
    doc("duckdb", {
      functions: {
        net: {
          parameters: { gross: { mode: "in" }, rate: { mode: "in", default: 0 } },
          parameterOrder: ["gross", "rate"],
          returns: { cardinality: "one" },
          $body: "gross / (1 + rate)",
        },
        rows: { parameters: { t: { mode: "in" } }, returns: { cardinality: "many" }, $body: "SELECT 1" },
      },
    }),
  );
  valid(
    doc("redshift", {
      functions: {
        cents: {
          parameters: { arg1: { type: "DECIMAL(14,2)", mode: "in", unnamed: true } },
          returns: "BIGINT",
          volatility: "immutable",
          $body: "SELECT CAST($1 * 100 AS BIGINT)",
        },
      },
    }),
  );
  valid(
    doc("snowflake", {
      procedures: {
        apply: {
          parameters: { ids: { type: "#/types/ids", mode: "in", $ext: "READONLY" } },
          returns: "NUMBER(18,0)",
          $body: "BEGIN RETURN 0; END;",
        },
      },
    }),
  );
  assert(!check(doc("duckdb", { functions: { f: { parameters: { a: {} }, returns: "int" } } })));
  assert(
    !check(doc("duckdb", { functions: { f: { returns: { type: "int", properties: { a: "int" }, cardinality: "one" } } } })),
  );
  assert(!check(doc("mysql", { functions: { f: { returns: "int", volatility: "pure" } } })));
});

test("routines and streams point to the container or table they belong to", () => {
  valid(
    doc("cosmosdb", {
      collections: {
        orders: {
          triggers: {
            stamp: { timing: "pre", events: ["create"], level: "item", $body: "function stamp() {}" },
          },
        },
      },
      functions: { net: { target: "#/collections/orders", returns: { cardinality: "one" } } },
      procedures: { create: { target: "#/collections/orders", $body: "function create() {}" } },
    }),
  );
  valid(doc("dynamodb", { streams: { orders: { target: "#/collections/orders" } } }));
});

test("roles declare principal kinds and grants can target the database", () => {
  valid(
    doc("sqlserver", {
      roles: { reader: {}, app: { kind: "user", memberships: ["#/roles/reader"] } },
      grants: { unmask: { target: "#/database", grantee: "#/roles/reader", privileges: ["UNMASK"] } },
    }),
  );
  assert(!check(doc("sqlserver", { roles: { app: { kind: "login" } } })));
});

test("jobs run a body or a routine with a literal configuration", () => {
  const job = (fields) => doc("timescaledb", { jobs: { scan: { schedule: { value: 5, unit: "minutes" }, ...fields } } });
  valid(job({ routine: "#/procedures/scan", config: { threshold: "15 minutes" } }));
  valid(job({ $body: "CALL scan()" }));
  assert(!check(job({ routine: "#/procedures/scan", $body: "CALL scan()" })));
  assert(!check(job({ config: { threshold: "15 minutes" } })));
});

test("servers name a wrapper and subscriptions can address remote publications", () => {
  valid(
    doc("postgresql", {
      servers: { billing: { wrapper: "postgres_fdw", $ext: "OPTIONS (host 'billing.internal')" } },
      subscriptions: {
        archive: {
          connection: "host=archive.internal dbname=billing",
          secretRef: "archive-replication",
          remotePublications: ["archived_invoices"],
        },
      },
    }),
  );
  const sub = (fields) => doc("postgresql", { subscriptions: { s: fields } });
  assert(!check(sub({ source: "#/servers/billing", connection: "host=a" })));
  assert(!check(sub({ publications: ["#/publications/p"], remotePublications: ["p"] })));
});

test("materialized views refresh automatically and partition owned storage", () => {
  valid(
    doc("cassandra", {
      materializedViews: {
        by_id: {
          $query: "SELECT * FROM events WHERE id IS NOT NULL",
          refresh: "automatic",
          storage: { mode: "owned", partitioning: { method: "hash", terms: ["id"] } },
        },
      },
    }),
  );
  valid(
    doc("oracle", {
      materializedViews: {
        totals: {
          $query: "SELECT 1 FROM dual",
          refresh: { mode: "scheduled", $schedule: "NEXT SYSDATE + 1", $ext: "COMPLETE" },
        },
      },
    }),
  );
});

test("type kinds use the documented vocabulary", () => {
  valid(doc("oracle", { types: { refs: { kind: "multiset", items: "NUMBER" } } }));
  assert(!check(doc("oracle", { types: { refs: { kind: "nested" } } })));
});

const assert = require("node:assert/strict");
const test = require("node:test");
const Ajv = require("ajv/dist/2020");
const schema = require("../dbapi.schema.json");
const { expand, compact } = require("../../tools/src/internal/compact.mjs");

const check = new Ajv({ strict: true, ownProperties: true }).compile(schema);
function valid(document) {
  const full = expand(document);
  for (const form of [document, full, compact(full)]) {
    assert(check(form), JSON.stringify(check.errors));
  }
}
function invalid(document) {
  assert.equal(check(document), false, JSON.stringify(document));
}
const table = (fields) => ({ dbapi: "0.1.0", database: "postgresql", tables: { orders: fields } });
const column = (field) => table({ properties: { amount: field } });
const view = (fields) => ({
  dbapi: "0.1.0",
  database: "clickhouse",
  materializedViews: { totals: { $query: "SELECT sum(amount) AS total FROM orders", ...fields } },
});

test("record schema preserves literal defaults and separates identity and computed settings", () => {
  for (const value of [false, null, 0, { $default: "literal" }]) {
    valid(column({ type: "jsonb", default: value }));
    invalid(column({ type: "jsonb", default: value, $default: "now()" }));
  }
  const identity = { kind: "identity", mode: "always", start: "9223372036854775807", increment: -1 };
  valid(column({ type: "bigint", generation: identity }));
  for (const increment of [0, "0", "-00"]) invalid(column({ generation: { ...identity, increment } }));
  invalid(column({ generation: { ...identity, $compute: "10" } }));
  invalid(column({ generation: identity, default: 0 }));
  invalid(column({ generation: { kind: "computed", mode: "stored" } }));
  valid(column({ generation: { kind: "computed", mode: "stored", $compute: "tax + total" } }));
});

test("structured and native terms, timing choices and partition bounds are independent", () => {
  valid(
    table({
      properties: { id: "bigint", email: "text" },
      indexes: { by_id: ["id"], by_email: { $keys: ["id", "lower(email)"] } },
      partitioning: { method: "hash", terms: ["id"] },
      layout: { orderBy: ["id"], $clusterBy: ["lower(email)"] },
      lifecycle: { cleanup: { action: "expire", duration: { value: 30, unit: "days" } } },
    }),
  );
  for (const spec of [
    { indexes: { bad: { keys: ["id"], $keys: ["id"] } } },
    { indexes: { bad: { keys: [{ field: "id" }] } } },
    { indexes: { bad: { keys: ["id"], nullsNotDistinct: true } } },
    { indexes: { bad: { keys: [{ field: "email", $ext: "text_ops" }] } } },
    { layout: { orderBy: ["id"], $orderBy: ["id"] } },
    { partitioning: { method: "hash", terms: ["id"], $terms: ["id"] } },
    { partitionOf: { table: "#/tables/parent", defaultPartition: false } },
    { lifecycle: { rule: { action: "delete", $duration: "1 DAY", $at: "created" } } },
    { temporal: { mode: "systemVersioned", period: ["start", "start"] } },
    { triggers: { log: { timing: "after", events: ["insert"], level: "row" } } },
  ])
    invalid(table(spec));
});

test("materialized views keep owned storage separate from external targets and scheduling", () => {
  valid(view({ refresh: "onInsert", storage: "#/tables/totals" }));
  valid(
    view({
      refresh: { mode: "scheduled", $schedule: "EVERY 1 HOUR" },
      storage: { mode: "owned", $ext: "ENGINE = MergeTree", layout: { orderBy: ["total"] } },
    }),
  );
  invalid(view({ refresh: "manual", materialization: { refresh: "manual" } }));
  invalid(view({ refresh: { mode: "manual", $schedule: "EVERY 1 HOUR" } }));
  invalid(
    view({ storage: { mode: "external", target: "#/tables/totals", indexes: { by_id: ["id"] } } }),
  );
  invalid(view({ storage: { mode: "owned", target: "#/tables/totals" } }));
});

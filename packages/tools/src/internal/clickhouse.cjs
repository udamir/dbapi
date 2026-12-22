// The catalog contains complete DDL. Only project supported clauses into DBAPI.
const assert = require("node:assert/strict");
const { escape } = require("./references.cjs");
const sql = (value) => ({ language: "sql", value });
const prefix = (k) => "#/materializedViews/" + escape(k) + "/properties/";
function storage(entity, o, group) {
  if (group === "views") return;
  const mv = group === "materializedViews";
  const terms = (kind, text) => {
    // ClickHouse reports a comma-separated SQL list, including any nested
    // call arguments. A single expression switches the entire list to SQL.
    const list = require("./sql.mjs").parts(text, ",");
    assert(list.length && list.every(Boolean), "Expected nonempty " + kind);
    if (!list.every((n) => /^[A-Za-z_]\w*$/.test(n))) return { ["$" + kind]: list };
    const root = mv ? prefix(o.name) : "#/tables/" + escape(o.name) + "/properties/";
    return { [kind]: list.map((n) => ({ field: root + escape(n) })) };
  };
  let tail = o.engine_full || o.engine;
  if (mv) {
    const suffix = " AS " + entity.query;
    assert(o.create_table_query.endsWith(suffix), "Unsupported materialized view query");
    const header = o.create_table_query.slice(0, -suffix.length);
    const match = header.match(/ ENGINE = (SummingMergeTree ORDER BY .+)$/s);
    assert(
      match && !/ REFRESH | POPULATE | TO /.test(header),
      "Only owned incremental views supported",
    );
    tail = match[1];
  }
  const [body, settings, ...extra] = tail.split(" SETTINGS ");
  assert(!extra.length, "Ambiguous SETTINGS");
  if (settings) entity.extension = sql("SETTINGS " + settings);
  if (mv) {
    const key = body.slice("SummingMergeTree ORDER BY ".length).replace(/^\((.*)\)$/, "$1");
    entity.materialization = {
      refresh: "onInsert",
      storage: {
        mode: "owned",
        layout: terms("orderBy", key),
        extension: sql("ENGINE = SummingMergeTree"),
      },
    };
    return;
  }
  entity.storage = { extension: sql("ENGINE = " + o.engine) };
  if (o.partition_key)
    entity.partitioning = { method: "expression", ...terms("terms", o.partition_key) };
  if (o.sorting_key)
    entity.layout = {
      ...terms("orderBy", o.sorting_key),
      ...(o.primary_key ? terms("primaryKey", o.primary_key) : {}),
    };
  const ttl = body.split(" TTL ")[1];
  if (ttl) {
    const rules = ttl.split(/,\s*/).map((text) => {
      const match = /^(\w+ \+ toIntervalDay\(\d+\))(?: DELETE| TO VOLUME '([a-zA-Z0-9_]+)')?$/.exec(
        text,
      );
      assert(match, "Unsupported TTL " + text);
      return match[2]
        ? { expression: match[1], action: "move", destination: { kind: "volume", name: match[2] } }
        : { expression: match[1], action: "delete" };
    });
    if (rules.length === 1 && rules[0].action === "delete") entity.lifecycle = { expiry: rules[0] };
    else {
      entity.lifecycle = Object.fromEntries(rules.map((rule, i) => ["rule" + (i + 1), rule]));
      entity.lifecycleOrder = Object.keys(entity.lifecycle).map(
        (k) => "#/tables/" + escape(o.name) + "/lifecycle/" + k,
      );
    }
  }
}
function renderStorage(v, key, ident, expr) {
  const m = v.materialization,
    s = m?.storage;
  assert(
    m?.refresh === "onInsert" && s?.mode === "owned" && s.layout?.orderBy?.length,
    "Expected ordered owned incremental storage",
  );
  const only = (o, keys) =>
    assert(
      Object.keys(o).every((k) => keys.includes(k)),
      "Unsupported storage metadata",
    );
  only(m, ["refresh", "storage"]);
  only(s, ["mode", "extension", "layout"]);
  only(s.layout, ["orderBy"]);
  assert(
    s.extension?.language === "sql" && s.extension.value === "ENGINE = SummingMergeTree",
    "Unsupported view engine",
  );
  const names = new Map(
    Object.entries(v.properties).map(([k, p]) => [prefix(key) + escape(k), p.name || k]),
  );
  const order = s.layout.orderBy.map((t) => {
    if (t.nativeTerm) {
      only(t, ["nativeTerm"]);
      return expr(t.nativeTerm);
    }
    only(t, ["field"]);
    assert(names.has(t.field), "Expected a local materialized view property");
    return ident(names.get(t.field));
  });
  let result =
    s.extension.value +
    " ORDER BY " +
    (order.length === 1 ? order[0] : "(" + order.join(", ") + ")");
  if (v.extension) {
    assert(
      v.extension.language === "sql" && /^SETTINGS \w+\s*=/.test(v.extension.value),
      "Unsupported view settings",
    );
    result += " " + expr(v.extension.value);
  }
  return result;
}
module.exports = { storage, renderStorage };

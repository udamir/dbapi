// Enrich the internal catalog projection before publishing DBAPI 0.1.0.
const convert = require("./project-catalog.cjs");
const { resolve } = require("../../../tools/src/internal/references.cjs");
const assert = require("node:assert/strict");
const chCatalog = async (query, namespace) => ({
  version: (await query("SELECT version() AS v"))[0].v,
  objects: await query(`SELECT name, engine, engine_full, sorting_key, primary_key, partition_key,
    create_table_query, as_select FROM system.tables WHERE database='${namespace}' ORDER BY name`),
  columns:
    await query(`SELECT table AS owner, name,type,default_kind,default_expression,compression_codec
    FROM system.columns WHERE database='${namespace}' ORDER BY table,position`),
  indexes:
    await query(`SELECT table AS owner,name,expr,type_full,granularity FROM system.data_skipping_indices
    WHERE database='${namespace}' ORDER BY table,name`),
});
function normalize(cat) {
  const ids = cat.objects.map((o) => o.name).filter((n) => /^\.inner_id\.[a-f\d-]{36}$/.test(n));
  assert(ids.length <= 1, "Cannot associate more than one private backing table");
  if (!ids.length) return cat;
  // Keep private storage in catalog comparisons, normalize only its assigned UUID.
  const copy = structuredClone(cat);
  for (const o of copy.objects)
    if (o.name === ids[0]) {
      o.name = ".inner_id.generated";
      o.create_table_query = o.create_table_query.replace(ids[0], o.name);
    }
  for (const row of [...copy.columns, ...copy.indexes])
    if (row.owner === ids[0]) row.owner = ".inner_id.generated";
  return copy;
}
async function discover(engine, query, flywayHistory, namespace) {
  assert.match(namespace, /^[a-z_][a-z0-9_]*$/);
  const pg = engine === "postgresql";
  const catalog = normalize(
    await (pg ? require("./pg-catalog.cjs")(query, namespace) : chCatalog(query, namespace)),
  );
  // The default Flyway metadata table is installed alongside unqualified DDL.
  if (flywayHistory && namespace === (pg ? "public" : "default")) {
    const history = "flyway_schema_history";
    catalog.objects = catalog.objects.filter((o) => o.name !== history);
    for (const key of [
      "columns",
      "indexes",
      "constraints",
      "dependencies",
      "routineDependencies",
      "policies",
    ]) {
      if (catalog[key]) catalog[key] = catalog[key].filter((row) => row.owner !== history);
    }
  }
  const { doc, issues } = convert(engine, catalog, namespace);
  assert(
    doc.tables || doc.views || doc.enums || doc.materializedViews,
    "No supported objects in the selected namespace",
  );
  doc.namespaces = { [namespace]: { name: namespace } };
  for (const obj of catalog.objects) {
    const name = obj.name;
    if (name === ".inner_id.generated") continue;
    if (pg) assert(["v", "r"].includes(obj.kind) && !obj.bounds, "Unmodeled relation");
  }
  for (const c of catalog.columns) {
    if (c.identity_kind) assert(c.identity_settings);
    if (c.enum_type) assert.equal(c.type, namespace + "." + c.typename);
  }
  for (const i of catalog.indexes) if (pg) assert(i.valid, "Invalid index");
  for (const issue of issues)
    if (["CHECK", "CONSTRAINT", "TABLE_KIND"].includes(issue.code)) throw Error(issue.message);
  const warnings = issues.filter((x) => !["ENGINE", "ELEMENT"].includes(x.code));
  if (!pg)
    warnings.push({
      path: "#/tables",
      code: "LAYOUT",
      message: "Sorting does not enforce uniqueness. Storage settings may include server defaults.",
    });
  function visit(v) {
    if (typeof v === "string" && v.startsWith("#/")) resolve(doc, v);
    else if (v && typeof v === "object") Object.values(v).forEach(visit);
  }
  visit(doc);
  return {
    coverage: { status: "partial", scope: namespace, visibility: "catalogReader" },
    doc: require("./publish-catalog.cjs").publish(doc),
    catalog,
    warnings,
  };
}
module.exports = { discover };

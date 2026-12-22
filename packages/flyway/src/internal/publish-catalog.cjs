// Convert the bounded PG/CH catalog projections at the serialization boundary.
const { escape, resolve } = require("../../../tools/src/internal/references.cjs");
const assert = require("node:assert/strict");
const sql = (value) => ({ language: "sql", value });
function publish(raw) {
  const d = { dbapi: "0.1.0", ...structuredClone(raw) };
  d.dbapi = "0.1.0";
  for (const [k, e] of Object.entries(d.enums || {}))
    if (e.options) {
      e.order = e.options.order.map((v) => "#/enums/" + escape(k) + "/values/" + escape(v));
      delete e.options;
    }
  for (const group of ["tables", "views", "materializedViews"])
    for (const [k, t] of Object.entries(d[group] || {})) {
      for (const p of Object.values(t.properties || {})) {
        if (p.nativeType) p.type = p.typeRef || p.nativeType;
        delete p.nativeType;
        delete p.typeRef;
        const o = p.options;
        if (o?.identity) p.generation = { kind: "identity", mode: o.identity };
        if (o?.generation)
          p.generation = {
            kind: "computed",
            mode: o.generation === "ALIAS" ? "virtual" : "stored",
            expression: o.expression,
          };
        if (o?.codec) p.extension = sql(o.codec);
        delete p.options;
        if (d.database.type === "clickhouse" && /^LowCardinality\(Nullable\(/.test(p.type))
          p.nullable = true;
      }
      for (const c of Object.values(t.constraints || {})) {
        if (c.options?.validated !== undefined)
          c.validation.state = c.options.validated ? "validated" : "unvalidated";
        delete c.options;
      }
      for (const i of Object.values(t.indexes || {})) {
        if (i.options?.granularity) {
          i.extension = sql("GRANULARITY " + i.options.granularity);
          i.purpose = "skipping";
        }
        delete i.options;
        for (const term of i.keys) {
          if (term.options?.opclass) term.extension = sql(term.options.opclass);
          delete term.options;
        }
      }
    }
  require("../../../tools/src/internal/native.cjs").inspect(d, {
    internal: true,
    lookup: (p) => resolve(d, p),
  });
  // Catalog-specific names and database versions are physical evidence only.
  // Never promote migration identifiers or sandbox names to release metadata.
  return require("../../../tools/src/internal/format.mjs").fromCatalogModel(d);
}
module.exports = { publish };

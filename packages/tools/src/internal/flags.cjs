// DBAPI declaration flags only. Never traverse schema keywords, data or native options.
function flag(node, key) {
  if (!Object.hasOwn(node, key)) return false;
  if (typeof node[key] !== "boolean") throw new TypeError("Expected boolean " + key);
  return node[key];
}

// Compact a copy after composition. An explicit false in a partial document can
// still matter for detecting a conflict with another declaration.
function compact(doc) {
  const result = structuredClone(doc);
  function omit(node, ...keys) {
    if (!node || typeof node !== "object") return;
    for (const key of keys) if (!flag(node, key)) delete node[key];
  }
  function properties(fields) {
    for (const field of Object.values(fields || {})) {
      omit(field, "required", "nullable");
      for (const key of ["primaryKey", "unique"]) {
        if (field[key] === false) delete field[key];
        for (const item of [].concat(field[key] ?? [])) omit(item, "deferrable");
      }
      for (const c of Object.values(field.constraints || {})) omit(c, "deferrable");
      for (const fk of Object.values(field.foreignKeys || {})) omit(fk, "deferrable");
      properties(field.properties);
    }
  }
  for (const group of [
    "tables",
    "collections",
    "keyPatterns",
    "views",
    "materializedViews",
    "foreignTables",
    "types",
  ]) {
    for (const entity of Object.values(result[group] || {})) {
      properties(entity.properties);
      properties(entity.paths);
      omit(entity, "withData", "defaultPartition");
      for (const set of [entity.keys, entity.indexes])
        for (const entry of Object.values(set || {})) omit(entry, "unique");
      for (const c of Object.values(entity.constraints || {})) omit(c, "deferrable");
      if (entity.partitioning) omit(entity.partitioning, "addressable");
    }
  }
  for (const grant of Object.values(result.grants || {})) omit(grant, "grantOption");
  for (const collation of Object.values(result.collations || {})) omit(collation, "caseSensitive");
  for (const op of Object.values(result.operations || {})) {
    const params = op.command?.parameters;
    if (params && !Array.isArray(params))
      for (const param of Object.values(params)) omit(param, "optional", "nullable");
  }
  return result;
}
module.exports = { flag, compact };

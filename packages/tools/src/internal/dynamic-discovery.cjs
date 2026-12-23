// W15. Inputs are in-memory converter arguments, not a second DBAPI format.
// "exact" addresses the reviewed member contract at this revision only. It
// does not attest physical enforcement, contents, or coverage of other objects.
const assert = require("node:assert/strict");
const { isDeepStrictEqual: same } = require("node:util");
const { expand, compact } = require("./compact.mjs");
const { escape, resolve } = require("./references.cjs");
const { validateDocument } = require("./validate.cjs");
const map = (v) => v !== null && typeof v === "object" && !Array.isArray(v);
const text = (v) => typeof v === "string" && v.trim().length > 0;
const sources = {
  dynamodb: "DescribeTable",
  cosmosdb: "GetContainer",
  firestore: "listCollectionIds",
  couchbase: "ListScopes",
  couchdb: "GetDatabase",
  qdrant: "GetCollection",
  hbase: "TableSchema",
  influxdb: "information_schema.columns",
  influxdb3: "information_schema.columns",
};

// Project only facts the native metadata actually supplies. A partition path,
// search index, family or observed document does not establish a required field.
function catalogFacts(provider, db, entity, name, value) {
  const fields = new Map();
  const add = (key, type, options = {}) => {
    assert(text(key) && text(type) && !fields.has(key), "Missing or duplicate catalog field");
    fields.set(key, { type, ...options });
  };
  let families;
  switch (provider) {
    case "dynamodb": {
      const t = value.Table;
      assert(
        t?.TableName === name &&
          Array.isArray(t.AttributeDefinitions) &&
          Array.isArray(t.KeySchema),
        "Expected DescribeTable metadata",
      );
      assert(
        t.KeySchema.length >= 1 && t.KeySchema.length <= 2,
        "Expected partition key and optional sort key",
      );
      for (const [i, key] of t.KeySchema.entries()) {
        assert(key.KeyType === ["HASH", "RANGE"][i], "Invalid DynamoDB key role");
        const defs = t.AttributeDefinitions.filter((d) => d.AttributeName === key.AttributeName);
        assert(
          defs.length === 1 && ["S", "N", "B"].includes(defs[0].AttributeType),
          "Missing or conflicting key type",
        );
        add(key.AttributeName, defs[0].AttributeType, { required: true });
      }
      break;
    }
    case "cosmosdb":
      assert(
        value.id === name && Array.isArray(value.partitionKey?.paths),
        "Expected a matching NoSQL container",
      );
      add("id", "string", { required: true });
      break;
    case "firestore":
      assert(
        Array.isArray(value.collectionIds) && value.collectionIds.includes(name),
        "Collection absent from listCollectionIds",
      );
      break;
    case "couchbase":
      assert(
        value.scopes?.some(
          (scope) =>
            scope.name === (entity.namespace ?? db.defaultNamespace ?? "_default") &&
            scope.collections?.some((c) => c.name === name),
        ),
        "Collection absent from expected scope",
      );
      break;
    case "couchdb":
      assert(value.db_name === name, "Expected matching CouchDB database");
      break;
    case "qdrant":
      // The collection name is in the request URI, not the response body.
      assert(
        value.status === "ok" &&
          map(value.result?.config?.params) &&
          map(value.result.payload_schema),
        "Expected collection configuration",
      );
      break;
    case "hbase":
      assert(value.name === name && Array.isArray(value.ColumnSchema), "Expected TableSchema");
      families = new Set(value.ColumnSchema.map((c) => c.name));
      assert(families.size && [...families].every(text), "Invalid column family");
      break;
    case "influxdb":
    case "influxdb3":
      assert(Array.isArray(value) && value.length, "Expected information_schema.columns rows");
      for (const row of value) {
        assert(
          row.table_name === name &&
            row.table_schema === (entity.namespace ?? db.defaultNamespace ?? "iox"),
          "Column outside requested table",
        );
        if (row.column_name === "time") continue;
        assert(["YES", "NO"].includes(row.is_nullable), "Unknown column nullability");
        add(row.column_name, row.data_type, { nullable: row.is_nullable === "YES" });
      }
      break;
  }
  return { fields, families };
}

/**
 * @typedef {{target:string,source:string,revision:string} & (
 *   {kind:'catalog',value:object} | {kind:'sample',value:unknown} |
 *   {kind:'approved',value:object}
 * )} Evidence
 * @param {object} inventory DBAPI with the physical owners in scope.
 * @param {Evidence[]} records Catalog responses and approved DBAPI, pinned
 * to the same snapshot revision. Samples are discarded without inspecting data.
 */
function discoverDynamic(inventory, records) {
  const doc = expand(inventory),
    db = doc.database,
    provider = db?.type;
  assert(doc.dbapi === "0.1.0" && Object.hasOwn(sources, provider), "Unsupported W15 provider");
  assert(Array.isArray(records), "Expected evidence records");
  const group = ["hbase", "influxdb", "influxdb3"].includes(provider) ? "tables" : "collections";
  const owners = new Map(
    Object.entries(doc[group] ?? {}).map(([key, entity]) => [
      "#/" + group + "/" + escape(key),
      { entity, name: entity.name ?? key },
    ]),
  );
  assert(owners.size, "No dynamic owners in scope");
  const diagnostics = [],
    evidence = [];
  let blocked = false,
    exact = true;
  function report(record, path, code, message, severity = "error") {
    diagnostics.push({
      code,
      path,
      source: record?.source ?? "inventory",
      revision: record?.revision ?? null,
      severity,
      message,
    });
    if (severity === "error") blocked = true;
    if (severity !== "info") exact = false;
  }
  for (const record of records) {
    assert(
      map(record) &&
        owners.has(record.target) &&
        ["catalog", "sample", "approved"].includes(record.kind) &&
        text(record.source) &&
        text(record.revision) &&
        Object.hasOwn(record, "value"),
      "Invalid or unrelated W15 evidence",
    );
    const owner = owners.get(record.target);
    if (record.kind === "sample") {
      report(
        record,
        record.target + "/properties",
        "SAMPLE_IGNORED",
        "Observations cannot establish fields, requiredness, closure or deletion.",
        "info",
      );
      continue;
    }
    if (owner[record.kind])
      report(
        record,
        record.target,
        "DUPLICATE_SOURCE",
        "Select one source of this kind for the requested revision.",
      );
    else owner[record.kind] = record;
  }
  for (const [path, { entity, name, catalog, approved }] of owners) {
    const members = path + "/properties";
    if (!catalog) {
      report(
        approved,
        path + "/additionalProperties",
        "CLOSURE_UNKNOWN",
        "Missing current owner metadata. No closed or open contract inferred.",
      );
      continue;
    }
    let facts;
    try {
      assert(catalog.source === sources[provider], "Wrong catalog source for provider");
      facts = catalogFacts(provider, db, entity, name, catalog.value);
    } catch (e) {
      report(catalog, path, "CATALOG_MISMATCH", e.message);
      continue;
    }
    let reviewed;
    if (approved) {
      try {
        assert(approved.revision === catalog.revision, "Evidence revisions differ");
        validateDocument(approved.value);
        const revision = expand(approved.value);
        for (const k of ["type", "name", "version", "catalog", "defaultNamespace"])
          assert(same(db[k], revision.database[k]), "Database scope differs at " + k);
        reviewed = resolve(revision, path);
        assert(
          (reviewed.name ?? Object.keys(doc[group]).find((k) => doc[group][k] === entity)) === name,
          "Physical name differs",
        );
        for (const k of ["catalog", "namespace", "id"])
          if (entity[k] !== undefined || k !== "id")
            assert(same(entity[k], reviewed[k]), "Owner mismatch at " + k);
        assert(map(reviewed.properties), "Missing reviewed property map");
      } catch (e) {
        report(approved, path, "APPROVAL_MISMATCH", e.message);
        continue;
      }
    }
    // A native dynamic owner permits additional attributes. An approved contract
    // may intentionally restrict these. This is not a storage enforcement claim.
    const open = reviewed ? reviewed.additionalProperties === true : true;
    if (Object.hasOwn(entity, "additionalProperties") && entity.additionalProperties !== open)
      report(
        approved ?? catalog,
        path + "/additionalProperties",
        "CLOSURE_CONFLICT",
        "Review conflicting openness evidence.",
      );
    if (open) entity.additionalProperties = true;
    else delete entity.additionalProperties;
    if (!reviewed)
      report(
        catalog,
        members,
        "INCOMPLETE_MEMBERS",
        "Catalog facts only. Unlisted properties and requiredness are unresolved.",
        "warning",
      );
    const fields = new Map(Object.entries(entity.properties ?? {}));
    for (const [key, field] of fields) {
      if (reviewed && !Object.hasOwn(reviewed.properties, key))
        report(
          approved,
          members + "/" + escape(key),
          "UNRECONCILED_FIELD",
          "Missing in reviewed contract. Removal is not authorized.",
        );
    }
    for (const [key, property] of Object.entries(reviewed?.properties ?? {})) {
      const pointer = members + "/" + escape(key);
      if (facts.families && !facts.families.has(key.split(":")[0]))
        report(
          catalog,
          pointer,
          "MISSING_FAMILY",
          "The declared qualifier has no matching column family.",
        );
      const prev = fields.get(key);
      if (prev && Object.keys(prev).some((k) => !same(prev[k], property[k])))
        report(
          approved,
          pointer,
          "FIELD_CONFLICT",
          "The observed descriptor differs from the approved declaration.",
        );
      fields.set(key, property);
    }
    for (const [key, physical] of facts.fields) {
      const property = fields.get(key);
      if (
        (!property && reviewed) ||
        (property &&
          Object.entries(physical).some(([k, v]) =>
            k === "type" ? property.type !== v : (property[k] ?? false) !== v,
          ))
      )
        report(
          catalog,
          members + "/" + escape(key),
          "FIELD_CONFLICT",
          "The catalog and member declaration disagree.",
        );
      if (!property) fields.set(key, physical);
    }
    if (fields.size || reviewed) entity.properties = Object.fromEntries(fields);
    evidence.push({
      target: path,
      revision: catalog.revision,
      source: catalog.source,
      nativeFields: [...facts.fields.keys()],
      approvedSource: approved?.source ?? null,
      approvedFields: Object.keys(reviewed?.properties ?? {}),
      additionalProperties: open,
      required: [...fields].filter(([, p]) => p.required).map(([k]) => k),
    });
  }
  const document = blocked ? null : compact(doc);
  if (document) validateDocument(document);
  return { document, diagnostics, evidence, exact };
}
module.exports = { discoverDynamic, sources };

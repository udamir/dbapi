// Rebuild the portable structural layer. Cross-object checks live in lib/validate.cjs.
const str = { type: "string", minLength: 1 },
  bool = { type: "boolean" };
const ref = (name) => ({ $ref: "#/$defs/" + name });
const map = (name) => ({ type: "object", propertyNames: str, additionalProperties: ref(name) });
const object = (properties, required = []) => ({ type: "object", properties, required });
const list = {
  type: "array",
  items: { type: "string", pattern: "^[^#\\s]*#/" },
  uniqueItems: true,
};
const common = {
  name: str,
  id: str,
  namespace: str,
  dependsOn: list,
  extension: ref("expression"),
};
const members = {
  properties: map("property"),
  propertyOrder: list,
  constraints: map("constraint"),
  indexes: map("index"),
};
const groups =
  "namespaces tablespaces tables collections keyPatterns foreignTables views materializedViews sequences enums domains types collations functions procedures aggregates roles grants defaultPrivileges servers mappings streams topics queues graphs nodeTypes edgeTypes modules jobs publications subscriptions operations".split(
    " ",
  );
const schema = {
  $schema: "https://json-schema.org/draft/2020-12/schema",
  title: "DBAPI 0.1.0 composed document",
  ...object(
    {
      dbapi: { const: "0.1.0" },
      info: object({ title: str, version: str, description: { type: "string" } }, [
        "title",
        "version",
      ]),
      database: object({ ...common, type: str, version: str, defaultNamespace: str }, ["type"]),
      components: object({ schemas: { type: "object", propertyNames: str } }),
      extensions: { type: "object", propertyNames: str, additionalProperties: map("vendor") },
      ...Object.fromEntries(groups.map((k) => [k, map("entity")])),
    },
    ["dbapi", "database"],
  ),
  additionalProperties: false,
  $defs: {
    expression: {
      ...object({ language: str, value: {} }, ["language", "value"]),
      additionalProperties: false,
    },
    vendor: object({ language: str, value: {}, target: str, dependsOn: list }, [
      "language",
      "value",
    ]),
    entity: object({
      ...common,
      ...members,
      foreignKey: false,
      foreignKeys: false,
      shape: { enum: ["closed", "open"] },
      defaultPartition: bool,
      withData: bool,
    }),
    property: object({
      ...common, ...members, type: str, required: bool, nullable: bool,
      foreignKey: false,
      foreignKeys: { type: "array", minItems: 1, items: ref("foreignKey") },
    }),
    foreignKey: {
      ...object({
        name: str, group: str, id: str, comment: str, description: str,
        references: { type: "string", pattern: "^[^#\\s]*#/(tables|foreignTables|collections|nodeTypes|edgeTypes)/[^/#\\s]+/properties/[^/#\\s]+$" },
        fieldOrder: { ...list, minItems: 2 },
        deleteFields: { ...list, minItems: 1 },
        match: { enum: ["simple", "full", "partial"] },
        onDelete: ref("action"), onUpdate: ref("action"),
        deferrable: bool, initially: { enum: ["deferred", "immediate"] },
        validation: { type: "object" }, extension: ref("expression"), dependsOn: list,
      }, ["references"]),
      additionalProperties: false,
    },
    action: { enum: ["CASCADE", "RESTRICT", "NO ACTION", "SET NULL", "SET DEFAULT"] },
    constraint: object(
      { ...common, kind: { ...str, not: { const: "foreignKey" } }, fields: { ...list, minItems: 1 }, deferrable: bool },
      ["kind"],
    ),
    index: object({ ...common, unique: bool }),
  },
};
require("node:fs").writeFileSync(
  require("node:path").join(__dirname, "../dbapi.schema.json"),
  JSON.stringify(schema, null, 2) + "\n",
);

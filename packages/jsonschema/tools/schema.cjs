// Produce a self-contained, editor-friendly Draft 2020-12 schema. Semantic
// checks that require a composed revision stay in the tools validator.
const fs = require("node:fs"),
  path = require("node:path");
const { ref, str, ptr, common, object, array, map, doc } = require("./schema/common.cjs");
const other = require("./schema/other.cjs"),
  records = require("./schema/records.cjs");
const choice = (...oneOf) => ({ oneOf });
const dialect = doc(
  str,
  "Database provider identifier. Preserve the adapter identifier, including provider-specific profiles.",
  "postgresql",
  "clickhouse",
  "mongodb",
);
const language = doc(
  { ...str, pattern: "\\S" },
  "Language understood by the provider for this position. An explicit override applies only to its own payload.",
  "sql",
  "plpgsql",
  "json",
);
const include = doc(
  object(
    {
      include: doc(
        { ...str, pattern: "^[^#]+$" },
        "File to substitute at this position, relative to the containing file. Includes cannot have siblings or form cycles.",
        "./operations/find.yaml",
      ),
    },
    ["include"],
  ),
  "An include replaces the entire declaration before expansion and reference resolution.",
  { include: "./orders.yaml" },
);
const fileReference = doc(
  object(
    {
      $ref: doc(
        {
          ...str,
          pattern: "^[^#]+(?:#(?:/(?:[^#~%\\s]|~[01]|%[0-9A-Fa-f]{2})*)*)?$",
        },
        "JSON or YAML file relative to the containing file, with an optional JSON Pointer fragment. A file part is required. A $ref directive cannot have siblings or form cycles.",
        "./tables/orders.json",
        "./catalog.json#/tables/customers",
      ),
    },
    ["$ref"],
  ),
  "A JSON Reference replaces the entire declaration with the referenced file or the value at its fragment before expansion and reference resolution.",
  { $ref: "./tables/orders.json" },
  { $ref: "./catalog.json#/tables/customers" },
);
const localKey = doc(
  { ...str, pattern: "^(?![^#\\s]*#/)" },
  "Exact local declaration key. Do not URI-encode, split at dots or use a pointer for an owned property.",
  "customer_id",
  "postal.code",
);
const pointer = doc(
  { ...str, pattern: "^[^#\\s]*#/(?:[^#~%\\s]|~[01]|%[0-9A-Fa-f]{2})+$" },
  "Global URI JSON Pointer into the expanded entry document or an external file. Escape ~ as ~0 and / as ~1 in tokens, then URI-encode. A reference never starts at a local owner.",
  "#/tables/orders",
  "./types.yaml#/enums/order_state",
  "#/tables/a~1b/properties/id",
);
const principal = doc(
  choice(
    ptr,
    object(
      {
        principal: doc(str, "Exact external principal name. No role declaration is required.", "PUBLIC"),
      },
      ["principal"],
    ),
  ),
  "A declared role or a named external principal.",
  "#/roles/reader",
  { principal: "PUBLIC" },
);
const interval = doc(
  object(
    {
      value: doc(
        { type: "number" },
        "Magnitude in the declared unit. Check precision and allowed ranges with the provider.",
        30,
      ),
      unit: doc(
        str,
        "Preserve calendar and time units. Do not silently convert a month to seconds.",
        "days",
      ),
    },
    ["value", "unit"],
  ),
  "Fixed interval with its original unit.",
  { value: 30, unit: "days" },
);
const wrapper = (payload) => object({ language, expression: payload }, ["language", "expression"]);
function override(payload, sql) {
  return {
    ...wrapper(payload),
    allOf: [
      {
        if: {
          type: "object",
          properties: { language: { enum: ["sql", "postgresql", "clickhouse", "plpgsql"] } },
        },
        then: { type: "object", properties: { expression: sql } },
      },
      {
        if: { type: "object", properties: { language: { type: "string", pattern: "\\+base64$" } } },
        then: {
          type: "object",
          properties: {
            expression: {
              type: "string",
              pattern: "^(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$",
            },
          },
        },
      },
    ],
  };
}
const payload = doc(
  {},
  "Opaque provider payload decoded once. Native identifiers, operators, embedded objects and arrays retain their own syntax. Document languages may use false, null or empty text.",
  "CURRENT_TIMESTAMP",
  { active: true },
  false,
  null,
  "",
);
const expression = doc(
  choice(
    {
      allOf: [
        ref("payload"),
        { not: object({ language: {}, expression: {} }, ["language", "expression"]) },
      ],
      description: "Short form. Inherit the document language or the unambiguous provider default.",
      examples: ["now()", { active: true }],
    },
    doc(
      override(ref("payload"), str),
      "Expanded form. Exactly these two members select an explicit language. Wrap a literal two-member payload of this shape once more.",
      { language: "sql", expression: "now()" },
    ),
  ),
  "A provider expression in the language selected at this position. Never evaluate an expression as part of structural validation.",
  "CURRENT_TIMESTAMP",
  { language: "sql", expression: "lower(email)" },
  { active: true },
);
const termList = doc(
  array({
    anyOf: [str, { type: "object" }, { type: "array" }, { type: "number" }, { type: "boolean" }],
  }),
  "Ordered, nonempty list of complete terms. Use physical identifiers and preserve modifiers. The provider checks each term.",
  ["customer_id", "lower(email)"],
  [{ "$**": 1 }],
);
const termsExpression = doc(
  choice(termList, override(termList, array(str))),
  "Native ordered terms. Wrap the complete array to override its language. Do not split at commas or mix with the structured alternative.",
  ["payload jsonb_path_ops"],
  { language: "sql", expression: ["lower(email)", "id DESC"] },
);
const vendorProps = {
  ...common,
  target: doc(
    ptr,
    "Required owner for an attached vendor resource. Omit for an independent resource. Resolve before generation.",
    "#/tables/orders",
  ),
  $definition: doc(
    ref("expression"),
    "Complete native definition of exactly one independently addressable resource in this group.",
    "CREATE EXTENSION postgis",
  ),
};
delete vendorProps.$ext;
const vendor = doc(
  object(vendorProps, ["$definition"]),
  "A resource identified by its plural group and physical key. Metadata cannot override identifiers in the native definition.",
  { $definition: "CREATE EXTENSION postgis" },
  {
    target: "#/tables/orders",
    $definition: {
      language: "sql",
      expression: "CREATE RULE guard AS ON DELETE TO orders DO INSTEAD NOTHING",
    },
  },
);
const entry = (key) => choice(ref(key), ref("include"), ref("fileReference"));
const group = { ...map(entry("vendor")), minProperties: 1 };
const attached = {
  ...map(
    choice(
      { ...ref("vendor"), type: "object", properties: { target: ptr }, required: ["target"] },
      ref("include"),
      ref("fileReference"),
    ),
  ),
  minProperties: 1,
};
const extensions = doc(
  {
    ...map(group),
    minProperties: 1,
    properties: Object.fromEntries(
      ["rules", "projections", "roleSettings", "securityLabels"].map((k) => [
        k,
        doc(
          attached,
          "Named " + k + " resources with an owning target. Preserve the complete provider definition.",
          k === "rules" ? { guard: vendor.examples[1] } : { example: { include: "./" + k + ".yaml" } },
        ),
      ]),
    ),
  },
  "Independent vendor resources grouped by plural kind, then declaration key. Inline clauses use $ext on their owner.",
  { installedModules: { postgis: vendor.examples[0] } },
  { rules: { guard: vendor.examples[1] } },
);
const info = doc(
  object(
    {
      title: doc(str, "Human-readable API name.", "Sales"),
      version: doc(str, "API revision independent of the DBAPI format and server version.", "2.1.0"),
      description: common.description,
    },
    ["title", "version"],
  ),
  "Optional release identification. Omit the block if SQL supplies no release metadata.",
  { title: "Sales", version: "2.1.0" },
);
const database = doc(
  choice(
    dialect,
    object(
      {
        type: dialect,
        language,
        version: doc(str, "Known server version. Omit when unavailable.", "17"),
        name: doc(str, "Physical database name if known.", "trading"),
        defaultNamespace: doc(
          str,
          "Default namespace for declarations without an explicit override.",
          "sales",
        ),
        catalog: common.catalog,
        encoding: doc(str, "Character encoding of the database.", "UTF8"),
        collation: ref("propertyCollation"),
        owner: common.owner,
        comment: common.comment,
        dependsOn: common.dependsOn,
        $ext: common.$ext,
      },
      ["type"],
    ),
  ),
  "Database binding. The short form names only the dialect. Supply physical metadata and language when known.",
  "postgresql",
  { type: "postgresql", version: "17", defaultNamespace: "sales", language: "sql" },
);
const defs = {
  info,
  database,
  include,
  fileReference,
  pointer,
  localKey,
  principal,
  interval,
  payload,
  expression,
  termsExpression,
  vendor,
  extensions,
  ...require("./schema/constraints.cjs"),
  ...records,
  ...other,
  ...require("./schema/operations.cjs"),
};
const roots = [
  "tables",
  "collections",
  "keyPatterns",
  "foreignTables",
  "views",
  "materializedViews",
  ...Object.keys(other),
  "operations",
];
const properties = {
  dbapi: doc(
    { const: "0.1.0" },
    "Required DBAPI format version. This identifier is independent of the API and server release.",
    "0.1.0",
  ),
  info: ref("info"),
  database: ref("database"),
};
for (const k of roots) {
  const v = defs[k];
  properties[k] = doc(
    map(entry(k)),
    "Declarations keyed by " +
      (k === "operations" ? "application identifier. " : "physical name by default. ") +
      v.description,
    ...(v.examples || [])
      .slice(0, 2)
      .map((example) => ({ [k === "operations" ? "findOrder" : "example"]: example })),
  );
}
properties.extensions = ref("extensions");
properties.components = ref("components");
const schema = {
  $schema: "https://json-schema.org/draft/2020-12/schema",
  $id: "https://udamir.github.io/dbapi/0.1.0/dbapi.schema.json",
  title: "DBAPI 0.1.0",
  description:
    "Database API declarations for one provider and revision. Accepts compact and expanded declarations. Compose include and $ref directives, expand compact fields and resolve pointers for semantic validation. Provider grammars and runtime privileges require separate checks.",
  ...object(properties, ["dbapi", "database"]),
  examples: [
    {
      dbapi: "0.1.0",
      database: "postgresql",
      tables: {
        orders: {
          properties: { id: { type: "bigint", primaryKey: true }, email: "text" },
          propertyOrder: ["id", "email"],
          indexes: { by_email: ["email"] },
        },
      },
    },
    {
      dbapi: "0.1.0",
      database: { type: "postgresql", language: "sql", defaultNamespace: "sales" },
      enums: { order_state: ["new", "paid"] },
      tables: {
        orders: {
          properties: { id: "bigint", state: { type: "#/enums/order_state", default: "new" } },
          propertyOrder: ["id", "state"],
          constraints: { primaryKey: { orders_pk: ["id"] } },
        },
      },
    },
  ],
  $defs: defs,
};
module.exports = schema;
if (require.main === module)
  fs.writeFileSync(path.join(__dirname, "../dbapi.schema.json"), JSON.stringify(schema, null, 2) + "\n");

// Operation bindings are independent of routine arguments and stored fields.
// SQL slots are literal map keys. Only structured request destinations use
// runtime pointers. The selected driver verifies all destinations and types.
const { ref, str, bool, ptr, common, object, array, map, doc } = require("./common.cjs");
const one = (...oneOf) => ({ oneOf });
const present = (...keys) => ({
  type: "object",
  properties: Object.fromEntries(keys.map((k) => [k, {}])),
  required: keys,
});
const links = { ...array(ptr, 0), uniqueItems: true };
const sample = "#/components/schemas/OrderId";
const external = "./shared.yaml#/components/schemas/OrderId";
const argument = "#/runtime/operations/findOrder/parameters/order_id";
const select = {
  language: "sql",
  statement: "SELECT id FROM orders WHERE id = $1",
  parameters: { $1: "bigint" },
};
const lookup = {
  language: "mongo",
  parameters: { order_id: sample },
  command: { find: "orders", filter: { id: argument } },
};

const schemaLocation = doc(
  one(
    ptr,
    doc(
      { ...str, pattern: "^(?!/)[^#\\s]+$" },
      "A whole schema file, resolved relative to the entry file.",
      "./order-id.json",
    ),
  ),
  "A global pointer to a validation schema or the URI of a complete schema file.",
  sample,
  external,
  "./order-id.json",
);

const details = {
  ...object({
    type: doc(
      { ...str, pattern: "\\S" },
      "Complete native parameter type or a global pointer to a type declaration. An explicit type disambiguates a type pointer from a schema pointer.",
      "bigint",
      "numeric(12,2)",
      "#/enums/order_state",
    ),
    schema: doc(
      ref("schemaLocation"),
      "Validation schema for the supplied value. A default annotation in that schema does not bind a missing argument.",
      sample,
      external,
      "./order-id.json",
    ),
    nullable: doc(
      bool,
      "Allow explicit null if the schema and the provider also permit it. Null never triggers an omission or fallback.",
      true,
    ),
    optional: doc(
      bool,
      "Allow the provider to omit the destination when no argument or default is present. Fixed placeholders must always receive a value.",
      true,
    ),
    default: doc(
      {},
      "Literal value to bind on omission. Preserve false, zero, null and object values exactly. Null requires nullable.",
      0,
      false,
      null,
      { limit: 10 },
    ),
  }),
  oneOf: [present("type"), present("schema")],
  if: { ...present("default"), properties: { default: { type: "null" } } },
  then: { ...present("nullable"), properties: { nullable: { const: true } } },
};
const commandParameter = doc(
  one(
    doc(
      { ...str, pattern: "^(?!#|/|[^#]+#/)(?=.*\\S)" },
      "A complete native type. Use the object form for ambiguous strings.",
      "integer",
      "Decimal(12, 2)",
    ),
    doc(
      ptr,
      "A global schema pointer. Use the type member to point to a database type instead.",
      sample,
      external,
    ),
    doc(
      details,
      "Exactly one type or schema plus optional binding behavior.",
      { type: "integer", default: 100 },
      { schema: sample, nullable: true },
      { type: "int", optional: true },
    ),
  ),
  "One caller argument, addressed by the exact driver binding key. Without a default or optional flag the argument must be supplied.",
  "bigint",
  sample,
  { type: "integer", default: 100 },
);

const runtimeParameter = doc(
  {
    allOf: [ptr, { type: "string", pattern: "^#/runtime/operations/[^/]+/parameters/[^/]+$" }],
  },
  "Bound value of one parameter in the active operation. Encode a slash as ~1 and a tilde as ~0 in a pointer token.",
  argument,
);
const command = doc(
  {
    type: "object",
    properties: {
      language: doc(
        str,
        "Driver binding or command language. This choice is independent of database expression language.",
        "sql",
        "mongo",
        "resp",
        "http",
      ),
      parameters: doc(
        map(ref("commandParameter")),
        "Map driver identifiers to argument declarations. For anonymous placeholders use one-based decimal keys. Repeated named slots share a declaration.",
        { $1: "bigint" },
        { 1: sample },
        { order_id: sample, limit: { type: "int", optional: true } },
      ),
      statement: doc(
        str,
        "Statement sent to the driver. Bind arguments separately and preserve native placeholders.",
        select.statement,
        "SELECT id FROM orders WHERE id = ?",
      ),
      command: doc(
        {},
        "Native structured request. Bind argument values with global runtime pointers at the destination.",
        lookup.command,
      ),
      argv: doc(
        array({}),
        "Ordered protocol arguments, including command name, key templates, literal values and runtime argument pointers.",
        ["HGET", { key: "#/keyPatterns/orders", parameters: { order_id: argument } }, "total"],
      ),
      method: doc(str, "HTTP method used by the provider binding.", "GET", "PUT"),
      path: doc(str, "Provider route in the driver's own path syntax.", "/orders/_doc/{order_id}"),
      pathParameters: doc(
        map(ref("runtimeParameter")),
        "Map each route placeholder to its bound value in the active invocation.",
        { order_id: argument },
      ),
      body: doc(
        {},
        "Native request body with runtime references in value positions. Wrap a literal path when it could be interpreted as a binding.",
        { order_id: argument },
        { literal: "/orders/current" },
      ),
      action: doc(str, "Provider operation name for action-based protocols.", "GetItem"),
      measurement: doc(str, "Target measurement for a line protocol command.", "orders"),
    },
    required: ["language"],
    // Preserve other provider fields verbatim. Validate them in the adapter.
    additionalProperties: true,
    allOf: [
      {
        if: { ...present("language"), properties: { language: { const: "sql" } } },
        then: present("statement"),
      },
      {
        if: present("statement"),
        then: {
          type: "object",
          properties: {
            parameters: map({
              not: {
                ...present("optional"),
                properties: { optional: { const: true } },
                not: present("default"),
              },
            }),
          },
        },
      },
    ],
  },
  "The transport command and its binding contract. Resolve all arguments before dispatch. Provider-specific payload fields remain in their native syntax.",
  select,
  lookup,
);

const effect = doc(
  object(
    {
      mode: doc(
        str,
        "Declared mutation semantics of a successful invocation.",
        "insert",
        "update",
        "merge",
        "delete",
      ),
      completion: doc(
        str,
        "Provider acknowledgement or completion condition required for success.",
        "acknowledged",
      ),
    },
    ["mode", "completion"],
  ),
  "Outcome promised for a write. Discarding result data does not imply any write effect.",
  { mode: "insert", completion: "acknowledged" },
);

const result = doc(
  one(
    doc({ const: "none" }, "Require successful completion, then discard the output.", "none"),
    doc(
      object(
        {
          cardinality: doc(
            { type: "string", enum: ["none", "one", "zeroOrOne", "many"] },
            "Number of values after decoding. A zeroOrOne lookup rejects more than one result.",
            "zeroOrOne",
            "many",
          ),
          decode: doc(
            str,
            "Decoder or provider-specific response policy. Apply only after checking for execution failure.",
            "rows",
            "cursor.firstBatch",
            "discardAfterSuccess",
          ),
          schema: doc(
            ptr,
            "Global pointer to the expected decoded value schema.",
            "#/components/schemas/Order",
          ),
        },
        ["cardinality", "decode"],
      ),
      "Explicit output contract, including provider decoding or status handling.",
      { cardinality: "none", decode: "discardAfterSuccess" },
      { cardinality: "zeroOrOne", decode: "rows", schema: "#/components/schemas/Order" },
    ),
  ),
  "Response contract. The short form is equivalent to cardinality none with the discardAfterSuccess decoder.",
  "none",
  { cardinality: "many", decode: "rows" },
);

const operations = doc(
  object(
    {
      ...common,
      reads: doc(
        links,
        "Declarations read by the command. Use global references, including for individual properties.",
        ["#/tables/orders"],
      ),
      writes: doc(links, "Declarations the command may change. These references grant no privileges.", [
        "#/collections/orders",
      ]),
      command: ref("operationCommand"),
      effect: ref("operationEffect"),
      result: ref("operationResult"),
    },
    ["command"],
  ),
  "An explicitly callable command keyed by its application identifier. Its existence is independent of generated actions.",
  { reads: ["#/tables/orders"], command: select, result: { cardinality: "zeroOrOne", decode: "rows" } },
);

// JSON Schema is a separate dialect. Keep custom keywords and schema-local
// references opaque here. The validator checks the embedded dialect separately.
const embeddedSchema = doc(
  one(
    doc(
      { type: "boolean" },
      "Boolean JSON Schema accepting every value or rejecting every value.",
      true,
      false,
    ),
    doc(
      { type: "object", properties: { include: false } },
      "JSON Schema object. Its required list, defaults, references and additionalProperties follow its own dialect.",
      { type: "string", minLength: 1 },
      {
        type: "object",
        properties: { id: { type: "integer" } },
        required: ["id"],
        additionalProperties: false,
      },
    ),
    ref("include"),
  ),
  "Reusable validation schema. A file include replaces the entire entry before pointer resolution.",
  { type: "integer", minimum: 1 },
  { include: "./order.schema.json" },
);
const components = doc(
  object({
    schemas: doc(
      map(ref("embeddedSchema")),
      "Named JSON Schemas for validation, parameter binding and result decoding.",
      { OrderId: { type: "integer", minimum: 1 } },
    ),
  }),
  "Reusable validation components. The schema name is the final token of its global pointer.",
  { schemas: { OrderId: { type: "integer", minimum: 1 } } },
);

module.exports = {
  operations,
  components,
  operationCommand: command,
  operationEffect: effect,
  operationResult: result,
  commandParameter,
  runtimeParameter,
  schemaLocation,
  embeddedSchema,
};

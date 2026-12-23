// JSON Schema is a separate dialect. Keep custom keywords and schema-local
// references opaque here. The validator checks the embedded dialect separately.
const { ref, object, map, doc } = require("./common.cjs");
const one = (...oneOf) => ({ oneOf });
const embeddedSchema = doc(
  one(
    doc(
      { type: "boolean" },
      "Boolean JSON Schema accepting every value or rejecting every value.",
      true,
      false,
    ),
    doc(
      { type: "object" },
      "JSON Schema object. Its required list, defaults, references and additionalProperties follow its own dialect.",
      { type: "string", minLength: 1 },
      {
        type: "object",
        properties: { id: { type: "integer" } },
        required: ["id"],
        additionalProperties: false,
      },
    ),
  ),
  "Reusable validation schema. A $ref keeps its JSON Schema meaning, including a reference to an external schema file.",
  { type: "integer", minimum: 1 },
  { $ref: "./order.schema.json" },
);
const components = doc(
  object({
    schemas: doc(
      map(ref("embeddedSchema")),
      "Named JSON Schemas for document and message contracts.",
      { Payload: { type: "object", required: ["id"] } },
    ),
  }),
  "Reusable validation components. The schema name is the final token of its global pointer.",
  { schemas: { Payload: { type: "object", required: ["id"] } } },
);
module.exports = { components, embeddedSchema };

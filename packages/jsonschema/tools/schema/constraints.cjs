const { ref, str, bool, ptr, common, object, array, map, doc } = require("./common.cjs");
const { name, ...anonymous } = common;
const choice = (...anyOf) => ({ anyOf });
const req = (k) => ({ type: "object", properties: { [k]: {} }, required: [k] });
const local = ref("localKey");
const fields = (min = 1, distinct = false) =>
  doc(
    { ...array(local, min), ...(distinct ? { uniqueItems: true } : {}) },
    "Local property keys in declaration order. Preserve repeated occurrences only when permitted by the provider.",
    ["tenant", "id"],
  );
const named = (s) => ({ ...map(s), minProperties: 1 });
const timing = {
  deferrable: doc(bool, "Allow deferral only if the dialect supports it.", true),
  initially: doc(
    { enum: ["immediate", "deferred"] },
    "Initial enforcement timing. Requires deferrable to be true.",
    "deferred",
  ),
};
const timed = (props, required = []) => ({
  ...object({ ...props, ...timing }, required),
  dependentSchemas: {
    initially: { type: "object", properties: { deferrable: { const: true } }, required: ["deferrable"] },
  },
});
const options = {
  include: doc(
    fields(1, true),
    "Ordered non-key properties stored alongside the key. They do not participate in uniqueness.",
    ["total"],
  ),
  nullsNotDistinct: doc(
    bool,
    "Treat nulls as equivalent where the provider supports this uniqueness mode.",
    true,
  ),
  backingIndex: doc(
    ptr,
    "Global pointer to a separately declared supporting index. Omit automatically derived indexes.",
    "#/tables/orders/indexes/by_reference",
  ),
};
const single = doc(
  timed({ ...anonymous, ...options }),
  "Details for one unnamed key. The containing property supplies its field.",
  { deferrable: true, initially: "deferred" },
);
const key = (min, distinct) =>
  choice(
    fields(min, distinct),
    timed({ ...common, ...options, fields: fields(min, distinct) }, ["fields"]),
  );
const check = doc(
  timed(
    {
      ...common,
      fields: fields(1, true),
      $check: doc(
        ref("expression"),
        "Predicate evaluated by the database. Use an explicit language when overriding the inherited one.",
        "total >= 0",
      ),
    },
    ["$check"],
  ),
  "Named check details. Preserve the physical name in the constraints.checks map.",
  { $check: "total >= 0" },
  { $check: { language: "sql", expression: "total >= discount" }, fields: ["total", "discount"] },
);
const unnamed = { ...check, properties: { ...check.properties } };
delete unnamed.properties.name;
const action = doc(
  { enum: ["NO ACTION", "RESTRICT", "CASCADE", "SET NULL", "SET DEFAULT"] },
  "Referential action supported by the target dialect.",
  "CASCADE",
);
const target = doc(
  choice({ ...str, pattern: "^(?!/|#|[^#\\s]*#/)" }, ptr),
  "A local key for a self-reference or a global pointer for another owner. An entity pointer means its primary key.",
  "id",
  "#/tables/customers/properties/id",
);
const pairs = doc(
  array({ ...map(target), minProperties: 1, maxProperties: 1 }, 2),
  "Ordered single-entry maps, one per source occurrence. The first source must be the owning property. Resolve all targets on the same entity.",
  [
    { tenant: "#/tables/customers/properties/tenant" },
    { customer_id: "#/tables/customers/properties/id" },
  ],
);
const fk = timed(
  {
    ...common,
    references: doc(
      choice(target, pairs),
      "Explicit property target, implicit primary key target or ordered source to target pairs.",
      "#/tables/customers/properties/id",
      pairs.examples[0],
    ),
    fields: doc(
      fields(2),
      "Use only for a composite reference to an implicit primary key. Start with the containing property.",
      ["tenant", "customer_id"],
    ),
    match: doc(
      { enum: ["simple", "full", "partial"] },
      "Dialect-specific handling of partially null foreign keys.",
      "full",
    ),
    onDelete: doc(action, "Action on deletion of the referenced row.", "SET NULL"),
    onUpdate: doc(action, "Action on update of the referenced key.", "CASCADE"),
    deleteFields: doc(
      fields(1, true),
      "Participating local fields to clear or reset for SET NULL or SET DEFAULT on delete.",
      ["customer_id"],
    ),
  },
  ["references"],
);
Object.assign(fk.dependentSchemas, {
  fields: {
    type: "object",
    properties: {
      references: {
        ...str,
        pattern: "^[^#\\s]*#/(tables|foreignTables|collections|nodeTypes|edgeTypes)/[^/\\s#]+$",
      },
    },
  },
  deleteFields: {
    type: "object",
    properties: { onDelete: { enum: ["SET NULL", "SET DEFAULT"] } },
    required: ["onDelete"],
  },
});
const defaults = {
  default: doc({}, "Literal JSON value, including explicit null. Do not evaluate it as SQL.", 0, null),
  $default: doc(ref("expression"), "Expression for the column default.", "CURRENT_TIMESTAMP"),
  defaultSequence: doc(
    ptr,
    "Global pointer to a sequence used for the default.",
    "#/sequences/order_id_seq",
  ),
};
const term = doc(
  object(
    {
      field: doc(local, "Property participating in the exclusion rule.", "period"),
      operator: doc(str, "Exclusion operator applied to the property.", "&&"),
    },
    ["field", "operator"],
  ),
  "One structured exclusion term.",
  { field: "period", operator: "&&" },
);
const other = doc(
  {
    oneOf: [
      {
        ...object(
          {
            ...common,
            kind: doc({ const: "default" }, "Select the default constraint form.", "default"),
            field: local,
            ...defaults,
          },
          ["kind", "field"],
        ),
        oneOf: Object.keys(defaults).map(req),
      },
      object(
        {
          ...common,
          kind: doc({ const: "notNull" }, "Select the notNull constraint form.", "notNull"),
          field: local,
        },
        ["kind", "field"],
      ),
      {
        ...timed(
          {
            ...common,
            kind: doc({ const: "exclusion" }, "Select the exclusion constraint form.", "exclusion"),
            method: doc(str, "Index access method for the exclusion constraint.", "gist"),
            $where: ref("expression"),
            terms: doc(
              array(term),
              "Ordered structured field and operator pairs. Use $terms for provider expressions.",
              [term.examples[0]],
            ),
            $terms: ref("termsExpression"),
          },
          ["kind", "method"],
        ),
        oneOf: [req("terms"), req("$terms")],
      },
      object(
        {
          ...common,
          kind: doc({ const: "native" }, "Select the native constraint form.", "native"),
          fields: fields(),
        },
        ["kind", "$ext"],
      ),
    ],
  },
  "Other named constraint. A default chooses one source. An exclusion chooses one ordered term list.",
  { kind: "default", field: "status", default: "new" },
  { kind: "notNull", field: "id" },
  { kind: "exclusion", method: "gist", terms: [term.examples[0]] },
  { kind: "exclusion", method: "gist", $terms: ["period WITH &&"] },
  { kind: "native", $ext: "CHECK (amount >= 0)" },
);
module.exports = {
  primaryKeyFlag: doc(
    choice(bool, single),
    "Unnamed single-property primary key. Omit false. Named keys belong in constraints.",
    true,
    { deferrable: true },
  ),
  uniqueFlag: doc(
    choice(bool, single, array(choice({ const: true }, single), 2)),
    "One unnamed unique key, or several independent occurrences in source order. Never collapse duplicates.",
    true,
    { deferrable: true },
    [true, { deferrable: true }],
  ),
  check,
  unnamedCheck: doc(
    choice(str, {
      ...unnamed,
      description: "Unnamed predicate with optional dependencies and metadata.",
    }),
    "An unnamed check uses a predicate string or details object.",
    "total >= 0",
    { $check: "total >= 0" },
  ),
  foreignKey: doc(
    choice(target, fk),
    "A foreign key belongs to the first source property. Its key is the physical name or the derived target key.",
    "#/tables/customers/properties/id",
    { references: "#/tables/customers/properties/id", onDelete: "CASCADE" },
    { references: pairs.examples[0] },
    { fields: ["tenant", "customer_id"], references: "#/tables/customers" },
  ),
  constraints: doc(
    {
      type: "object",
      minProperties: 1,
      propertyNames: str,
      properties: {
        primaryKey: doc(
          choice(
            fields(2, true),
            timed({ ...anonymous, ...options, fields: fields(2, true) }, ["fields"]),
            {
              ...named(key(1, true)),
              maxProperties: 1,
              properties: {
                fields: doc(
                  timed({ ...common, ...options, fields: fields(1, true) }, ["fields"]),
                  "Details of a primary key whose physical name is fields.",
                  { fields: ["id"] },
                ),
              },
            },
          ),
          "One physical name maps to a field list or details object. For an unnamed composite, use the list or details directly. A constraint named fields requires a nested details object.",
          { fields: { fields: ["id"] } },
          { orders_pk: ["id"] },
          ["tenant", "id"],
          { fields: ["tenant", "id"], deferrable: true },
        ),
        unique: doc(
          named(key(1, false)),
          "Named or composite unique rules. Derive a key only for unnamed composites. Preserve an explicit name matching a derived key in details.",
          { tenant_email: ["tenant", "email"] },
          { customer_code: { name: "customer_code", fields: ["customer", "code"] } },
        ),
        checks: doc(named(ref("check")), "Named check constraints keyed by physical name.", {
          positive: { $check: "amount > 0" },
        }),
      },
      additionalProperties: ref("otherConstraint"),
    },
    "Named constraints and composite rules owned by the entity. Foreign keys live on the first participating property.",
    { primaryKey: { orders_pk: ["id"] }, unique: { customer_email: ["customer_id", "email"] } },
  ),
  otherConstraint: other,
};

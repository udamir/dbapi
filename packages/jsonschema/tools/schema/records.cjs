// The same reusable descriptors apply to standalone schemas and composed revisions.
// Local key resolution, provider defaults and dependency cycles belong to validation.
const { ref, str, bool, ptr, common, object, array, map, doc } = require("./common.cjs");
const choice = (...schemas) => ({ anyOf: schemas });
const enumOf = (...values) => ({ type: "string", enum: values });
const distinct = (items) => ({ ...array(items), uniqueItems: true });
const has = (...fields) => ({
  type: "object",
  properties: Object.fromEntries(fields.map((k) => [k, {}])),
  required: fields,
});
const exactly = (...fields) => ({ oneOf: fields.map((k) => has(k)) });
const exclude = (...fields) => ({
  not: { anyOf: fields.flatMap((k, i) => fields.slice(i + 1).map((next) => has(k, next))) },
});
const expr = ref("expression");
const list = ref("termsExpression");
const ext = { $ext: common.$ext };
const key = doc(
  ref("localKey"),
  "Exact property key on this owner, including case and punctuation.",
  "customer_id",
);
const type = doc(
  str,
  "Exact native type with modifiers or global reference to an enum, domain or type.",
  "numeric(12,2)",
  "#/enums/order_state",
);
const checks = doc(
  array(ref("unnamedCheck")),
  "Unnamed predicates. Supply a string or a check declaration with $check.",
  ["amount >= 0", { $check: "discount <= amount" }],
);
const properties = doc(map(ref("property")), "Directly declared members keyed by local name.", {
  id: "bigint",
  note: { type: "text", nullable: true },
});
const order = doc(
  distinct(key),
  "List every directly declared property key exactly once in physical order.",
  ["id", "note"],
);
const open = doc(bool, "Allow additional properties at this record level. The default is closed.", true);
const systemFields = doc(
  map(ref("property")),
  "Provider-managed fields kept separate from user properties.",
  { _id: "ObjectId", _version: {} },
);
const records = {
  properties,
  propertyOrder: order,
  additionalProperties: open,
  systemFields: ref("systemFields"),
};
const propertyCollation = doc(
  choice(ptr, object({ name: common.name }, ["name"])),
  "Reference a declared collation or preserve the native collation name.",
  "#/collations/english",
  { name: "C" },
);
const serialization = doc(
  object({
    encoding: doc(str, "Character or byte encoding of the stored value.", "utf8"),
    format: doc(
      str,
      "Representation of the stored value, such as integer-string.",
      "integer-string",
    ),
    precision: doc(
      choice(str, { type: "integer", minimum: 0 }),
      "Declared precision policy for the stored value.",
      "exact",
    ),
    ...ext,
  }),
  "Encoding of a value stored in an opaque or byte type. Declare it only when the database type does not determine the stored representation.",
  { encoding: "utf8", format: "decimal-string" },
);
const documentValidation = doc(
  {
    ...object(
      {
        mode: doc(
          enumOf("native", "external", "informational", "none"),
          "Where the document contract is checked.",
          "native",
        ),
        scope: doc(
          enumOf("application", "database"),
          "Application covers the application's own writers. Database covers all writes, including direct writes.",
          "application",
        ),
        via: doc(
          distinct(ptr),
          "Distinct global references to supporting constraints or validator definitions.",
          ["#/extensions/validators/total"],
        ),
        enforcement: doc(
          { const: "enabled" },
          "Explicit active enforcement for an external validator.",
          "enabled",
        ),
      },
      ["mode"],
    ),
    allOf: [
      {
        if: { type: "object", properties: { mode: { const: "external" } } },
        then: {
          ...has("via"),
          properties: {
            via: distinct({ type: "string", pattern: "^[^#]*#/extensions/validators/[^/]+$" }),
          },
        },
        else: { not: has("enforcement") },
      },
      {
        if: { ...has("scope"), properties: { scope: { const: "database" } } },
        then: { type: "object", properties: { mode: enumOf("native", "external") } },
      },
    ],
  },
  "Document validation evidence and required enforcement scope.",
  { mode: "external", scope: "application", via: ["#/extensions/validators/total"] },
);
const document = doc(
  choice(ptr, {
    ...object({
      schema: doc(
        ptr,
        "Global pointer to the JSON Schema of the decoded document.",
        "#/components/schemas/Payload",
      ),
      validation: ref("documentValidation"),
      ...ext,
    }),
    minProperties: 1,
  }),
  "Use a schema pointer alone or an expanded contract with independent validation evidence.",
  "#/components/schemas/Payload",
  { schema: "#/components/schemas/Payload", validation: { mode: "informational" } },
);
const integer = choice({ type: "integer" }, { type: "string", pattern: "^-?[0-9]+$" });
const bound = choice(integer, { const: "unbounded" });
const generation = doc(
  choice(
    object(
      {
        kind: doc({ const: "identity" }, "Generate values with an owned sequence.", "identity"),
        mode: doc(
          enumOf("always", "byDefault"),
          "Choose whether an explicit value may replace automatic generation.",
          "always",
        ),
        name: doc(str, "Physical name of the owned sequence.", "orders_id_seq"),
        type,
        start: doc(integer, "Declared starting value, independent of the live counter.", 1000),
        increment: doc(
          { ...integer, not: choice({ const: 0 }, { type: "string", pattern: "^-?0+$" }) },
          "Nonzero step, including negative steps.",
          -1,
        ),
        min: doc(bound, "Lower limit or an unbounded native limit.", 1),
        max: doc(bound, "Upper limit or an unbounded native limit.", "9223372036854775807"),
        cycle: doc(bool, "Restart at the opposite bound on exhaustion.", true),
        cache: doc(integer, "Number of values reserved by each sequence cache.", 50),
        ...ext,
      },
      ["kind", "mode"],
    ),
    object(
      {
        kind: doc({ const: "computed" }, "Derive the value from a formula.", "computed"),
        mode: doc(enumOf("stored", "virtual"), "Persist the value or compute it on read.", "stored"),
        $compute: doc(expr, "Formula that supplies this property.", "total * 0.20"),
        ...ext,
      },
      ["kind", "mode", "$compute"],
    ),
  ),
  "An owned identity sequence or a computed value. Each excludes a separate default.",
  { kind: "identity", mode: "byDefault", start: 1 },
  { kind: "computed", mode: "stored", $compute: "total * 0.20" },
);
const storageFields = {
  tablespace: doc(ptr, "Global reference to a declared tablespace.", "#/tablespaces/archive"),
  persistence: doc(
    enumOf("permanent", "unlogged", "temporary"),
    "Lifetime and logging category.",
    "permanent",
  ),
  compression: doc(str, "Persisted compression method.", "lz4"),
  format: doc(str, "Physical storage format.", "Parquet"),
  ...ext,
};
const storage = doc(
  object(storageFields),
  "Storage settings including an inline vendor engine clause.",
  { $ext: "ENGINE = MergeTree" },
);
const life = {
  lifecycle: doc(map(ref("lifecycle")), "Lifecycle rules keyed by local rule name.", {
    expiry: { action: "expire", duration: { value: 30, unit: "days" } },
  }),
  lifecycleOrder: doc(distinct(key), "Local rule keys in evaluation order.", ["archive", "expiry"]),
};
const lifecycle = doc(
  {
    ...object(
      {
        ...common,
        action: doc(
          enumOf("delete", "move", "recompress", "aggregate", "expire"),
          "Action performed when the rule is due.",
          "move",
        ),
        duration: doc(ref("interval"), "Fixed interval in the declared calendar or clock unit.", {
          value: 30,
          unit: "days",
        }),
        $duration: doc(expr, "Native interval expression.", "INTERVAL 30 DAY"),
        $at: doc(expr, "Native deadline expression.", "created + INTERVAL 30 DAY"),
        $where: doc(expr, "Predicate restricting the affected records.", "status = 'paid'"),
        destination: doc(
          object(
            {
              kind: doc(str, "Destination class.", "volume"),
              name: doc(str, "Destination identifier.", "cold"),
              ...ext,
            },
            ["kind", "name"],
          ),
          "Target location of a move.",
          { kind: "volume", name: "cold" },
        ),
        groupBy: doc(array(key), "Local grouping keys for aggregation.", ["customer_id"]),
        $groupBy: doc(list, "Ordered native grouping terms.", ["toDate(created)"]),
        assignments: doc(map({}), "Local aggregate targets mapped to literal values.", {
          state: "archived",
        }),
        $assignments: doc(list, "Native assignment terms including each target and its formula.", [
          "total = sum(total)",
        ]),
      },
      ["action"],
    ),
    ...exactly("duration", "$duration", "$at"),
    allOf: [exclude("groupBy", "$groupBy"), exclude("assignments", "$assignments")],
  },
  "A single lifecycle action with exactly one timing source.",
  { action: "delete", $at: "created + INTERVAL 365 DAY" },
);
const property = doc(
  choice(type, {
    ...object({
      ...common,
      type,
      charset: doc(str, "Character set declared separately from the native type.", "utf8mb4"),
      collation: ref("propertyCollation"),
      nullable: doc(
        bool,
        "Allow explicit null, independently of whether a member must be present.",
        true,
      ),
      required: doc(bool, "Require the member to be present in its enclosing record.", true),
      default: doc(
        {},
        "Literal default, including false, zero, null, arrays and objects.",
        false,
        0,
        null,
        { channel: "web" },
      ),
      $default: doc(expr, "Expression supplying a default value.", "CURRENT_TIMESTAMP"),
      defaultSequence: doc(
        ptr,
        "Reference to an independently declared sequence.",
        "#/sequences/order_ids",
      ),
      generation: ref("generation"),
      primaryKey: doc(ref("primaryKeyFlag"), "Unnamed single-property primary key.", true),
      unique: doc(ref("uniqueFlag"), "One or more unnamed unique constraints on this property.", true),
      checks: { ...checks, items: { allOf: [ref("unnamedCheck"), { not: has("fields") }] } },
      foreignKeys: doc(
        { ...map(ref("foreignKey")), minProperties: 1 },
        "Declare each foreign key once on its first source property.",
        { customers: "#/tables/customers/properties/id" },
      ),
      $onUpdate: doc(
        expr,
        "Automatic value expression on update, independent of referential actions.",
        "CURRENT_TIMESTAMP",
      ),
      items: doc(ref("property"), "Descriptor for a member of an array.", "text"),
      ...records,
      document: ref("document"),
      serialization: ref("serialization"),
      storage: ref("storage"),
      ...life,
    }),
    ...exclude("default", "$default", "defaultSequence", "generation"),
  }),
  "A native type string, a global type pointer or an expanded descriptor. The type may be absent on a schemaless member.",
  "bigint",
  { type: "jsonb", default: {}, document: "#/components/schemas/Payload" },
);
const direction = doc(enumOf("asc", "desc"), "Sort direction for this term.", "desc");
const termOptions = {
  direction,
  nulls: doc(enumOf("first", "last"), "Position of nulls in the ordering.", "last"),
  collation: ref("propertyCollation"),
};
const path = doc(
  object(
    {
      field: key,
      segments: doc(
        array(choice(str, { type: "integer", minimum: 0 })),
        "Ordered nested member names or array positions.",
        ["buyer", "id"],
      ),
      result: doc(str, "Native type of the extracted value.", "text"),
    },
    ["field", "segments"],
  ),
  "Structured nested path starting at a local property.",
  { field: "payload", segments: ["buyer", "id"], result: "text" },
);
const indexTerm = doc(
  choice(
    key,
    { ...object({ field: key, ...termOptions }, ["field"]), minProperties: 2 },
    object({ path, ...termOptions }, ["path"]),
  ),
  "Use a direct key, a field with options or a nested path. Native modifiers belong in the complete $keys list.",
  "customer_id",
  { field: "created_at", direction: "desc" },
  { path: { field: "payload", segments: ["buyer", "id"] } },
);
const index = doc(
  choice(array(key), {
    ...object({
      ...common,
      keys: doc(array(ref("indexTerm")), "Ordered structured terms.", [
        "customer_id",
        { field: "created_at", direction: "desc" },
      ]),
      $keys: doc(list, "Entire ordered list of native terms, including any expression and modifiers.", [
        "customer_id",
        "lower(email) text_ops",
      ]),
      method: doc(str, "Provider access method, including methods with implicit scope.", "btree"),
      purpose: doc(str, "Role of this physical index.", "skipping"),
      unique: doc(bool, "Require distinct index values.", true),
      nullsNotDistinct: doc(bool, "Treat nulls as equal in a unique index.", true),
      include: doc(array(key), "Local properties carried as non-key columns.", ["total"]),
      $where: doc(expr, "Filter determining membership in a partial index.", "status = 'paid'"),
      state: doc(str, "Persisted provider state for the index.", "valid"),
      storage: ref("storage"),
    }),
    allOf: [
      exclude("keys", "$keys"),
      { anyOf: [has("keys"), has("$keys"), has("method")] },
      {
        if: { ...has("nullsNotDistinct"), properties: { nullsNotDistinct: { const: true } } },
        then: { ...has("unique"), properties: { unique: { const: true } } },
      },
    ],
  }),
  "Ordered local keys or a full index. Omit keys only for a provider method with implicit coverage.",
  ["customer_id", "created_at"],
  { method: "gin", $keys: ["payload jsonb_path_ops"] },
);
const indexes = doc(map(ref("index")), "Owned indexes keyed by physical name.", {
  by_customer: ["customer_id"],
});
const layoutTerm = doc(
  choice(key, object({ field: key, ...termOptions }, ["field"])),
  "Reference a local field directly or with ordering options.",
  "customer_id",
  { field: "created_at", direction: "desc" },
);
const layoutSettings = {};
for (const [field, label] of Object.entries({
  orderBy: "physical sorting",
  primaryKey: "sparse primary index",
  clusterBy: "clustering",
  shardBy: "sharding",
})) {
  layoutSettings[field] = doc(array(ref("layoutTerm")), "Ordered local keys for " + label + ".", [
    "customer_id",
  ]);
  layoutSettings["$" + field] = doc(list, "Ordered native terms for " + label + ".", [
    "toDate(created)",
    "customer_id",
  ]);
}
const layout = doc(
  {
    ...object({
      ...layoutSettings,
      distribution: doc(
        choice(str, { type: "object" }),
        "Distribution strategy across physical partitions.",
        "hash",
      ),
      replicas: doc(
        choice({ type: "integer", minimum: 1 }, { type: "object" }),
        "Persistent replica configuration.",
        3,
      ),
      ...ext,
    }),
    allOf: ["orderBy", "primaryKey", "clusterBy", "shardBy"].map((k) => exclude(k, "$" + k)),
  },
  "Physical layout. A sparse primary key does not establish uniqueness.",
  { orderBy: ["customer_id", "created"], primaryKey: ["customer_id"] },
);
const partitioning = doc(
  {
    ...object(
      {
        method: doc(str, "Partitioning strategy.", "range"),
        terms: doc(array(ref("layoutTerm")), "Structured partition terms in evaluation order.", [
          "created",
        ]),
        $terms: doc(list, "Complete ordered list of native partition terms.", ["toYYYYMM(created)"]),
        ...ext,
      },
      ["method"],
    ),
    ...exactly("terms", "$terms"),
  },
  "Choose either local terms or an entire native term list.",
  { method: "expression", $terms: ["toYYYYMM(created)"] },
);
const partitionBounds = doc(
  choice(
    object(
      {
        from: doc(array({}), "Inclusive lower bound values.", [1]),
        to: doc(array({}), "Exclusive upper bound values.", [100]),
      },
      ["from", "to"],
    ),
    object({ values: doc(array({}), "Allowed values for this partition.", ["new", "paid"]) }, [
      "values",
    ]),
    object(
      {
        modulus: doc({ type: "integer", minimum: 1 }, "Divisor for hash partitioning.", 8),
        remainder: doc({ type: "integer", minimum: 0 }, "Selected remainder for this partition.", 2),
      },
      ["modulus", "remainder"],
    ),
  ),
  "Range, list or hash partition boundary.",
  { from: [1], to: [100] },
  { values: ["new", "paid"] },
  { modulus: 8, remainder: 2 },
);
const partitionOf = doc(
  {
    ...object(
      {
        table: doc(ptr, "Parent table at this revision.", "#/tables/orders"),
        bounds: ref("partitionBounds"),
        $bounds: doc(expr, "Complete native partition bound.", "FOR VALUES FROM (1) TO (100)"),
        defaultPartition: doc(bool, "Collect rows outside the other partition bounds.", true),
      },
      ["table"],
    ),
    oneOf: [
      has("bounds"),
      has("$bounds"),
      { ...has("defaultPartition"), properties: { defaultPartition: { const: true } } },
    ],
  },
  "Parent reference plus a structured bound, a native bound or the default partition flag.",
  { table: "#/tables/orders", bounds: { from: [1], to: [100] } },
);
const temporal = doc(
  object(
    {
      mode: doc(
        { const: "systemVersioned" },
        "Database-managed system time history.",
        "systemVersioned",
      ),
      period: doc(
        { ...distinct(key), minItems: 2, maxItems: 2 },
        "Distinct local start and end properties in that order.",
        ["valid_from", "valid_to"],
      ),
      history: doc(ptr, "Pointer to a separate history table.", "#/tables/orders_history"),
      ...ext,
    },
    ["mode"],
  ),
  "Database-managed history with optional period and history target.",
  { mode: "systemVersioned", period: ["valid_from", "valid_to"], history: "#/tables/orders_history" },
);
const trigger = doc(
  {
    ...object(
      {
        ...common,
        timing: doc(str, "When the trigger runs relative to the event.", "before"),
        events: doc(distinct(str), "Events that invoke this trigger.", ["insert", "update"]),
        level: doc(str, "Execution granularity.", "row"),
        fields: doc(distinct(key), "Local properties whose changes activate the trigger.", ["status"]),
        $when: doc(
          expr,
          "Condition that restricts invocation.",
          "NEW.status IS DISTINCT FROM OLD.status",
        ),
        arguments: doc(array({}, 0), "Ordered invocation arguments.", ["status"]),
        state: doc(str, "Persisted enabled state.", "enabled"),
        function: doc(ptr, "Pointer to the invoked trigger function.", "#/functions/log_change"),
        $body: doc(
          expr,
          "Inline trigger implementation.",
          "BEGIN INSERT INTO audit VALUES (NEW.id); END",
        ),
      },
      ["timing", "events", "level"],
    ),
    ...exactly("function", "$body"),
  },
  "An owned trigger uses a declared function or an inline body.",
  { timing: "after", events: ["update"], level: "row", function: "#/functions/log_change" },
);
const policy = doc(
  object(
    {
      ...common,
      command: doc(str, "Command governed by this policy.", "select"),
      roles: doc(array(ref("principal")), "Role pointers or explicit external principals.", [
        { principal: "PUBLIC" },
      ]),
      mode: doc(str, "How this policy combines with other policies.", "permissive"),
      $using: doc(expr, "Visibility predicate for existing rows.", "status = 'paid'"),
      $check: doc(expr, "Predicate for proposed row values.", "amount >= 0"),
    },
    ["command", "roles", "mode"],
  ),
  "Row policy declared on a table separately from enforcement.",
  { command: "select", roles: [{ principal: "PUBLIC" }], mode: "permissive", $using: "status = 'paid'" },
);
const mode = doc(enumOf("enabled", "disabled", "forced"), "Row security enforcement mode.", "enabled");
const rowSecurity = doc(
  choice(mode, object({ mode, ...ext }, ["mode"])),
  "Enforcement can be a mode string or a descriptor.",
  "enabled",
  { mode: "forced" },
);
const refreshMode = doc(
  enumOf("manual", "onInsert", "scheduled", "onCommit", "automatic"),
  "How the materialized result is refreshed. Automatic means the database maintains it in the background.",
  "onInsert",
);
function refreshFields(field) {
  return {
    [field]: refreshMode,
    schedule: doc(ref("interval"), "Fixed refresh interval, only for scheduled refresh.", {
      value: 1,
      unit: "hours",
    }),
    $schedule: doc(
      expr,
      "Native refresh schedule preserving timezone and activation semantics.",
      "EVERY 1 HOUR",
    ),
    ...ext,
  };
}
function scheduleRules(field) {
  return [
    exclude("schedule", "$schedule"),
    {
      if: { anyOf: [has("schedule"), has("$schedule")] },
      then: { ...has(field), properties: { [field]: { const: "scheduled" } } },
    },
  ];
}
const materializedStorage = doc(
  choice(
    ptr,
    object(
      {
        mode: doc(
          { const: "external" },
          "A separate declared table owns the physical layout.",
          "external",
        ),
        target: doc(ptr, "Pointer to the table receiving materialized results.", "#/tables/totals"),
      },
      ["mode", "target"],
    ),
    object(
      {
        mode: doc({ const: "owned" }, "Storage owned by this materialized view.", "owned"),
        partitioning: ref("partitioning"),
        layout: ref("layout"),
        indexes,
        ...storageFields,
      },
      ["mode"],
    ),
  ),
  "An external target pointer, expanded external target or view-owned storage definition.",
  "#/tables/totals",
  { mode: "external", target: "#/tables/totals" },
  { mode: "owned", layout: { orderBy: ["customer_id"] }, $ext: "ENGINE = SummingMergeTree" },
);
const refresh = doc(
  choice(refreshMode, {
    ...object(refreshFields("mode"), ["mode"]),
    allOf: scheduleRules("mode"),
  }),
  "Direct materialized view refresh mode or scheduled descriptor.",
  "manual",
  { mode: "scheduled", schedule: { value: 1, unit: "hours" } },
);
const materialization = doc(
  {
    ...object({ ...refreshFields("refresh"), storage: ref("materializedStorage") }),
    allOf: scheduleRules("refresh"),
  },
  "Expanded refresh and storage settings. Do not mix this wrapper with direct refresh or storage.",
  { refresh: "onInsert", storage: { mode: "owned", $ext: "ENGINE = SummingMergeTree" } },
);
const triggers = doc(map(ref("trigger")), "Triggers keyed by their local names.", {
  audit: { timing: "after", events: ["update"], level: "row", function: "#/functions/log_change" },
});
const recordFields = {
  ...common,
  ...records,
  ...life,
  constraints: doc(ref("constraints"), "Named constraints and composite keys on the owner.", {
    primaryKey: { orders_pk: ["id"] },
  }),
  checks,
  indexes,
  document: ref("document"),
  storage: ref("storage"),
  partitioning: ref("partitioning"),
  layout: ref("layout"),
};
const tableFields = {
  ...recordFields,
  triggers,
  policies: doc(map(ref("policy")), "Table policies by physical name.", {
    paid: {
      command: "select",
      mode: "permissive",
      roles: [{ principal: "PUBLIC" }],
      $using: "status = 'paid'",
    },
  }),
  rowSecurity: ref("rowSecurity"),
  partitionOf: ref("partitionOf"),
};
const tables = doc(
  object({ ...tableFields, temporal: ref("temporal") }),
  "One table, including an independently queryable partition or history table.",
  {
    properties: { id: { type: "bigint", primaryKey: true }, customer_id: "bigint" },
    propertyOrder: ["id", "customer_id"],
  },
);
const foreignTables = doc(
  object(
    {
      ...tableFields,
      server: doc(ptr, "Reference to the remote server registration.", "#/servers/warehouse"),
    },
    ["server"],
  ),
  "A foreign table with its remote settings in $ext.",
  { server: "#/servers/warehouse", properties: { id: "bigint" }, $ext: "OPTIONS (table_name 'orders')" },
);
const collections = doc(
  object({ ...recordFields, triggers }),
  "A collection with a record contract and optional document validation.",
  { additionalProperties: true, properties: { status: { type: "string", required: true } } },
);
const template = doc(str, "Address template using declared parameter names.", "order:{id}");
const keyPatterns = doc(
  object(
    {
      ...recordFields,
      address: doc(
        choice(template, object({ template, ...ext }, ["template"])),
        "Approved key template, short or expanded.",
        "order:{id}",
        { template: "order:{id}" },
      ),
      parameters: doc(
        map({ allOf: [ref("property"), has("type")] }),
        "Key components with provider types and stored encodings.",
        { id: { type: "bytes", required: true, serialization: { encoding: "utf8" } } },
      ),
      storageType: doc(str, "Physical value container selected by the key.", "hash"),
    },
    ["address", "parameters", "storageType"],
  ),
  "A declared key template and its value contract.",
  {
    address: "order:{id}",
    parameters: { id: { type: "bytes", required: true } },
    storageType: "hash",
    properties: { status: "bytes" },
  },
);
const viewFields = {
  ...common,
  ...records,
  indexes,
  triggers,
  $query: doc(expr, "Query that defines the view result.", "SELECT id, total FROM orders"),
  security: doc(
    enumOf("invoker", "definer"),
    "Whose privileges apply when executing the view.",
    "invoker",
  ),
  checkOption: doc(str, "Write-check behavior of an updatable view.", "cascaded"),
};
const views = doc(
  object(viewFields, ["$query"]),
  "Query result and any independently established output contract.",
  { $query: "SELECT id FROM orders", dependsOn: ["#/tables/orders"], properties: { id: "bigint" } },
);
const materializedViews = doc(
  {
    ...object(
      {
        ...viewFields,
        refresh: ref("refresh"),
        storage: ref("materializedStorage"),
        materialization: ref("materialization"),
        withData: doc(
          bool,
          "Explicit initial population policy where supported. This does not describe the current data.",
          true,
        ),
      },
      ["$query"],
    ),
    allOf: [exclude("materialization", "refresh"), exclude("materialization", "storage")],
  },
  "A query with stored results, optional refresh policy and owned or external storage.",
  { $query: "SELECT id FROM orders", refresh: "manual", storage: "#/tables/totals" },
  {
    $query: "SELECT id FROM orders",
    materialization: { refresh: "manual", storage: { mode: "external", target: "#/tables/totals" } },
  },
);
module.exports = {
  tables,
  collections,
  foreignTables,
  keyPatterns,
  views,
  materializedViews,
  property,
  propertyCollation,
  serialization,
  document,
  documentValidation,
  systemFields,
  generation,
  storage,
  lifecycle,
  index,
  indexTerm,
  layout,
  layoutTerm,
  partitioning,
  partitionBounds,
  partitionOf,
  temporal,
  policy,
  rowSecurity,
  trigger,
  refresh,
  materializedStorage,
  materialization,
};

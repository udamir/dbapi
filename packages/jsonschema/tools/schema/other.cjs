// One schema per named declaration. Root maps and $ref directives are added
// by the schema builder. References resolve against expanded declarations.
const { ref, str, bool, ptr, common, object, array, map, doc } = require("./common.cjs");
const choice = (...anyOf) => ({ anyOf });
const unique = (item, min = 1) => ({ ...array(item, min), uniqueItems: true });
const expression = ref("expression");
const principal = ref("principal");
const version = doc(
  str,
  "Installed or recorded version at this revision. Omit an unknown version.",
  "3.5.1",
);
const state = doc(
  str,
  "Durable enablement state. Transient runtime status belongs in diagnostics.",
  "enabled",
  "disabled",
);
const collation = doc(
  ref("propertyCollation"),
  "Named collation by pointer or a native collation descriptor.",
  "#/collations/english",
  { name: "C" },
);
const type = doc(
  { ...str, pattern: "\\S" },
  "Complete database type including modifiers, or a reference to a named enum, domain or type.",
  "numeric(12,2)",
  "#/domains/amount",
);
const nullable = doc(bool, "Whether an explicit null value is accepted. Omission means false.", true);
const defaults = {
  default: doc(
    {},
    "Literal default value, including literal null or structured data. Do not interpret it as an expression.",
    0,
    "new",
  ),
  $default: doc(expression, "Provider expression evaluated when the value is omitted.", "CURRENT_DATE"),
  defaultSequence: doc(
    ptr,
    "Reference to an independently declared sequence supplying the default.",
    "#/sequences/receipt_no",
  ),
};
const exclusiveDefaults = {
  default: { properties: { $default: false, defaultSequence: false } },
  $default: { properties: { defaultSequence: false } },
};
const checks = doc(
  array(ref("unnamedCheck")),
  "Unnamed checks. A bare string uses the inherited expression language.",
  ["VALUE >= 0"],
  [{ $check: "VALUE >= 0" }],
);
const records = {
  additionalProperties: doc(
    bool,
    "Allow undeclared members at this record level. This does not change nested records or JSON Schema.",
    true,
  ),
  properties: doc(
    map(ref("property")),
    "Declared members by physical key. Use a scalar for a type without options.",
    { city: "text", postal_code: { type: "text", nullable: true } },
  ),
  propertyOrder: doc(unique(ref("localKey"), 0), "Every local property key once in physical order.", [
    "city",
    "postal_code",
  ]),
};
const nodes = {
  ...common,
  ...records,
  systemFields: doc(map(ref("property")), "System-assigned members outside the user property map.", {
    elementId: "STRING",
  }),
  labels: doc(
    unique(str),
    "Provider labels or type names identifying the participating graph elements.",
    ["Buyer"],
  ),
  checks,
  constraints: doc(ref("constraints"), "Named and composite rules owned by this graph declaration.", {
    unique: { unique_code: ["code"] },
  }),
  indexes: doc(
    map(ref("index")),
    "Graph indexes by physical key. Use a local property list for a simple index.",
    { by_code: ["code"] },
  ),
};
const exact = choice({ type: "integer" }, { type: "string", pattern: "^-?[0-9]+$" });
const bound = choice(exact, { const: "unbounded" });
const sequence = object({
  ...common,
  type,
  start: doc(exact, "Initial value declared by the creator. Live counter values are excluded.", 100),
  increment: doc(
    { ...exact, not: choice({ const: 0 }, { type: "string", pattern: "^-?0+$" }) },
    "Nonzero step, including a negative step for descending sequences.",
    10,
    -1,
  ),
  min: doc(bound, "Minimum value or an explicit native unbounded limit.", 1, "unbounded"),
  max: doc(
    bound,
    "Maximum value. Use a decimal string for values outside the exact numeric range.",
    "9223372036854775807",
  ),
  cycle: doc(bool, "Resume from the opposite bound on exhaustion when enabled.", true),
  cache: doc(exact, "Declared number of values reserved together by the provider.", 32),
  ownedBy: doc(
    ptr,
    "Property owning this independent sequence. Keep generated identity settings on the property.",
    "#/tables/orders/properties/id",
  ),
});
const labels = doc(
  unique({ type: "string" }, 0),
  "Exact labels in provider order. Preserve empty enum sets where supported.",
  ["new", "paid"],
  [],
);
const domain = {
  ...object(
    {
      ...common,
      type,
      nullable,
      collation,
      ...defaults,
      checks,
      constraints: doc(
        object({
          checks: doc(map(ref("check")), "Named domain checks keyed by constraint name.", {
            positive: { $check: "VALUE > 0" },
          }),
        }),
        "Named domain checks. Keep anonymous checks in the checks list.",
        { checks: { positive: { $check: "VALUE > 0" } } },
      ),
    },
    ["type"],
  ),
  dependentSchemas: exclusiveDefaults,
};
const descriptor = ref("property");
const namedType = object(
  {
    ...common,
    ...records,
    kind: doc(
      { enum: ["composite", "table", "array", "multiset", "range", "map", "alias"] },
      "Kind of user-defined type. The provider determines which kinds are available.",
      "composite",
      "range",
    ),
    type: doc(str, "Base type for an alias.", "bigint"),
    items: doc(descriptor, "Element descriptor for an array type.", "text", {
      type: "numeric",
      nullable: true,
    }),
    subtype: doc(descriptor, "Element descriptor for a range type.", "date"),
    keyType: doc(descriptor, "Descriptor of one map key.", "text"),
    valueType: doc(descriptor, "Descriptor of one map value.", "integer"),
  },
  ["kind"],
);
const argument = {
  ...object(
    {
      ...common,
      type,
      nullable,
      ...defaults,
      mode: doc(
        { enum: ["in", "out", "inout", "variadic"] },
        "Signature mode. Only a simple input parameter supports a bare type.",
        "in",
        "out",
      ),
      unnamed: doc(
        bool,
        "The provider signature has no name at this position. The key is derived from the position.",
        true,
      ),
    },
    ["mode"],
  ),
  dependentSchemas: exclusiveDefaults,
};
const result = doc(
  choice(type, {
    ...object(
      {
        ...common,
        ...records,
        type,
        nullable,
        cardinality: doc(
          { enum: ["one", "zeroOrOne", "many"] },
          "Number of values returned by one invocation.",
          "one",
          "many",
        ),
      },
      ["cardinality"],
    ),
    not: { properties: { type: {}, properties: {} }, required: ["type", "properties"] },
  }),
  "A type string returns one scalar. Use an object for a nullable value, set or named outputs. Omit both type and properties only where the routine language declares no result type.",
  "numeric",
  { type: "text", nullable: true, cardinality: "one" },
  { properties: { id: "bigint" }, propertyOrder: ["id"], cardinality: "many" },
);
const routine = {
  ...common,
  target: doc(
    ptr,
    "Container or table that owns a routine registered on it.",
    "#/collections/orders",
  ),
  parameters: doc(
    map(choice(type, argument)),
    "Signature arguments by name or assigned position key. A type alone declares an input.",
    { gross: "numeric", rebate: { type: "numeric", mode: "in", default: 0 } },
  ),
  parameterOrder: doc(
    unique(ref("localKey"), 0),
    "Ordered local argument keys. Declare the full order for signatures with multiple arguments.",
    ["gross", "rebate"],
  ),
  security: doc({ enum: ["invoker", "definer"] }, "Privilege context of the invocation.", "invoker"),
  volatility: doc(
    { enum: ["immutable", "stable", "volatile", "deterministic", "notDeterministic"] },
    "Declared stability and side-effect classification used by the provider.",
    "immutable",
    "deterministic",
  ),
  nullInput: doc(str, "Declared behavior when an input is null.", "strict", "calledOnNullInput"),
  $body: doc(
    expression,
    "Inline implementation. Its resolved expression language determines the routine language.",
    "SELECT gross - rebate",
    { language: "plpgsql", expression: "BEGIN RETURN n + 1; END;" },
  ),
  implementation: doc(
    ptr,
    "Verified external implementation or registration. Never invent a body for a missing implementation.",
    "#/extensions/functionRegistrations/normalize",
  ),
};
const routineSchema = (extra, required = []) => ({
  ...object({ ...routine, ...extra }, required),
  dependentSchemas: { $body: { properties: { implementation: false } } },
  if: { properties: { parameters: { type: "object", minProperties: 2 } }, required: ["parameters"] },
  then: { properties: { parameterOrder: {} }, required: ["parameterOrder"] },
});
const membership = choice(
  ptr,
  object(
    {
      role: doc(ptr, "Role granted to this member.", "#/roles/reader"),
      adminOption: doc(bool, "Allow this member to delegate the membership.", true),
      inherit: doc(
        str,
        "Explicit inheritance mode where the provider has a default-on feature.",
        "enabled",
        "disabled",
      ),
      set: doc(str, "Whether this member may assume the granted role.", "enabled", "disabled"),
      grantor: doc(principal, "Principal granting this membership.", "#/roles/administrator"),
      $ext: common.$ext,
    },
    ["role"],
  ),
);
const privilege = {
  ...common,
  grantee: doc(principal, "Recipient role or external principal.", "#/roles/reader", {
    principal: "PUBLIC",
  }),
  privileges: doc(
    unique(str),
    "Privileges as a list, including when exactly one privilege is granted.",
    ["SELECT"],
  ),
  grantor: doc(principal, "Principal issuing the grant or revocation.", "#/roles/admin"),
  grantOption: doc(bool, "Permit delegation of the listed privileges.", true),
  effect: doc(
    { enum: ["grant", "revoke"] },
    "Distinguish grants from explicit revocation of existing or default rights.",
    "revoke",
  ),
};
const secretRef = doc(
  str,
  "Opaque identifier resolved by the deployment environment. Never store credentials here.",
  "warehouse-reader",
);
const schedule = {
  schedule: doc(
    ref("interval"),
    "Fixed recurring interval. Use a scheduling expression for native calendars.",
    { value: 1, unit: "hours" },
  ),
  $schedule: doc(expression, "Native schedule preserving provider calendar semantics and timezone.", {
    language: "cron",
    expression: "0 2 * * *",
  }),
};
const channel = {
  ...common,
  target: doc(ptr, "Table or collection whose changes this channel carries.", "#/tables/orders"),
  message: doc(
    choice(
      ptr,
      object(
        {
          schema: doc(ptr, "Schema of one message.", "#/components/schemas/OrderEvent"),
          ...common,
        },
        ["schema"],
      ),
    ),
    "Message contract. A schema pointer is sufficient when there is no other metadata.",
    "#/components/schemas/OrderEvent",
    { schema: "#/components/schemas/OrderEvent", description: "Order status changed." },
  ),
  orderingKey: doc(str, "Provider field identifying the ordered message stream.", "customer_id"),
  routingKey: doc(str, "Provider field used for destination selection.", "region"),
  partitioning: doc(ref("partitioning"), "Distribution of messages across storage partitions.", {
    method: "hash",
    terms: ["customer_id"],
  }),
  retention: doc(ref("interval"), "Declared duration for retaining messages.", {
    value: 7,
    unit: "days",
  }),
  delivery: doc(str, "Durable delivery policy where the provider declares one.", "atLeastOnce"),
};
const endpoint = doc(
  choice(ptr, unique(ptr)),
  "Allowed node types. A single pointer expands to a singleton array.",
  "#/nodeTypes/Buyer",
  ["#/nodeTypes/Buyer", "#/nodeTypes/Guest"],
);
const member = object(
  {
    ...common,
    target: doc(ptr, "Published relation.", "#/tables/orders"),
    fields: doc(unique(ptr), "Published columns in declared order.", ["#/tables/orders/properties/id"]),
    $where: doc(expression, "Provider predicate filtering published rows.", "status = 'paid'"),
  },
  ["target"],
);

module.exports = {
  namespaces: doc(
    object({
      ...common,
      encoding: doc(str, "Default character encoding in this namespace.", "UTF8"),
      collation,
      defaults: doc(map({}), "Provider defaults effective for objects created in this namespace.", {
        tablespace: "fast",
      }),
    }),
    "A namespace keyed by its physical schema name. Use an empty object for inherited defaults.",
    {},
    { owner: "#/roles/admin" },
  ),
  tablespaces: doc(
    object({
      ...common,
      storage: doc(ref("storage"), "Persisted storage settings for this named storage area.", {
        $ext: "LOCATION '/data/fast'",
      }),
    }),
    "Named storage area. Preserve provider location clauses without embedding secrets.",
    {},
    { $ext: "LOCATION '/data/fast'" },
  ),
  sequences: doc(
    sequence,
    "Independent generator with declared bounds and allocation behavior.",
    {},
    { type: "bigint", start: 100, increment: 1, cache: 32 },
  ),
  enums: doc(
    choice(labels, object({ ...common, enum: labels }, ["enum"])),
    "Ordered provider labels. The array form expands to an enum member with the same labels.",
    ["new", "paid"],
    { enum: ["new", "paid"], description: "Order state." },
  ),
  domains: doc(
    choice(type, domain),
    "A base database type or a qualified domain with independent defaults and checks.",
    "numeric(12,2)",
    { type: "numeric(12,2)", default: 0, checks: ["VALUE >= 0"] },
  ),
  types: doc(
    namedType,
    "User-defined type with provider-specific kind and applicable descriptors.",
    {
      kind: "composite",
      properties: { street: "text", city: "text" },
      propertyOrder: ["street", "city"],
    },
    { kind: "range", subtype: "date" },
    { kind: "map", keyType: "text", valueType: "integer" },
  ),
  collations: doc(
    object({
      ...common,
      locale: doc(
        str,
        "Provider locale identifier. Use $ext for tailoring, provider choice and determinism.",
        "en_US",
      ),
      version,
    }),
    "Named comparison behavior. Preserve native creation options on the collation.",
    { locale: "en_US" },
    { locale: "und", $ext: "PROVIDER = icu" },
  ),
  functions: doc(
    routineSchema({ returns: result }, ["returns"]),
    "Stored function with its signature, body and execution attributes.",
    { parameters: { n: "integer" }, returns: "integer", $body: "SELECT n + 1" },
    {
      parameters: { gross: "numeric", rebate: { type: "numeric", mode: "in", default: 0 } },
      parameterOrder: ["gross", "rebate"],
      returns: { type: "numeric", cardinality: "one" },
      $body: "SELECT gross - rebate",
      volatility: "immutable",
    },
  ),
  procedures: doc(
    routineSchema({ returns: result }),
    "Stored procedure. Use signature modes for output arguments and returns only for a declared procedure return value.",
    {
      parameters: { customer: "bigint", balance: { type: "numeric", mode: "out" } },
      parameterOrder: ["customer", "balance"],
      $body: "SELECT 0",
    },
  ),
  aggregates: doc(
    object(
      {
        ...common,
        inputs: doc(
          array(descriptor, 0),
          "Input descriptors in signature order. Preserve repeated types.",
          ["numeric", "numeric"],
          [{ type: "bigint", nullable: true }],
        ),
        stateType: doc(type, "Provider type retaining intermediate state.", "numeric"),
        initial: doc(
          {},
          "Literal initial state, including structured values or null when supported.",
          0,
        ),
        accumulate: doc(
          ptr,
          "Function combining a row with the current state.",
          "#/functions/add_amount",
        ),
        combine: doc(ptr, "Function merging partial states.", "#/functions/combine_amounts"),
        finalize: doc(
          ptr,
          "Function converting the final state to the result.",
          "#/functions/finish_amount",
        ),
        returns: result,
      },
      ["inputs", "stateType", "accumulate", "returns"],
    ),
    "Aggregate signature and state transitions with named function dependencies.",
    {
      inputs: ["numeric"],
      stateType: "numeric",
      initial: 0,
      accumulate: "#/functions/add_amount",
      returns: "numeric",
    },
  ),
  roles: doc(
    object({
      ...common,
      kind: doc(
        { enum: ["role", "user", "group"] },
        "Principal kind where the provider distinguishes them. Omission means a role.",
        "user",
      ),
      memberships: doc(
        array(membership, 0),
        "Role pointers or expanded memberships retaining delegation options.",
        ["#/roles/reader", { role: "#/roles/writer", adminOption: true }],
      ),
      attributes: doc(
        map(choice(str, bool, { type: "number" })),
        "Provider privilege attributes. Represent default-on behavior by explicit modes and omit credentials.",
        { login: true },
      ),
      expires: doc(
        str,
        "Provider expiration timestamp or supported expiration marker.",
        "2030-01-01T00:00:00Z",
      ),
    }),
    "Principal or role. Independently managed settings belong to grouped roleSettings.",
    {},
    { attributes: { login: true }, memberships: ["#/roles/reader"] },
  ),
  grants: doc(
    object(
      {
        ...privilege,
        target: doc(ptr, "Existing declaration receiving the privilege rule.", "#/tables/orders"),
        columns: doc(unique(ptr), "Optional column-level scope within the target.", [
          "#/tables/orders/properties/id",
        ]),
      },
      ["target", "grantee", "privileges"],
    ),
    "Explicit rights or revocations on an existing declaration.",
    { target: "#/tables/orders", grantee: "#/roles/reader", privileges: ["SELECT"] },
  ),
  defaultPrivileges: doc(
    object(
      {
        ...privilege,
        objectKind: doc(str, "Kind of future object to which the defaults apply.", "table"),
        creator: doc(
          principal,
          "Role whose future objects receive the default privileges.",
          "#/roles/owner",
        ),
        scope: doc(
          ptr,
          "Namespace limiting the future objects covered by this rule.",
          "#/namespaces/sales",
        ),
      },
      ["objectKind", "grantee", "privileges"],
    ),
    "Rights for future objects scoped to a creator and namespace where applicable.",
    {
      objectKind: "table",
      creator: "#/roles/owner",
      scope: "#/namespaces/sales",
      grantee: "#/roles/reader",
      privileges: ["SELECT"],
    },
  ),
  servers: doc(
    object({
      ...common,
      type: doc(str, "External provider or server type.", "postgresql"),
      wrapper: doc(str, "Foreign-data wrapper or connector that accesses the server.", "postgres_fdw"),
      version,
      secretRef,
    }),
    "External data source. Put connection clauses in $ext and keep credentials outside the document.",
    {},
    { wrapper: "postgres_fdw", $ext: "OPTIONS (host 'warehouse.internal')" },
  ),
  mappings: doc(
    object({
      ...common,
      server: doc(
        ptr,
        "Named external server or equivalent grouped provider declaration.",
        "#/servers/warehouse",
      ),
      principal: doc(principal, "Local principal whose external identity is mapped.", "#/roles/reader"),
      secretRef,
    }),
    "External principal mapping. Supply only an external secret identifier.",
    { server: "#/servers/warehouse", principal: "#/roles/reader", secretRef: "warehouse-reader" },
  ),
  streams: doc(
    object(channel),
    "Named change or event stream. Preserve any declared routing and retention contract.",
    { message: "#/components/schemas/OrderEvent", orderingKey: "customer_id" },
  ),
  topics: doc(object(channel), "Message topic with provider-supported routing and partition behavior.", {
    message: "#/components/schemas/OrderEvent",
    routingKey: "region",
  }),
  queues: doc(object(channel), "Message queue with explicitly declared delivery behavior.", {
    message: { schema: "#/components/schemas/OrderEvent" },
    delivery: "atLeastOnce",
  }),
  graphs: doc(
    object({
      ...common,
      nodes: doc(unique(ptr, 0), "Participating node type declarations.", [
        "#/nodeTypes/Buyer",
        "#/nodeTypes/Order",
      ]),
      edges: doc(unique(ptr, 0), "Participating edge type declarations.", ["#/edgeTypes/PLACED"]),
    }),
    "Graph membership uses references to independently addressable types.",
    { nodes: ["#/nodeTypes/Buyer", "#/nodeTypes/Order"], edges: ["#/edgeTypes/PLACED"] },
  ),
  nodeTypes: doc(
    object(nodes),
    "Node contract with graph labels, typed properties, indexes and constraints.",
    {
      labels: ["Buyer"],
      additionalProperties: true,
      properties: { code: "STRING" },
      constraints: { unique: { buyer_code: ["code"] } },
    },
  ),
  edgeTypes: doc(
    object({
      ...nodes,
      from: endpoint,
      to: endpoint,
      direction: doc(
        { enum: ["directed", "undirected"] },
        "Declared relationship orientation. Endpoint order alone cannot determine it.",
        "directed",
      ),
    }),
    "Relationship contract. Multiple endpoint types retain explicit lists.",
    { from: "#/nodeTypes/Buyer", to: "#/nodeTypes/Order", direction: "directed" },
    {
      from: ["#/nodeTypes/Buyer", "#/nodeTypes/Guest"],
      to: ["#/nodeTypes/Order"],
      direction: "directed",
    },
  ),
  modules: doc(
    object({ ...common, version }),
    "Installed provider module. Reuse the namespace field for its installation scope.",
    { version: "3.5.1", namespace: "public" },
  ),
  jobs: doc(
    {
      ...object({
        ...common,
        ...schedule,
        state,
        $body: doc(
          expression,
          "Executable job body in its resolved provider language.",
          "CALL sales.refresh_totals()",
        ),
        routine: doc(ptr, "Function or procedure the job invokes.", "#/procedures/refresh_totals"),
        config: doc(
          {},
          "Literal configuration the provider passes to the invoked routine.",
          { threshold: "15 minutes" },
        ),
      }),
      dependentSchemas: {
        schedule: { properties: { $schedule: false } },
        routine: { properties: { $body: false } },
        config: { required: ["routine"] },
      },
    },
    "Scheduled work with a fixed interval or a provider scheduling expression.",
    { schedule: { value: 1, unit: "hours" }, $body: "CALL sales.refresh_totals()", state: "enabled" },
    { $schedule: { language: "cron", expression: "0 2 * * *" }, $body: "CALL sales.refresh_totals()" },
    { schedule: { value: 5, unit: "minutes" }, routine: "#/procedures/scan", config: { limit: 100 } },
  ),
  publications: doc(
    object({
      ...common,
      state,
      members: doc(map(member), "Published relations by membership key with individual filters.", {
        orders: { target: "#/tables/orders", $where: "status = 'paid'" },
      }),
      publish: doc(unique(str), "Change kinds included by the publication where specified.", [
        "insert",
        "update",
      ]),
    }),
    "Replication publication. Preserve row filters and selected columns for each member.",
    { members: { orders: { target: "#/tables/orders", $where: "status = 'paid'" } } },
  ),
  subscriptions: doc(
    {
      ...object({
        ...common,
        state,
        source: doc(
          ptr,
          "Reference to the source connection. Keep credentials outside the declaration.",
          "#/servers/warehouse",
        ),
        connection: doc(
          str,
          "Native connection string of the source database without credentials.",
          "host=primary.internal dbname=sales",
        ),
        publications: doc(unique(ptr), "Referenced publication declarations.", ["#/publications/sales"]),
        remotePublications: doc(
          unique(str),
          "Publication names in a source database that this document does not declare.",
          ["sales_changes"],
        ),
        secretRef,
      }),
      dependentSchemas: {
        source: { properties: { connection: false } },
        publications: { properties: { remotePublications: false } },
      },
    },
    "Replication subscription with durable source identity and enablement.",
    { source: "#/servers/warehouse", publications: ["#/publications/sales"], state: "enabled" },
    {
      connection: "host=primary.internal dbname=sales",
      secretRef: "sales-replication",
      remotePublications: ["sales_changes"],
    },
  ),
};

// Reviewed fixture inputs. The metadata excerpts are synthetic and local.
// No credentials, account identifiers or calls to remote providers.
const path = require("node:path");
const { validateFile } = require("../../src/internal/validate.cjs");
const fixtures = [
  [
    "Amazon DynamoDB",
    "dynamodb",
    "DescribeTable",
    {
      Table: {
        TableName: "orders",
        AttributeDefinitions: [
          { AttributeName: "tenant", AttributeType: "S" },
          { AttributeName: "order_no", AttributeType: "N" },
          { AttributeName: "buyer", AttributeType: "S" },
        ],
        KeySchema: [
          { AttributeName: "tenant", KeyType: "HASH" },
          { AttributeName: "order_no", KeyType: "RANGE" },
        ],
        GlobalSecondaryIndexes: [
          {
            IndexName: "by_buyer",
            KeySchema: [
              { AttributeName: "buyer", KeyType: "HASH" },
              { AttributeName: "order_no", KeyType: "RANGE" },
            ],
          },
        ],
      },
    },
    ["tenant", "order_no"],
  ],
  [
    "Azure Cosmos DB for NoSQL",
    "cosmosdb",
    "GetContainer",
    { id: "orders", partitionKey: { paths: ["/tenant"], kind: "Hash", version: 2 } },
    ["id"],
  ],
  ["Cloud Firestore", "firestore", "listCollectionIds", { collectionIds: ["orders", "products"] }, []],
  [
    "Couchbase",
    "couchbase",
    "ListScopes",
    {
      uid: "10",
      scopes: [{ name: "inventory", uid: "a", collections: [{ name: "products", uid: "b" }] }],
    },
    [],
  ],
  ["CouchDB", "couchdb", "GetDatabase", { db_name: "orders", doc_count: 13, doc_del_count: 1 }, []],
  [
    "Qdrant",
    "qdrant",
    "GetCollection",
    {
      status: "ok",
      result: {
        config: { params: { vectors: { description: { size: 3, distance: "Cosine" } } } },
        payload_schema: { category: { data_type: "keyword", points: 10 } },
      },
    },
    [],
  ],
  [
    "Apache HBase",
    "hbase",
    "TableSchema",
    {
      name: "orders",
      ColumnSchema: [
        { name: "info", VERSIONS: "3" },
        { name: "stats", VERSIONS: "1" },
      ],
    },
    [],
  ],
  [
    "InfluxDB 3 Core",
    "influxdb",
    "information_schema.columns",
    [
      ["time", "Timestamp(Nanosecond, None)", "NO"],
      ["site", "Dictionary(Int32, Utf8)", "NO"],
      ["temp", "Float64", "YES"],
      ["humidity", "Float64", "YES"],
    ].map(([column_name, data_type, is_nullable]) => ({
      table_name: "sensors",
      table_schema: "iox",
      column_name,
      data_type,
      is_nullable,
    })),
    [],
  ],
];
function scenario(provider) {
  const [profile, id, source, value, required] = fixtures.find(([, id]) => id === provider);
  const file = "examples/" + id + "/schema.dbapi.yaml";
  const contract = validateFile(path.resolve(__dirname, "../../../..", file));
  const group = contract.tables ? "tables" : "collections";
  const [key] = Object.keys(contract[group]);
  const target = "#/" + group + "/" + key;
  const base = { target, revision: "snapshot-1" };
  const inventory = {
    dbapi: contract.dbapi,
    database: structuredClone(contract.database),
    [group]: { [key]: {} },
  };
  return {
    profile,
    provider,
    group,
    key,
    target,
    inventory,
    required,
    sample: {
      ...base,
      kind: "sample",
      source: "observed document",
      value: { sampleOnly: "private sample" },
    },
    catalog: { ...base, kind: "catalog", source, value: structuredClone(value) },
    approved: { ...base, kind: "approved", source: file, value: contract },
  };
}
module.exports = { scenario, fixtures };

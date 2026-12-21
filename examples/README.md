# DBAPI 0.1.0 examples

See the [six writer profiles](../poc/operations/examples/) for scoped validation and sparse commands. These are ordinary DBAPI 0.1.0 examples.

[Redis search](redis/search.dbapi.yaml) shows a root index spanning two key patterns. [SQL Server temporal orders](sqlserver/temporal.dbapi.yaml) links a period and history table. These two examples exercise structure. The workflow fixtures remain separate.

Each database field uses the provider’s exact type or a global pointer. The PostgreSQL example uses `type: "#/enums/State"` and `type: "numeric(12,2)"`. ClickHouse retains `type: Array(String)` as one declaration. The [compatibility matrix](../compatibility/DBAPI-0.1.0-three-measures.xlsx) scores these cases separately.

## Inline expressions and root extensions

Use `extension` on a property for its vendor expression. Declare vendor entities under root `extensions` and link attached resources through `target`.

See the [PostgreSQL index term](postgresql/orders.dbapi.yaml), [MongoDB validator](mongodb/orders.dbapi.yaml), [ClickHouse storage](clickhouse/schema.dbapi.yaml) and [Oracle synonym](oracle/orders.dbapi.yaml). The synonym is at `#/extensions/synonyms/OrderLookup`. Its dependency uses `#/tables/Orders`. Structured vendor documents preserve their own keys and literals. See the [0.1.0 rules](../SPEC.md#native-definitions).

## Single-property constraints

See the [PostgreSQL example](postgresql/schema.dbapi.yaml) for primary keys, a deferred foreign key and a JSONB check written directly on properties. [ClickHouse](clickhouse/orders.dbapi.yaml) keeps the state check on the column. [MongoDB](mongodb/orders.dbapi.yaml) keeps the document validator on the collection. [Foreign keys](../SPEC.md#foreign-keys) stay on their properties, including composite keys. The example uses `customer_fk` as the map key. The [SQL playground sample](../docs/samples/postgresql.sql) leaves the constraint unnamed, so the converter uses `shop.customers`. Composite primary and unique keys stay on their owner.

Use `node tools/expand.cjs examples/postgresql/schema.dbapi.yaml` from the package root before reading the shorthand with a standard JSON Pointer tool. The key’s validation link still resolves to `#/tables/Orders/constraints/orders_pk` in the canonical output.

## Detailed schema examples

These standalone documents match the [complete examples in the specification](../SPEC.md#complete-examples). They use different schemas from the Orders workflow fixtures below.

| Database | What to inspect |
|---|---|
| [PostgreSQL](postgresql/schema.dbapi.yaml) | Identity sequence settings, enum order, computed tax, deferred foreign key, JSONB validation, covering index and nested path extraction. |
| [ClickHouse](clickhouse/schema.dbapi.yaml) | Partition expression, sorting and sparse primary keys, skipping index, ordered retention rules and materialized view storage. The example assumes a configured cold volume. |

## Orders workflows

Each workflow writes an order and reads it back using the named parameters described in the [specification](../SPEC.md). Start with [PostgreSQL](postgresql/orders.dbapi.yaml) for JSONB validation or compare the SQLite document with its [multi-file equivalent](split/dbapi.yaml).

Run `npm test` from the [package root](../README.md) to check references, bindings and fixtures. The execution column identifies the local engines exercised by the verifier. Other providers have fixture checks only.

| Provider | Buyer field type | Declaration | Workflow | Setup | Execution |
|---|---|---|---|---|---|
| BigQuery | `STRING` | [DBAPI](bigquery/orders.dbapi.yaml) | [Test](bigquery/workflow.yaml) | [Setup](bigquery/setup.sql) | — |
| ClickHouse | `String` | [DBAPI](clickhouse/orders.dbapi.yaml) | [Test](clickhouse/workflow.yaml) | [Setup](clickhouse/setup.sql) | — |
| DynamoDB | Undeclared | [DBAPI](dynamodb/orders.dbapi.yaml) | [Test](dynamodb/workflow.yaml) | [Setup](dynamodb/setup.yaml) | — |
| Elasticsearch | `keyword` | [DBAPI](elasticsearch/orders.dbapi.yaml) | [Test](elasticsearch/workflow.yaml) | [Setup](elasticsearch/setup.yaml) | — |
| MariaDB | `varchar(32)` | [DBAPI](mariadb/orders.dbapi.yaml) | [Test](mariadb/workflow.yaml) | [Setup](mariadb/setup.sql) | — |
| MongoDB | `string` | [DBAPI](mongodb/orders.dbapi.yaml) | [Test](mongodb/workflow.yaml) | [Setup](mongodb/setup.yaml) | — |
| MySQL | `varchar(32)` | [DBAPI](mysql/orders.dbapi.yaml) | [Test](mysql/workflow.yaml) | [Setup](mysql/setup.sql) | — |
| Oracle | `VARCHAR2(32 CHAR)` | [DBAPI](oracle/orders.dbapi.yaml) | [Test](oracle/workflow.yaml) | [Setup](oracle/setup.sql) | — |
| PostgreSQL | `text` | [DBAPI](postgresql/orders.dbapi.yaml) | [Test](postgresql/workflow.yaml) | [Setup](postgresql/setup.sql) | PGlite |
| Redis | `bytes` | [DBAPI](redis/orders.dbapi.yaml) | [Test](redis/workflow.yaml) | [Setup](redis/setup.yaml) | — |
| SQLite | `TEXT` | [DBAPI](sqlite/orders.dbapi.yaml) | [Test](sqlite/workflow.yaml) | [Setup](sqlite/setup.sql) | SQLite |
| SQL Server | `varchar(32)` | [DBAPI](sqlserver/orders.dbapi.yaml) | [Test](sqlserver/workflow.yaml) | [Setup](sqlserver/setup.sql) | — |
| Supabase | `text` | [DBAPI](supabase/orders.dbapi.yaml) | [Test](supabase/workflow.yaml) | [Setup](supabase/setup.sql) | PGlite (SQL only) |

## Reading the declarations

- SQL tables specify physical column order through global pointers. BigQuery declares an informational primary key. ClickHouse uses a sorting key. Both lookups allow multiple rows.
- DynamoDB declares only the key in `AttributeDefinitions`. The string encoding of buyer and state belongs to the application. Redis also describes an application contract over stored bytes.
- MongoDB keeps its BSON validator in a native fragment. Elasticsearch preserves the index mapping. Operation schemas independently validate the values the workflow sends and receives.
- Supabase enables row security. The local workflow uses the table owner and does not exercise hosted user policies.

Run `npm run build:examples` from the package root to regenerate the Orders bundles from the archived fixtures and the detailed schemas from the specification.

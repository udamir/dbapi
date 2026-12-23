# DBAPI 0.1 examples

Each profile describes one application. Check the linked engine reference for version requirements and deployment prerequisites. The [specification](../spec/SPEC.md) defines how to interpret the declarations.

The [split SQLite example](split/dbapi.yaml) keeps each table and operation in its own YAML or JSON file, loaded with `include` and `$ref`. Keep the directory structure intact to resolve the directives and references to [shared schemas](split/shared.yaml).

## Detailed schema examples

| Database | Application | Engine reference |
|---|---|---|
| [PostgreSQL 17](postgresql/schema.dbapi.yaml) | Sales ledger with identities, deferred customer references, JSONB, stored tax, covering indexes and receipt lookup through an invoker view. | [Reference](https://www.postgresql.org/docs/17/sql-commands.html) |
| [ClickHouse](clickhouse/schema.dbapi.yaml) | MergeTree events, a skipping index, two lifecycle rules and incremental totals. Requires the hot_cold storage policy. | [Reference](https://clickhouse.com/docs/sql-reference/statements/create) |
| [MongoDB](mongodb/schema.dbapi.yaml) | Product documents with a BSON validator, unique SKU index, text lookup and an active products view. | [Reference](https://www.mongodb.com/docs/manual/reference/command/) |
| [Redis](redis/schema.dbapi.yaml) | An approved cart key template with UTF-8 fields and explicit refresh of a 30-minute expiry. | [Reference](https://redis.io/docs/latest/commands/) |
| [SQLite](sqlite/schema.dbapi.yaml) | STRICT storage and a partial index for unpaid orders. | [Reference](https://www.sqlite.org/lang.html) |
| [MySQL 8.4](mysql/schema.dbapi.yaml) | InnoDB tables with an ordered composite customer reference. | [Reference](https://dev.mysql.com/doc/refman/8.4/en/sql-data-definition-statements.html) |
| [MariaDB](mariadb/schema.dbapi.yaml) | InnoDB order ledger with a buyer index and a paid orders view. | [Reference](https://mariadb.com/docs/server/reference/sql-structure/sequences/create-sequence) |
| [Microsoft SQL Server](sqlserver/schema.dbapi.yaml) | Covering index and an independent clustered columnstore archive. | [Reference](https://learn.microsoft.com/en-us/sql/t-sql/statements/statements?view=sql-server-ver17) |
| [Oracle Database 21c](oracle/schema.dbapi.yaml) | Sales tables, a read view and an Oracle synonym for that view. | [Reference](https://docs.oracle.com/en/database/oracle/oracle-database/21/sqlrf/toc.htm) |
| [IBM Db2 LUW](db2/schema.dbapi.yaml) | Db2 LUW sales ledger with a named check, composite reference and view. | [Reference](https://www.ibm.com/docs/en/db2/11.5.x?topic=elements-identifiers) |
| [DuckDB](duckdb/schema.dbapi.yaml) | Analytical ledger and a reusable scalar macro for net amounts. | [Reference](https://duckdb.org/docs/sql/statements/create_macro) |
| [H2](h2/schema.dbapi.yaml) | H2 order tables and an independent sequence for receipt numbers. | [Reference](https://h2database.com/html/commands.html) |
| [Microsoft Access](access/schema.dbapi.yaml) | Access orders and a stored SELECT query with a positional lookup. | [Reference](https://learn.microsoft.com/en-us/office/client-developer/access/desktop-database-reference/data-definition-language) |
| [CockroachDB](cockroachdb/schema.dbapi.yaml) | Tenant-scoped orders with a covering secondary index and a view. | [Reference](https://www.cockroachlabs.com/docs/stable/sql-statements) |
| [Supabase](supabase/schema.dbapi.yaml) | Sales schema with an authenticated read policy on orders. Requires Supabase auth.uid() and the authenticated role. | [Reference](https://supabase.com/docs/guides/api) |
| [BigQuery](bigquery/schema.dbapi.yaml) | Clustered orders in an existing sales dataset. BigQuery primary keys are informational. | [Reference](https://cloud.google.com/bigquery/docs/reference/standard-sql/data-definition-language) |
| [Snowflake](snowflake/schema.dbapi.yaml) | Standard tables with informational key declarations and a clustering key. | [Reference](https://docs.snowflake.com/en/sql-reference/sql-ddl-summary) |
| [Databricks SQL](databricks/schema.dbapi.yaml) | Delta tables and a paid orders view in an existing catalog schema. | [Reference](https://docs.databricks.com/aws/en/sql/language-manual/) |
| [Amazon Redshift](redshift/schema.dbapi.yaml) | Distributed order ledger. The primary key is informational and upstream ingestion must guarantee uniqueness. | [Reference](https://docs.aws.amazon.com/redshift/latest/dg/c_SQL_commands.html) |
| [Valkey](valkey/schema.dbapi.yaml) | An approved cart key template with UTF-8 fields and explicit refresh of a 30-minute expiry. | [Reference](https://valkey.io/commands/) |
| [Amazon DynamoDB](dynamodb/schema.dbapi.yaml) | On-demand order table with a tenant partition key, numeric order sort key and sparse buyer index. | [Reference](https://docs.aws.amazon.com/amazondynamodb/latest/APIReference/API_CreateTable.html) |
| [Cloud Firestore](firestore/schema.dbapi.yaml) | Orders in an existing Firestore project. The explicit composite index supports customer history. Field types describe the client contract. | [Reference](https://firebase.google.com/docs/firestore/data-model) |
| [Firebase Realtime Database](firebase/schema.dbapi.yaml) | Realtime Database orders keyed by push ID. Native rules require a matching authenticated owner and index the owner attribute. | [Reference](https://firebase.google.com/docs/database/security/core-syntax) |
| [Azure Cosmos DB for NoSQL](cosmosdb/schema.dbapi.yaml) | Order container with a tenant partition path, unique per-tenant reference and automatic item expiry. | [Reference](https://learn.microsoft.com/en-us/azure/cosmos-db/resource-model) |
| [PocketBase](pocketbase/schema.dbapi.yaml) | Base collection with text and number fields, authenticated read access and a unique SKU index. | [Reference](https://pocketbase.io/docs/collections/) |
| [Couchbase](couchbase/schema.dbapi.yaml) | Products in an existing bucket and scope with a SQL++ secondary index and parameterized lookup. | [Reference](https://docs.couchbase.com/server/current/n1ql/n1ql-language-reference/index.html) |
| [CouchDB](couchdb/schema.dbapi.yaml) | Orders database with a Mango index and a JavaScript design document for totals by buyer. | [Reference](https://docs.couchdb.org/en/stable/ddocs/ddocs.html) |
| [Apache Cassandra](cassandra/schema.dbapi.yaml) | Daily events with a composite partition, descending clustering time and provider-side default TTL. Requires the sales keyspace. | [Reference](https://cassandra.apache.org/doc/latest/cassandra/developing/cql/ddl.html) |
| [Apache HBase](hbase/schema.dbapi.yaml) | Order row keys and two versioned column families. The API reads one row and clears only the note qualifier in an isolated fixture. | [Reference](https://hbase.apache.org/book.html) |
| [Neo4j](neo4j/schema.dbapi.yaml) | An order graph with a directed purchase edge and label-specific uniqueness constraints. Labels describe an open model. | [Reference](https://neo4j.com/docs/cypher-manual/current/schema/) |
| [Datomic](datomic/schema.dbapi.yaml) | Native attribute schema transactions and a Datalog lookup using an identity attribute. | [Reference](https://docs.datomic.com/schema/schema-reference.html) |
| [Elasticsearch](elasticsearch/schema.dbapi.yaml) | Strict product mapping, settings, a search alias and a typed HTTP search request. | [Reference](https://www.elastic.co/docs/api/doc/elasticsearch/operation/operation-indices-create) |
| [OpenSearch](opensearch/schema.dbapi.yaml) | Strict product mapping, settings, a search alias and a typed HTTP search request. | [Reference](https://docs.opensearch.org/latest/api-reference/index-apis/create-index/) |
| [Qdrant](qdrant/schema.dbapi.yaml) | Three-dimensional demonstration embeddings, a named cosine vector and a keyword payload filter. | [Reference](https://qdrant.tech/documentation/concepts/collections/) |
| [Milvus](milvus/schema.dbapi.yaml) | Fixed Milvus fields, explicit identifier, float embeddings and an HNSW index with cosine distance. | [Reference](https://milvus.io/docs/schema.md) |
| [InfluxDB 3 Core](influxdb/schema.dbapi.yaml) | InfluxDB 3 Core sensor readings with a site tag and two independent fields. The point command is a fixed fixture. | [Reference](https://docs.influxdata.com/influxdb3/core/admin/databases/) |
| [TimescaleDB](timescaledb/schema.dbapi.yaml) | Sensor series with a descending timestamp index, a one-day range dimension and an interval rollup. Requires installed TimescaleDB with by_range support. | [Reference](https://docs.timescale.com/use-timescale/latest/hypertables/) |

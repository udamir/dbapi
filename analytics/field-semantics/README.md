# Can required and nullable replace presence?

[Workbook](../../compatibility/DBAPI-required-nullable.xlsx) · [37 cases](matrix.json) · [Local probes](probe.cjs)

**Yes for simple stored fields, provided the old omission behavior is preserved separately.** Use required for existence in a stored logical record and nullable for an explicitly stored null. Both flags default to false. SQL column existence follows from the fixed row structure and does not change the default for required. Preserve unknown metadata as unknown. Do not equate omission of the flag on an open document with a database guarantee.

The previous presence.missing field conflated storage and input. For example, missing = default does not mean required = false. Old missing = reject can describe a particular writer. It cannot prove that all stored records contain the member. Preserve the old write behavior when converting documents, and flag unresolved mappings. Keep JSON Schema syntax in components and request schemas.

| Decision | Count | Interpretation |
|---|---:|---|
| Storage fits | 27 | Two flags describe presence and nullability in the named projection. |
| Storage partial | 10 | Add conditional schema, cardinality, projection or version semantics. The old presence object also lacks those facts. |
| Create conditional / explicit | 20 / 17 | Conditional generation needs defaults, generation mode, writability and provider rules. Otherwise require an operation binding. |
| Update conditional / explicit | 17 / 20 | Only infer ordinary assignments after confirming the writable fields and the operation mode. Define replacement, deletion, merge and targeting separately. |

Each rating describes one reviewed case per database. Conditional is a candidate for inference after validating supporting evidence. Explicit requires a declared operation or adapter binding. Neither rating authorizes automatically exposing actions.

## Suggested declaration

```yaml
tables:
  Orders:
    properties:
      id: { type: integer, identity: always }
      label: { type: string }
      state: { type: string, default: { literal: new } }
      memo: { type: string, nullable: true, default: { literal: initial } }
operations:
  createOrder:
    inputs:
      type: object
      additionalProperties: false
      required: [label]
      properties:
        label: {type: string}
        state: {type: string}
        memo: {type: [string, "null"]}
  patchOrder:
    inputs:
      type: object
      additionalProperties: false
      required: [id]
      minProperties: 2
      properties:
        id: {type: integer}
        label: {type: string}
        state: {type: string}
        memo: {type: [string, "null"]}
```

This input fragment assumes id selects the row and patch assigns only supplied properties. An empty change set fails validation. Bind the commands before enabling either operation. The input required list applies to the request object. For an optional document member that can never store null, write `nickname: {type: string}` in DBAPI properties. In JSON Schema omit nickname from its parent's required array and use type string.

## Examples and evidence

[PostgreSQL INSERT](https://www.postgresql.org/docs/17/sql-insert.html) and [SQLite CREATE TABLE](https://www.sqlite.org/lang_createtable.html) were checked with embedded PostgreSQL 17.5 and SQLite 3.54.1. Both stored the default for an omitted field, rejected an explicit null for a non-null field and preserved an unassigned memo on update. SQLite generated an INTEGER PRIMARY KEY from an explicit null. PostgreSQL rejected an explicit null for GENERATED ALWAYS AS IDENTITY with SQLSTATE 428C9. JSONB null, SQL NULL and a missing JSON member were also checked. Run `node probe.cjs` with Node 24+ and @electric-sql/pglite 0.3.14 available.

The other rows use documentation and design analysis. The linked vendor pages are starting points for each case. Test the actual version, settings and write API before enabling generation.

| Database | Stored | Create | Update | Example or exception |
|---|---|---|---|---|
| [PostgreSQL 17](https://www.postgresql.org/docs/17/sql-insert.html) | Fit | Conditional | Conditional | Omit payload to obtain its default. Bind SQL NULL and expect rejection for NOT NULL. |
| [ClickHouse](https://clickhouse.com/docs/sql-reference/statements/insert-into) | Fit | Conditional | Conditional | Omit a string, then send NULL under the pinned settings. |
| [MongoDB](https://www.mongodb.com/docs/manual/reference/operator/update/unset/) | Partial | Conditional | Explicit | Compare $exists after $set and $unset on an optional field. |
| [Redis](https://redis.io/docs/latest/commands/hset/) | Fit | Explicit | Explicit | Compare HGET after writing empty bytes and after HDEL. |
| [SQLite](https://www.sqlite.org/lang_createtable.html) | Fit | Conditional | Conditional | Compare explicit NULL for INTEGER PRIMARY KEY and ordinary TEXT PRIMARY KEY. |
| [MySQL 8.4](https://dev.mysql.com/doc/refman/8.4/en/data-type-defaults.html) | Fit | Conditional | Conditional | Omit a NOT NULL integer with no default under both modes. |
| [MariaDB](https://mariadb.com/docs/server/reference/data-types/null-values) | Fit | Conditional | Conditional | Compare a NULL auto-increment input with NULL for an ordinary non-null field. |
| [Microsoft SQL Server](https://learn.microsoft.com/en-us/sql/t-sql/statements/insert-transact-sql) | Fit | Conditional | Conditional | Verify a new rowversion after updating another column. |
| [Oracle Database 21c](https://docs.oracle.com/en/database/oracle/oracle-database/21/sqlrf/Nulls.html) | Fit | Conditional | Conditional | Compare empty text and NULL in a NOT NULL column. |
| [IBM Db2 LUW](https://www.ibm.com/docs/en/db2/11.5.x?topic=statements-insert) | Fit | Conditional | Conditional | Compare an omitted identity with a user-supplied identity. |
| [DuckDB](https://duckdb.org/docs/stable/sql/statements/insert) | Fit | Conditional | Conditional | Insert a projection missing a column with DEFAULT 7. |
| [H2](https://h2database.com/html/grammar.html) | Fit | Conditional | Conditional | Compare omitted and null inputs for a default-on-null column. |
| [Microsoft Access](https://learn.microsoft.com/en-us/office/client-developer/access/desktop-database-reference/field2-allowzerolength-property-dao) | Fit | Conditional | Conditional | Compare Null and a zero-length string on required text. |
| [CockroachDB](https://www.cockroachlabs.com/docs/stable/insert) | Fit | Conditional | Conditional | Omit a generated ID and read the returned key. |
| [Supabase](https://docs.postgrest.org/en/stable/references/api/preferences.html) | Fit | Explicit | Explicit | Compare two rows in a bulk request with a missing defaulted field, with and without the preference. |
| [BigQuery](https://cloud.google.com/bigquery/docs/default-values) | Partial | Conditional | Conditional | Write an empty repeated field and compare with a missing input. |
| [Snowflake](https://docs.snowflake.com/en/user-guide/semistructured-considerations) | Partial | Conditional | Conditional | Compare SQL NULL with PARSE_JSON('null') and a missing object member. |
| [Databricks SQL](https://docs.databricks.com/aws/en/sql/language-manual/sql-ref-syntax-dml-insert-into) | Fit | Conditional | Conditional | Compare an omitted defaulted column with an explicit NULL. |
| [Amazon Redshift](https://docs.aws.amazon.com/redshift/latest/dg/r_INSERT_30.html) | Fit | Conditional | Conditional | Omit an identity and compare with an explicitly supplied value. |
| [Valkey](https://valkey.io/commands/hset/) | Fit | Explicit | Explicit | Compare absent, empty and literal text null. |
| [Amazon DynamoDB](https://docs.aws.amazon.com/amazondynamodb/latest/developerguide/Expressions.UpdateExpressions.html) | Fit | Explicit | Explicit | Compare attribute_exists after REMOVE and SET to the NULL type. |
| [Cloud Firestore](https://firebase.google.com/docs/firestore/manage-data/add-data) | Fit | Explicit | Explicit | Compare a dotted-path patch with replacing the parent map. |
| [Firebase Realtime Database](https://firebase.google.com/docs/database/web/read-and-write) | Fit | Explicit | Explicit | Write null at a child path and check that it no longer exists. |
| [Azure Cosmos DB for NoSQL](https://learn.microsoft.com/en-us/azure/cosmos-db/partial-document-update) | Fit | Explicit | Explicit | Compare setting a property to null and removing it. |
| [PocketBase](https://pocketbase.io/docs/collections/) | Partial | Conditional | Explicit | Compare absent, empty and nonempty required text. |
| [Couchbase](https://docs.couchbase.com/server/current/n1ql/n1ql-language-reference/datatypes.html) | Fit | Explicit | Explicit | Compare IS MISSING with IS NULL after modifying a path. |
| [CouchDB](https://docs.couchdb.org/en/stable/api/document/common.html) | Fit | Explicit | Explicit | Submit the old revision twice and check for conflict. Omit a previous field. |
| [Apache Cassandra](https://cassandra.apache.org/doc/latest/cassandra/developing/cql/dml.html) | Partial | Explicit | Explicit | Compare a bound null with UNSET against an existing non-key value. |
| [Apache HBase](https://hbase.apache.org/book.html) | Partial | Explicit | Explicit | Write two versions and compare deleting one version with deleting all. |
| [Neo4j](https://neo4j.com/docs/cypher-manual/current/clauses/set/) | Fit | Explicit | Explicit | Set one property to null and inspect keys(p). |
| [Datomic](https://docs.datomic.com/transactions/transaction-data-reference.html) | Partial | Explicit | Explicit | Assert two values then retract one and query the remainder. |
| [Elasticsearch](https://www.elastic.co/docs/reference/elasticsearch/mapping-reference/null-value) | Partial | Explicit | Explicit | Compare _source and a term query for the configured null substitute. |
| [OpenSearch](https://docs.opensearch.org/latest/mappings/mapping-parameters/null-value/) | Partial | Explicit | Explicit | Compare source null with an absent property under null_value. |
| [Qdrant](https://qdrant.tech/documentation/concepts/payload/) | Fit | Explicit | Explicit | Change one property and compare preservation of an unrelated property. |
| [Milvus](https://milvus.io/docs/nullable-and-default.md) | Fit | Conditional | Explicit | Compare a full upsert with merge mode where supported. |
| [InfluxDB 3 Core](https://docs.influxdata.com/influxdb3/core/reference/line-protocol/) | Partial | Explicit | Explicit | Send a second point with the same tags and timestamp but a new field. |
| [TimescaleDB](https://docs.timescale.com/use-timescale/latest/write-data/upsert/) | Fit | Conditional | Conditional | Try updating an ordinary value and then changing its time across chunks. |

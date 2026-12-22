# DBAPI 0.1 compatibility by scope

[Specification](../SPEC.md#discovery-from-approved-declarations) · [Decision examples](architecture-c-options.html) · [Compatibility workbook](DBAPI-0.1.0-compatibility.xlsx)

This view assigns the existing tests to the scope they check. The [48-case retest](discovery-48.html) updates 18 grades. The other 30 require evidence outside the original input. The percentages estimate design fit for applicable cells. They do not measure verified converters or live deployments.

| Scope | Stage | Applicable pairs | Failed pairs | Weighted fit |
|---|---|---:|---:|---:|
| Schema | Representation | 3,738 | 0 | 100.00% |
| Schema | Discovery | 3,738 | 30 | 99.30% |
| Schema | Generation | 3,064 | 0 | 100.00% |
| API | Representation | 577 | 0 | 100.00% |
| API | Discovery | 466 | 431 | 7.73% |
| API | Generation | 31 | 0 | 100.00% |
| Deployment | Representation | 38 | 0 | 100.00% |
| Deployment | Discovery | 38 | 38 | 0.00% |
| Deployment | Generation | 38 | 13 | 90.65% |

## Reading the results

- Each applicable provider contributes its passing fraction weighted by its project share. PostgreSQL has 60% of the overall allocation. The calculation renormalizes over applicable providers in each scope and stage. NA contributes no weight.
- Schema covers physical definitions. API covers the baseline contract paths and key patterns, including their declared expiry policies. An observed TTL remains a diagnostic. Snapshot-only discovery cannot recover missing API intent.
- Deployment is a focused set of exceptional cases. It includes external registrations (W12), existing enforcement (G17 and W16) and provider write semantics (W17). The applicable sample is intentionally difficult. A generation fit here describes a representable binding, never proof of a running installation. No live deployment success rate is available.
- All 13 historical generation failures remain visible in Deployment. Physical DDL alone cannot demonstrate write behavior or universal enforcement. Moving these tests changes denominators and resolves zero implementation failures.
- G19 contributes 37 representation and 37 discovery cells to the baseline only. W01 contributes 74 discovery cells outside the three discovery scopes. The exporter supplies the output format, and optional release metadata is checked only when supplied. Neither exclusion adds a pass. Representation of dbapi and info remains in API.
- Review all 21 adopted decisions, including W01, in the linked examples. Acceptance of a rule does not establish independent recovery. Keep evidence-assisted and database-only results separate. The retest includes assisted controls for the 48 original schema gaps. It does not measure assisted fit across every database feature.

## Failed checks by requirement

| Scope | Finding | Representation | Discovery | Generation |
|---|---|---:|---:|---:|
| Schema | [G05](architecture-c-options.md#g05) | 0 | 12 | 0 |
| Schema | [G09](architecture-c-options.md#g09) | 0 | 4 | 0 |
| Schema | [W15](architecture-c-options.md#w15) | 0 | 14 | 0 |
| API | [W02](architecture-c-options.md#w02) | 0 | 22 | 0 |
| API | [W03](architecture-c-options.md#w03) | 0 | 74 | 0 |
| API | [W04](architecture-c-options.md#w04) | 0 | 32 | 0 |
| API | [W05](architecture-c-options.md#w05) | 0 | 81 | 0 |
| API | [W06](architecture-c-options.md#w06) | 0 | 37 | 0 |
| API | [W07](architecture-c-options.md#w07) | 0 | 37 | 0 |
| API | [W08](architecture-c-options.md#w08) | 0 | 74 | 0 |
| API | [W09](architecture-c-options.md#w09) | 0 | 22 | 0 |
| API | [W10](architecture-c-options.md#w10) | 0 | 20 | 0 |
| API | [W11](architecture-c-options.md#w11) | 0 | 20 | 0 |
| API | [W13](architecture-c-options.md#w13) | 0 | 10 | 0 |
| API | [W14](architecture-c-options.md#w14) | 0 | 2 | 0 |
| Deployment | [G17](architecture-c-options.md#g17) | 0 | 5 | 5 |
| Deployment | [W12](architecture-c-options.md#w12) | 0 | 19 | 0 |
| Deployment | [W16](architecture-c-options.md#w16) | 0 | 11 | 5 |
| Deployment | [W17](architecture-c-options.md#w17a) | 0 | 3 | 3 |
| Metadata | [W01](architecture-c-options.md#w01) | 0 | 74 | 0 |
| Caller | [G19](gap-examples.md#g19) | 37 | 37 | 0 |

## Provider breakdown

Each entry shows failed / applicable tests. A dash means no applicable test.

### Schema

| Provider | Representation | Discovery | Generation |
|---|---:|---:|---:|
| PostgreSQL 17 | 0 / 302 | 2 / 302 | 0 / 268 |
| ClickHouse | 0 / 122 | 0 / 122 | 0 / 101 |
| MongoDB | 0 / 71 | 0 / 71 | 0 / 55 |
| Redis | 0 / 27 | 0 / 27 | 0 / 18 |
| SQLite | 0 / 102 | 1 / 102 | 0 / 85 |
| MySQL 8.4 | 0 / 129 | 1 / 129 | 0 / 108 |
| MariaDB | 0 / 138 | 1 / 138 | 0 / 115 |
| Microsoft SQL Server | 0 / 199 | 0 / 199 | 0 / 167 |
| Oracle Database 21c | 0 / 188 | 0 / 188 | 0 / 160 |
| IBM Db2 LUW | 0 / 169 | 1 / 169 | 0 / 144 |
| DuckDB | 0 / 110 | 1 / 110 | 0 / 89 |
| H2 | 0 / 134 | 1 / 134 | 0 / 110 |
| Microsoft Access | 0 / 84 | 1 / 84 | 0 / 69 |
| CockroachDB | 0 / 176 | 1 / 176 | 0 / 151 |
| Supabase | 0 / 302 | 2 / 302 | 0 / 268 |
| BigQuery | 0 / 122 | 0 / 122 | 0 / 100 |
| Snowflake | 0 / 149 | 1 / 149 | 0 / 124 |
| Databricks SQL | 0 / 128 | 0 / 128 | 0 / 106 |
| Amazon Redshift | 0 / 113 | 1 / 113 | 0 / 93 |
| Valkey | 0 / 27 | 0 / 27 | 0 / 18 |
| Amazon DynamoDB | 0 / 50 | 2 / 50 | 0 / 34 |
| Cloud Firestore | 0 / 37 | 2 / 37 | 0 / 23 |
| Firebase Realtime Database | 0 / 13 | 0 / 13 | 0 / 7 |
| Azure Cosmos DB for NoSQL | 0 / 59 | 2 / 59 | 0 / 42 |
| PocketBase | 0 / 40 | 0 / 40 | 0 / 28 |
| Couchbase | 0 / 51 | 2 / 51 | 0 / 35 |
| CouchDB | 0 / 48 | 2 / 48 | 0 / 33 |
| Apache Cassandra | 0 / 83 | 0 / 83 | 0 / 65 |
| Apache HBase | 0 / 31 | 1 / 31 | 0 / 20 |
| Neo4j | 0 / 47 | 0 / 47 | 0 / 34 |
| Datomic | 0 / 17 | 0 / 17 | 0 / 10 |
| Elasticsearch | 0 / 32 | 0 / 32 | 0 / 22 |
| OpenSearch | 0 / 33 | 0 / 33 | 0 / 23 |
| Qdrant | 0 / 28 | 2 / 28 | 0 / 17 |
| Milvus | 0 / 45 | 0 / 45 | 0 / 33 |
| InfluxDB 3 Core | 0 / 22 | 1 / 22 | 0 / 14 |
| TimescaleDB | 0 / 310 | 2 / 310 | 0 / 275 |

### API

| Provider | Representation | Discovery | Generation |
|---|---:|---:|---:|
| PostgreSQL 17 | 0 / 17 | 13 / 14 | 0 / 1 |
| ClickHouse | 0 / 17 | 13 / 14 | 0 / 1 |
| MongoDB | 0 / 15 | 11 / 12 | 0 / 1 |
| Redis | 0 / 24 | 15 / 21 | 0 / 4 |
| SQLite | 0 / 17 | 13 / 14 | 0 / 1 |
| MySQL 8.4 | 0 / 17 | 13 / 14 | 0 / 1 |
| MariaDB | 0 / 17 | 13 / 14 | 0 / 1 |
| Microsoft SQL Server | 0 / 17 | 13 / 14 | 0 / 1 |
| Oracle Database 21c | 0 / 17 | 13 / 14 | 0 / 1 |
| IBM Db2 LUW | 0 / 17 | 13 / 14 | 0 / 1 |
| DuckDB | 0 / 17 | 13 / 14 | 0 / 1 |
| H2 | 0 / 17 | 13 / 14 | 0 / 1 |
| Microsoft Access | 0 / 15 | 12 / 12 | — |
| CockroachDB | 0 / 17 | 13 / 14 | 0 / 1 |
| Supabase | 0 / 17 | 13 / 14 | 0 / 1 |
| BigQuery | 0 / 16 | 12 / 13 | 0 / 1 |
| Snowflake | 0 / 17 | 13 / 14 | 0 / 1 |
| Databricks SQL | 0 / 17 | 13 / 14 | 0 / 1 |
| Amazon Redshift | 0 / 16 | 12 / 13 | 0 / 1 |
| Valkey | 0 / 24 | 15 / 21 | 0 / 4 |
| Amazon DynamoDB | 0 / 16 | 13 / 13 | — |
| Cloud Firestore | 0 / 14 | 10 / 11 | 0 / 1 |
| Firebase Realtime Database | 0 / 11 | 8 / 8 | — |
| Azure Cosmos DB for NoSQL | 0 / 14 | 11 / 11 | — |
| PocketBase | 0 / 13 | 9 / 10 | 0 / 1 |
| Couchbase | 0 / 14 | 10 / 11 | 0 / 1 |
| CouchDB | 0 / 14 | 10 / 11 | 0 / 1 |
| Apache Cassandra | 0 / 15 | 12 / 12 | — |
| Apache HBase | 0 / 15 | 12 / 12 | — |
| Neo4j | 0 / 11 | 8 / 8 | — |
| Datomic | 0 / 11 | 8 / 8 | — |
| Elasticsearch | 0 / 11 | 8 / 8 | — |
| OpenSearch | 0 / 11 | 8 / 8 | — |
| Qdrant | 0 / 14 | 11 / 11 | — |
| Milvus | 0 / 14 | 10 / 11 | 0 / 1 |
| InfluxDB 3 Core | 0 / 14 | 11 / 11 | — |
| TimescaleDB | 0 / 17 | 13 / 14 | 0 / 1 |

### Deployment

| Provider | Representation | Discovery | Generation |
|---|---:|---:|---:|
| PostgreSQL 17 | — | — | — |
| ClickHouse | — | — | — |
| MongoDB | 0 / 1 | 1 / 1 | 0 / 1 |
| Redis | 0 / 1 | 1 / 1 | 0 / 1 |
| SQLite | 0 / 3 | 3 / 3 | 0 / 3 |
| MySQL 8.4 | — | — | — |
| MariaDB | — | — | — |
| Microsoft SQL Server | 0 / 2 | 2 / 2 | 0 / 2 |
| Oracle Database 21c | — | — | — |
| IBM Db2 LUW | — | — | — |
| DuckDB | 0 / 2 | 2 / 2 | 0 / 2 |
| H2 | 0 / 3 | 3 / 3 | 0 / 3 |
| Microsoft Access | — | — | — |
| CockroachDB | — | — | — |
| Supabase | — | — | — |
| BigQuery | — | — | — |
| Snowflake | — | — | — |
| Databricks SQL | — | — | — |
| Amazon Redshift | — | — | — |
| Valkey | 0 / 1 | 1 / 1 | 0 / 1 |
| Amazon DynamoDB | 0 / 3 | 3 / 3 | 2 / 3 |
| Cloud Firestore | — | — | — |
| Firebase Realtime Database | — | — | — |
| Azure Cosmos DB for NoSQL | 0 / 3 | 3 / 3 | 2 / 3 |
| PocketBase | — | — | — |
| Couchbase | — | — | — |
| CouchDB | — | — | — |
| Apache Cassandra | 0 / 6 | 6 / 6 | 3 / 6 |
| Apache HBase | 0 / 4 | 4 / 4 | 3 / 4 |
| Neo4j | 0 / 3 | 3 / 3 | 0 / 3 |
| Datomic | 0 / 2 | 2 / 2 | 0 / 2 |
| Elasticsearch | — | — | — |
| OpenSearch | — | — | — |
| Qdrant | 0 / 3 | 3 / 3 | 2 / 3 |
| Milvus | — | — | — |
| InfluxDB 3 Core | 0 / 1 | 1 / 1 | 1 / 1 |
| TimescaleDB | — | — | — |

Run `python3 compatibility/scopes.py --check` to verify this file against the workbook. Regenerate with `python3 compatibility/scopes.py`.

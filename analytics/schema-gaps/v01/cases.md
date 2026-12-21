# DBAPI 0.1.0 case review

[Audit](README.md) · [Test criteria and sources](cases.json)

Paths show suggested placement or the original audit subject. Group names are provider examples. Regression tested refers to bounded local checks in check.cjs and tools/regression01.cjs. Control retains its original classification.

| ID | Provider | Risk | Case | Status | Path or subject | Finding |
|---|---|---|---|---|---|---|
C01 | PostgreSQL 17 | High | Inherited versus explicit nullability | Inline DSL | `tables.*.extension` | Changing a domain can unexpectedly relax or retain a column restriction.
C02 | ClickHouse | High | Append versus replace on refresh | Inline DSL | `materializedViews.*.extension` | Repeated refreshes can silently duplicate or replace historical output.
C03 | MongoDB | Control | Ordered compound indexes | Control | `collections.*.indexes.*.keys` | Keep the key array ordered
C04 | Redis | High | Search index spanning key patterns | Regression tested | `extensions.searchIndexes.*` | Standalone index accepts multiple dependencies
C05 | SQLite | High | Nullable primary key on a rowid table | Regression tested | `tables.*.properties.*.constraints.*` | Nullable TEXT rowid key accepted. STRICT and WITHOUT ROWID remain guarded
C06 | MySQL 8.4 | High | Invisible column changes SELECT star | Inline DSL | `tables.*.properties.*.extension` | Wildcard reads can expose a previously hidden column.
C07 | MariaDB | High | System-versioned history | Temporal | `tables.*.temporal` | Shared temporal mode available
C08 | Microsoft SQL Server | High | Temporal history table binding | Temporal | `tables.*.temporal` | Period and history links validated structurally
C09 | Oracle Database 21c | High | Public synonym through a database link | Root entity | `extensions.synonyms.*` | Resolution under a different scope can silently read a different object.
C10 | IBM Db2 LUW | Critical | Mask definition and activation | Root entity | `extensions.columnMasks.*` | Target the property and capture activation separately
C11 | DuckDB | Moderate | Table macro expansion | Root entity | `extensions.tableMacros.*` | An unsupported macro prevents reconstruction of dependent queries.
C12 | H2 | Moderate | Java alias with a classpath dependency | Root entity | `extensions.aliases.*` | Verify external class availability
C13 | Microsoft Access | High | Omitting nulls from an index | Inline DSL | `tables.*.indexes.*.extension` | Confusing excluded null rows with prohibited nulls changes valid writes.
C14 | CockroachDB | High | Regional rows and generated locality | Inline DSL | `tables.*.extension` | Locality and generated partitions may drift across regions.
C15 | Supabase | Critical | Exposed schema versus SQL grants | Root entity | `extensions.apiExposures.*` | Service configuration must be supplied
C16 | BigQuery | Control | Informational primary key | Control | `constraints.*.validation` | Check informational mode and enforcement
C17 | Snowflake | High | Downstream-driven dynamic tables | Root entity | `extensions.dynamicTables.*` | A fabricated clock changes refresh dependencies and staleness.
C18 | Databricks SQL | Control | Explicit values for identity columns | Control | `properties.*.generation` | Use identity mode
C19 | Amazon Redshift | High | Late-bound view with a missing target | Inline DSL | `views.*.extension` | A valid late-bound view can be rejected or its dependency can disappear from review.
C20 | Valkey | High | Library owns multiple functions | Root entity | `extensions.functionLibraries.*` | Replacing one function can remove sibling registrations.
C21 | Amazon DynamoDB | Moderate | Non-key attributes are outside table DDL | Evidence | `collections.*.properties / serialization` | Require an external contract for non-key fields
C22 | Cloud Firestore | High | Collection group versus collection query | Inline DSL | `collections.*.indexes.*.extension` | A collection-scoped index may fail a collection-group query.
C23 | Firebase Realtime Database | Critical | Inherited rules on a JSON tree | Root entity | `extensions.rulesets.*` | Keep the whole inherited ruleset
C24 | Azure Cosmos DB for NoSQL | High | Partition-scoped uniqueness on a path | Inline DSL | `collections.*.extension` | Incorrect partition scope admits or rejects the wrong combinations.
C25 | PocketBase | Critical | Locked versus empty API rule | Inline DSL | `collections.*.extension` | Literal test passed, API behavior untested
C26 | Couchbase | High | Distinct versus all array entries | Inline DSL | `collections.*.indexes.*.extension` | Element multiplicity and membership can change.
C27 | CouchDB | High | Map and reduce in one design document | Root entity | `extensions.designDocuments.*` | Writing a single view can overwrite siblings or remove a reducer.
C28 | Apache Cassandra | Control | Composite partition and clustering keys | Control | `partitioning.terms / layout.clusterBy` | Check partition and clustering order
C29 | Apache HBase | Moderate | Dynamic column qualifiers | Evidence | `tables.*.shape / extensions` | Keep qualifier sets open
C30 | Neo4j | High | Node key versus composite uniqueness | Inline DSL | `nodeTypes.*.constraints.*.extension` | Uniqueness alone permits missing members, while per-field uniqueness rejects valid combinations.
C31 | Datomic | High | Derived composite tuple | Inline DSL | `types.*.properties.*.extension` | Reordered or writable tuple components change identity and lookup behavior.
C32 | Elasticsearch | High | First matching dynamic template wins | Inline DSL | `collections.*.extension` | Future fields may receive the wrong mapping without any change to existing fields.
C33 | OpenSearch | Critical | Alias routes reads and writes differently | Root entity | `extensions.aliases.*` | Test read filter and write routing separately
C34 | Qdrant | High | Multiple named vector spaces | Inline DSL | `collections.*.extension` | A query can use the wrong metric or reject its vector dimensions.
C35 | Milvus | Moderate | Dynamic fields in a reserved JSON container | Inline DSL | `collections.*.extension` | An omitted setting rejects extra fields or creates an invalid reserved column.
C36 | InfluxDB 3 Core | Moderate | First write determines physical order | Evidence | `tables.*.propertyOrder` | Require observed property order
C37 | TimescaleDB | High | Real-time continuous aggregates | Inline DSL | `materializedViews.*.extension` | Queries may omit recent data despite identical refresh schedules.
C38 | PostgreSQL 17 | High | Primary-key name and covering columns discarded | Regression tested | `constraints.*.name / include` | Physical key name and included fields survived replay
C39 | PostgreSQL 17 | High | Single-property checks can under-report dependencies | Regression tested | `properties.a.constraints.valid` | Parser rejects a cross-column check on one property
C40 | PostgreSQL 17 | High | Pending validation upgraded silently | Regression tested | `constraints.*.validation.state` | Pending state rejected before SQL generation
C41 | PostgreSQL 17 | Moderate | Valid field name or literal rejected | Regression tested | `properties.*.name / default` | Named column and quoted literal default reproduced
C42 | PostgreSQL 17 | Critical | Composite FK with selective SET NULL | Regression tested | `tables.*.constraints.*.deleteFields` | Only customer_id cleared. Tenant 2 preserved
C43 | PostgreSQL 17 | High | Result nullability is unknown at import | Evidence | `views.*.properties.*.nullable` | Unknown and false cannot share the same meaning
C44 | PostgreSQL 17 | Control | Security mode and policy composition | Control | `tables.*.rowSecurity / policies` | Exercise policies with separate roles
C45 | ClickHouse | Moderate | Nullability under a wrapper | Regression tested | `properties.*.type / nullable` | LowCardinality nullable wrapper accepted
C46 | ClickHouse | High | Unrecognized settings dialect still emitted | Regression tested | `tables.*.native.language` | Unknown settings language rejected
C47 | ClickHouse | High | Creation time changes materialized rows | Outside schema | `materializedViews.*.materialization` | Historical population needs independent evidence
C48 | MongoDB | High | Missing values in a unique index | Inline DSL | `collections.*.indexes.*.extension` | An ordinary unique index can reject a second missing value unexpectedly.
C49 | SQLite | Moderate | Deliberately untyped columns | Inline DSL | `tables.*.extension` | Retain untyped SQLite DDL
C50 | SQLite | Control | Conditional uniqueness | Control | `indexes.*.where` | Keep index predicate
C51 | Snowflake | High | Table kind changes enforcement | Inline DSL | `tables.*.extension` | The same PK can change from informational to enforced when recreated on a different table kind.
C52 | Databricks SQL | High | Optimizer reliance is independent of enforcement | Inline DSL | `tables.*.constraints.*.extension` | An optimizer may rely on a condition that has never been verified.

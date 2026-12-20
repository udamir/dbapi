# Migration routes by database

[Reconstruction guide](README.md) · [Machine-readable inventory](providers.json)

Each entry gives one practical starting point for the database in the Option B inventory. Runner means a migration tool has a documented execution path. Script means the project supplies ordering and a ledger. Manifest means the project archives deployed revisions and reconciles them with actual resources. These paths can coexist. Only the PostgreSQL sales fixture was executed. Links document the underlying runner or native interface. The DBAPI mappings and checks are proposed here.

## 1. PostgreSQL 17

**Runner** · [Flyway SQL](https://documentation.red-gate.com/flyway/getting-started-with-flyway/system-requirements/supported-databases-and-versions) · [Native reference](https://www.postgresql.org/docs/17/sql-commands.html)

**Inspect** pg_catalog and pg_get_*.

**Map** CREATE TYPE and ALTER TABLE → types.*.values and tables.*.properties. Attach PK indexes to constraints.

**Completeness risk** — Capture routines by input signature, RLS, sequences and extension ownership separately. Preserve operation IDs and JSONB schemas from contracts.

**Acceptance test** — Rebuild from empty, compare enum order and constraints, replay an old writer.

## 2. ClickHouse

**Runner** · [Flyway ClickHouse connector](https://documentation.red-gate.com/flyway/reference/database-driver-reference/clickhouse-database) · [Native reference](https://clickhouse.com/docs/sql-reference/statements/create)

**Inspect** SHOW CREATE and system.tables, columns, projections, data_skipping_indices.

**Map** MergeTree DDL → tables.*.layout.orderBy and options.engine. TO clauses link materializedViews to their destination.

**Completeness risk** — Pin cluster macros, dictionaries and external sources. ORDER BY cannot prove uniqueness. Distributed DDL may still be pending.

**Acceptance test** — Wait on the selected replicas and compare insert effects plus destination shape.

## 3. MongoDB

**Runner** · [Flyway MongoDB with mongosh](https://documentation.red-gate.com/flyway/reference/database-driver-reference/mongodb) · [Native reference](https://www.mongodb.com/docs/manual/reference/command/)

**Inspect** listCollections, listIndexes and separate search index API.

**Map** createCollection and collMod → collections.*.validation. Ordered key specs → indexes.*.keys.

**Completeness risk** — Dynamic updates can change data without installing a validator. Preserve the BSON dialect, warning behavior and validation scope. Undeclared fields need contracts.

**Acceptance test** — Replay a missing-field insert and inspect both storage and validation behavior.

## 4. Redis

**Script** · [Versioned RESP or Lua with an explicit ledger](https://redis.io/docs/latest/commands/ft.info/) · [Native reference](https://redis.io/docs/latest/commands/)

**Inspect** FUNCTION LIST WITHCODE and FT.INFO when Search is available.

**Map** FUNCTION LOAD → functions. FT.CREATE → independent search collection with source refs to keyPatterns.

**Completeness risk** — A key prefix and sampled hashes cannot prove the full key grammar, codecs, expiration policy or all write paths. Application metadata is required.

**Acceptance test** — Replay writes through old and new encoders and verify prefixes, TTL and search matches.

## 5. SQLite

**Runner** · [Flyway SQLite SQL](https://documentation.red-gate.com/flyway/reference/database-driver-reference/sqlite) · [Native reference](https://www.sqlite.org/lang.html)

**Inspect** sqlite_schema and PRAGMA table_xinfo, index_xinfo, foreign_key_list.

**Map** CREATE TABLE and table-copy rebuilds → final tables, constraints, indexes, views and triggers.

**Completeness risk** — Attach connection initialization and virtual table modules. An apparent drop/create may be a table rebuild. Rowid and NULL semantics need explicit checks.

**Acceptance test** — Verify triggers survived the rebuild and test an orphan on a connection with foreign keys enabled.

## 6. MySQL 8.4

**Runner** · [Flyway SQL](https://documentation.red-gate.com/flyway/getting-started-with-flyway/system-requirements/supported-databases-and-versions) · [Native reference](https://dev.mysql.com/doc/refman/8.4/en/sql-data-definition-statements.html)

**Inspect** SHOW CREATE and information_schema.

**Map** ALTER TABLE MODIFY ENUM → ordered properties.*.enum.values. Capture routine, trigger and event bodies.

**Completeness risk** — Pin sql_mode, storage engine, charset and lower_case_table_names. A parser can lose delimiter changes, definers and implicit commits.

**Acceptance test** — Compare enum order and generated expressions, then attempt an orphan and a duplicate.

## 7. MariaDB

**Runner** · [Flyway SQL](https://documentation.red-gate.com/flyway/getting-started-with-flyway/system-requirements/supported-databases-and-versions) · [Native reference](https://mariadb.com/docs/server/reference/sql-structure/sequences/create-sequence)

**Inspect** SHOW CREATE TABLE, SHOW CREATE SEQUENCE and information_schema.

**Map** CREATE SEQUENCE → sequences. System versioning → tables.*.temporal. Packages → bindings with function refs.

**Completeness risk** — Pin MariaDB version and SQL mode. History retention, package initialization and privilege context need separate evidence.

**Acceptance test** — Read a historical row across a versioning change and resolve a routine by package.

## 8. Microsoft SQL Server

**Runner** · [Flyway T-SQL or SQL project deployment](https://documentation.red-gate.com/flyway/getting-started-with-flyway/system-requirements/supported-databases-and-versions) · [Native reference](https://learn.microsoft.com/en-us/sql/t-sql/statements/statements?view=sql-server-ver17)

**Inspect** sys.objects, sys.columns, sys.sql_modules, sys.indexes and temporal metadata.

**Map** System versioning → tables.*.temporal.historyTarget. Filtered indexes → indexes.*.predicate.

**Completeness risk** — A DACPAC represents desired state. Keep pre/post scripts, variables and target state. Encrypted bodies need source. Preserve GO batch semantics.

**Acceptance test** — Compare history binding and security predicates and test the projected result as a restricted user.

## 9. Oracle Database 21c

**Runner** · [Flyway Oracle SQL and PL/SQL](https://documentation.red-gate.com/flyway/getting-started-with-flyway/system-requirements/supported-databases-and-versions) · [Native reference](https://docs.oracle.com/en/database/oracle/oracle-database/21/sqlrf/toc.htm)

**Inspect** DBMS_METADATA plus ALL_* or authorized DBA_* views.

**Map** Package spec → bindings.*.members and callable signatures. Synonyms → aliases. Edition-scoped targets retain scope.

**Completeness risk** — Pin container, current schema and edition. Wrapped PL/SQL, links and external grants need source or binding metadata. Never export credentials.

**Acceptance test** — Check invalid objects, overloads and synonym destinations after compilation.

## 10. IBM Db2 LUW

**Runner** · [Flyway Db2 LUW](https://documentation.red-gate.com/flyway/reference/database-driver-reference/db2) · [Native reference](https://www.ibm.com/docs/en/db2/11.5.x?topic=elements-identifiers)

**Inspect** SYSCAT and db2look where permitted.

**Map** Distinct types → types. Nicknames → foreignTables with server and remote targets. Materialized query tables → materializedViews.

**Completeness risk** — Pin database configuration, current path, specific routine names and federated servers. A nickname cannot describe the remote object fully.

**Acceptance test** — Validate nickname resolution and capture masks and row permissions with adequate visibility.

## 11. DuckDB

**Script** · [Ordered DuckDB SQL or community migration fork](https://github.com/kubecost/golang-migrate-duckdb) · [Native reference](https://duckdb.org/docs/sql/statements/create_macro)

**Inspect** duckdb_tables(), duckdb_views(), duckdb_functions() and information_schema.

**Map** CREATE TYPE → types. CREATE MACRO → functions with expansion metadata. ATTACH → bindings.

**Completeness risk** — Pin extension versions and attached catalogs. Recreate session macros, registered functions and file readers separately. Verify any third-party driver before adoption.

**Acceptance test** — Open a fresh connection, reattach dependencies and evaluate a macro with two input types.

## 12. H2

**Runner** · [Flyway H2 SQL](https://documentation.red-gate.com/flyway/getting-started-with-flyway/system-requirements/supported-databases-and-versions) · [Native reference](https://h2database.com/html/commands.html)

**Inspect** INFORMATION_SCHEMA and SCRIPT NODATA.

**Map** Domains, constraints and sequences → corresponding groups. Java aliases → functions with runtime bindings.

**Completeness risk** — Pin compatibility mode and classpath. Alias metadata cannot reproduce compiled Java behavior.

**Acceptance test** — Recreate an alias with the pinned classpath and check a failing domain input.

## 13. Microsoft Access

**Script** · [Ordered Access SQL with DAO or ADO](https://learn.microsoft.com/en-us/office/client-developer/access/desktop-database-reference/querydefs-collection-dao) · [Native reference](https://learn.microsoft.com/en-us/office/client-developer/access/desktop-database-reference/data-definition-language)

**Inspect** DAO TableDefs, Fields, Indexes, Relations and QueryDefs.

**Map** TableDefs → tables. Saved action queries → operations. Linked tables → foreignTables.

**Completeness risk** — Preserve ACE or Jet mode, validation expressions, linked paths and VBA dependencies. QueryDefs may mutate data. Remove secrets from connection details.

**Acceptance test** — Reopen a disposable file and check saved query parameters, links and referential rules.

## 14. CockroachDB

**Runner** · [Flyway CockroachDB SQL](https://documentation.red-gate.com/flyway/getting-started-with-flyway/system-requirements/supported-databases-and-versions) · [Native reference](https://www.cockroachlabs.com/docs/stable/sql-statements)

**Inspect** SHOW CREATE, SHOW INDEXES and information_schema.

**Map** Regional table changes → tables.*.options.locality. Computed keys and index partitions attach to owning declarations.

**Completeness risk** — Pin regions and locality settings. Wait for schema jobs and separate hidden columns and shard keys from authored fields.

**Acceptance test** — Wait for schema jobs, resolve regional addresses and compare generated columns.

## 15. Supabase

**Runner** · [Supabase CLI migrations and local reset](https://supabase.com/docs/guides/deployment/database-migrations) · [Native reference](https://supabase.com/docs/guides/api)

**Inspect** PostgreSQL catalogs plus Supabase project configuration.

**Map** SQL policies and functions → tables.*.policies and functions. Data API exposure → bindings to selected schemas.

**Completeness risk** — Pin the platform baseline, role definitions, extensions, seed policy and API configuration. Local SQL replay cannot prove hosted route visibility.

**Acceptance test** — Check database access and the API route as anonymous and authenticated users.

## 16. BigQuery

**Runner** · [Flyway BigQuery SQL](https://documentation.red-gate.com/flyway/getting-started-with-flyway/system-requirements/supported-databases-and-versions) · [Native reference](https://cloud.google.com/bigquery/docs/reference/standard-sql/data-definition-language)

**Inspect** Region-scoped INFORMATION_SCHEMA, TABLES.ddl and table API.

**Map** Dataset → scope. Nested fields → properties. NOT ENFORCED keys → informational constraints.

**Completeness risk** — Pin project and region plus external connections, IAM, authorized views and policy tags. Informational keys cannot prove row uniqueness.

**Acceptance test** — Compare nested and repeated modes, then scan for duplicate keys and nulls.

## 17. Snowflake

**Runner** · [Flyway Snowflake SQL](https://documentation.red-gate.com/flyway/reference/database-driver-reference/snowflake) · [Native reference](https://docs.snowflake.com/en/sql-reference/sql-ddl-summary)

**Inspect** GET_DDL, SHOW, DESCRIBE and information_schema.

**Map** Table class → tables.*.options.tableClass. Streams, stages and tasks → bindings with targets and effects.

**Completeness risk** — Pin role and warehouse context. Masking policies and secure definitions may be hidden. Standard and hybrid keys differ. Stream offsets are runtime state.

**Acceptance test** — Check table class and policy visibility before relying on duplicate rejection.

## 18. Databricks SQL

**Runner** · [Flyway Databricks SQL Lakehouse](https://documentation.red-gate.com/flyway/getting-started-with-flyway/system-requirements/supported-databases-and-versions) · [Native reference](https://docs.databricks.com/aws/en/sql/language-manual/)

**Inspect** Unity Catalog information_schema, SHOW CREATE TABLE and DESCRIBE DETAIL.

**Map** Catalog and schema → ordered scope. Delta properties, generated columns and constraints → table declarations.

**Completeness risk** — Separate Lakehouse from Lakebase. Pin runtime, catalog, feature flags, external locations and pipeline configuration. Notebook effects may be opaque.

**Acceptance test** — Compare Delta features and query a representative dataset with the intended grants.

## 19. Amazon Redshift

**Runner** · [Flyway Redshift SQL](https://documentation.red-gate.com/flyway/getting-started-with-flyway/system-requirements/supported-databases-and-versions) · [Native reference](https://docs.aws.amazon.com/redshift/latest/dg/c_SQL_commands.html)

**Inspect** SHOW TABLE, SVV_* views and system catalogs.

**Map** DISTKEY and SORTKEY → tables.*.layout. Spectrum objects → foreignTables. Record late binding for views.

**Completeness risk** — Pin external catalogs and permissions. Optimizer keys may be informational. Late binding can defer dependency failure until read time.

**Acceptance test** — Resolve external sources and test joins with duplicate keys and restricted access.

## 20. Valkey

**Script** · [Versioned Valkey commands and function libraries](https://valkey.io/commands/function-list/) · [Native reference](https://valkey.io/commands/)

**Inspect** FUNCTION LIST WITHCODE, command metadata and module inventory.

**Map** Loaded libraries → functions and bindings. Key templates and TTL expectations → keyPatterns from an explicit contract.

**Completeness risk** — Values are instances. A dump does not establish allowed key shapes, expiration on every write or a stable operation set.

**Acceptance test** — Reload libraries into an empty instance and assert key encoding and TTL after overwrite.

## 21. Amazon DynamoDB

**Manifest** · [CloudFormation change sets or versioned service API](https://docs.aws.amazon.com/AWSCloudFormation/latest/TemplateReference/aws-resource-dynamodb-table.html) · [Native reference](https://docs.aws.amazon.com/amazondynamodb/latest/APIReference/API_CreateTable.html)

**Inspect** DescribeTable and separate TTL, stream, policy and replica APIs.

**Map** KeySchema → keys.*.partition and sort members. GSIs and LSIs → indexes with projection and read mode.

**Completeness risk** — Retain resolved templates, account and region. AttributeDefinitions only covers key attributes. Non-key item shape and conditional write semantics are external.

**Acceptance test** — Wait for ACTIVE table and index state. Query each index and verify projection and consistency.

## 22. Cloud Firestore

**Manifest** · [Firebase CLI indexes and rules deployment](https://firebase.google.com/docs/firestore/query-data/configure-indexes-json) · [Native reference](https://firebase.google.com/docs/firestore/data-model)

**Inspect** Index definitions, field overrides, deployed rules and database settings.

**Map** Collection-group indexes → collections.*.indexes with queryScope. Rule match paths → policies.

**Completeness risk** — There is no full collection DDL. Capture nested paths, field schema and validation intent from application contracts. Pin the deployed rules release.

**Acceptance test** — Verify index readiness and run both collection and group queries under representative actors.

## 23. Firebase Realtime Database

**Manifest** · [Firebase CLI rules and versioned tree updates](https://firebase.google.com/docs/cli/index) · [Native reference](https://firebase.google.com/docs/database/security/core-syntax)

**Inspect** Rules export including .indexOn, .validate and path wildcards.

**Map** Tree path contracts → collections with address templates. Rules → nested policies and declared validation.

**Completeness risk** — An export is data, not a closed schema. Capture parent inheritance and deletion semantics. Retain the application path catalog.

**Acceptance test** — Evaluate a parent grant and a child denial with anonymous and authenticated clients.

## 24. Azure Cosmos DB for NoSQL

**Manifest** · [Bicep or ARM plus versioned SDK steps](https://learn.microsoft.com/en-us/azure/cosmos-db/manage-with-bicep) · [Native reference](https://learn.microsoft.com/en-us/azure/cosmos-db/resource-model)

**Inspect** Account, database and container definitions plus scripts and policy APIs.

**Map** Partition key paths → collections.*.address. Unique key and indexing policies → constraints and indexes.

**Completeness risk** — Target the NoSQL API explicitly. Pin consistency and region. TTL, functions and triggers may be separate resources. Arbitrary item shapes need contracts.

**Acceptance test** — Check two items sharing an ID in different partitions and verify opt-in trigger effects.

## 25. PocketBase

**Runner** · [PocketBase JS or Go migrations](https://pocketbase.io/docs/js-migrations/) · [Native reference](https://pocketbase.io/docs/collections/)

**Inspect** Collection export plus underlying SQLite schema for custom SQL.

**Map** Collection changes → collections, relations, typed properties, indexes and API rules. View definitions → views.

**Completeness risk** — Pin the PocketBase version and base system collections. Preserve field IDs, auth settings and hooks. Separate underlying SQLite changes from public API declarations.

**Acceptance test** — Replay on empty storage and compare guest versus administrator access to a list.

## 26. Couchbase

**Runner** · [Flyway Couchbase native connector in preview](https://documentation.red-gate.com/flyway/reference/database-driver-reference/couchbase) · [Native reference](https://docs.couchbase.com/server/current/n1ql/n1ql-language-reference/index.html)

**Inspect** SQL++ system catalogs, scopes and collections plus search management API.

**Map** Bucket and scope → address segments. Indexes and query functions → nested indexes and functions.

**Completeness risk** — Check connector release and deployment limitations. Pin service readiness. Document shapes, TTL conventions and event functions require additional sources.

**Acceptance test** — Check index status and bind the full keyspace before comparing MISSING with NULL.

## 27. CouchDB

**Manifest** · [Versioned design documents and Mango index definitions](https://docs.couchdb.org/en/stable/api/ddoc/common.html) · [Native reference](https://docs.couchdb.org/en/stable/ddocs/ddocs.html)

**Inspect** GET design documents, index API and database security object.

**Map** Map and reduce → views. Named filters → functions. validate_doc_update → validation and policy evidence.

**Completeness risk** — Preserve revision conflict handling. Raw document families and payload definitions remain external. Security configuration is separate from view code.

**Acceptance test** — Reapply the intended design revision and compare emitted keys and reductions.

## 28. Apache Cassandra

**Runner** · [Flyway CQL](https://documentation.red-gate.com/flyway/reference/database-driver-reference/cassandra-database) · [Native reference](https://cassandra.apache.org/doc/latest/cassandra/developing/cql/ddl.html)

**Inspect** system_schema tables, columns, types, indexes and views.

**Map** PRIMARY KEY ((tenant,day),ts) → tables • ordered partition tuple and clustering key with direction

**Completeness risk** — Flattening the key permits invalid lookups. Preserve static columns and UDT links.

**Acceptance test** — Wait for schema agreement and test a tenant/day range in clustering order.

## 29. Apache HBase

**Script** · [Ordered HBase shell or Admin API](https://hbase.apache.org/book.html) · [Native reference](https://hbase.apache.org/book.html)

**Inspect** TableDescriptor and ColumnFamilyDescriptor.

**Map** ALTER cf TTL → tables • nested family options including TTL and versions

**Completeness risk** — Qualifiers are data. A descriptor cannot enumerate every cf:email field.

**Acceptance test** — Read the descriptor after alter and verify version limits before comparing data.

## 30. Neo4j

**Runner** · [Neo4j-Migrations Cypher or Java](https://neo4j.com/labs/neo4j-migrations/) · [Native reference](https://neo4j.com/docs/cypher-manual/current/schema/)

**Inspect** SHOW INDEXES and SHOW CONSTRAINTS.

**Map** Unique Customer.email → label selector plus owned constraint. Link backing index.

**Completeness risk** — A uniqueness constraint alone does not require the property or enumerate relationships.

**Acceptance test** — Wait for ONLINE and test duplicate email separately from omitted email.

## 31. Datomic

**Script** · [Ordered EDN transactions at a pinned basis](https://docs.datomic.com/schema/schema-change.html) · [Native reference](https://docs.datomic.com/schema/schema-reference.html)

**Inspect** Schema attributes, idents and transaction history.

**Map** :user/email → attribute with value type, cardinality and unique mode in entity options

**Completeness risk** — An ident namespace does not impose a record shape. Identity upsert differs from value uniqueness.

**Acceptance test** — Compare entids within one history and test upsert with a tempid.

## 32. Elasticsearch

**Manifest** · [Versioned templates, index creation and alias actions](https://www.elastic.co/docs/manage-data/data-store/templates) · [Native reference](https://www.elastic.co/docs/api/doc/elasticsearch/operation/operation-indices-create)

**Inspect** Component and index templates, actual mappings, settings and aliases.

**Map** Template keyword field → effective index property plus template provenance

**Completeness risk** — Editing a template leaves existing indices unchanged. Dynamic writes can add fields.

**Acceptance test** — Create a new matching index and compare both generations and write alias.

## 33. OpenSearch

**Manifest** · [Versioned mappings, reindex and alias actions](https://docs.opensearch.org/latest/im-plugin/reindex-data/) · [Native reference](https://docs.opensearch.org/latest/api-reference/index-apis/create-index/)

**Inspect** Mappings, settings, templates and aliases.

**Map** Reindex v1 into v2 → independent collection and alias target change

**Completeness risk** — Reindex does not transfer the destination schema automatically. Analyzer settings affect queries.

**Acceptance test** — Compare destination mapping and analyzer output before the alias switch.

## 34. Qdrant

**Script** · [Ordered collection and alias API calls](https://qdrant.tech/documentation/concepts/collections/) · [Native reference](https://qdrant.tech/documentation/concepts/collections/)

**Inspect** Collection configuration, payload schema and alias list.

**Map** Named embedding → collection vector member with size and distance. Keep payload indexes separate.

**Completeness risk** — An indexed payload path does not enumerate all payload fields or require their presence.

**Acceptance test** — Check vector dimensions and resolve the alias to the intended collection.

## 35. Milvus

**Script** · [Ordered Milvus SDK schema calls](https://milvus.io/docs/add-fields-to-an-existing-collection.md) · [Native reference](https://milvus.io/docs/schema.md)

**Inspect** Describe collection, fields, indexes, partitions and aliases.

**Map** Add nullable category → collection property with default and nullability

**Completeness risk** — Dynamic metadata keys remain open. Index parameters and load state have different lifetimes.

**Acceptance test** — Verify existing rows after add and inspect the vector metric before search.

## 36. InfluxDB 3 Core

**Script** · [Versioned CLI or HTTP plus deterministic writes](https://docs.influxdata.com/influxdb3/core/admin/tables/create/) · [Native reference](https://docs.influxdata.com/influxdb3/core/admin/databases/)

**Inspect** SHOW TABLES and information_schema.columns plus creation metadata.

**Map** Create table with host tag and temp field → table properties with tag and field roles

**Completeness risk** — A later write may create fields absent from creation scripts. Preserve tag ordering evidence.

**Acceptance test** — Compare schema before and after the pinned first write with a new field.

## 37. TimescaleDB

**Runner** · [Flyway PostgreSQL with pinned TimescaleDB extension](https://documentation.red-gate.com/flyway/getting-started-with-flyway/system-requirements/supported-databases-and-versions) · [Native reference](https://docs.timescale.com/use-timescale/latest/hypertables/)

**Inspect** PostgreSQL catalogs plus timescaledb_information views and jobs.

**Map** create_hypertable → table with time dimension options. Continuous aggregate → materialized view.

**Completeness risk** — Generated chunks fluctuate with data. Refresh windows and policies are separate from view SQL.

**Acceptance test** — Compare dimension interval and job settings with workers paused. Exclude runtime chunks.

# Severity and fix register

[Decision summary](README.md) · [Search all records](index.html) · [Machine-readable register](register.json)

The C numbers match the original audit. X entries describe shared risks and W entries address workbook rows. These three sets overlap. Tests describe acceptance criteria, not completed fixes.

## Provider cases

### C10 IBM Db2 LUW — Mask definition and activation

**Critical** · Extension

`tables.*.objects / policies` · [Provider source](https://www.ibm.com/docs/en/db2/11.5.x?topic=security-row-column-access-control-rcac) · Documentation review

```text
CREATE MASK … ON payroll FOR COLUMN salary …; ALTER TABLE payroll ACTIVATE COLUMN ACCESS CONTROL
```

Omitting activation can disclose unmasked data.

**Proposal** — Extension DSL · Db2 SQL. Use an owned columnMask object with complete expression, roles and target dependencies. Preserve table activation separately. Block release if either part or the role test is missing.

**Acceptance** — Read the same row under two principals. Check both mask enablement and table-level activation.

### C15 Supabase — Exposed schema versus SQL grants

**Critical** · Extension

`namespaces / grants / operations` · [Provider source](https://supabase.com/docs/guides/api/using-custom-schemas) · Documentation review

```text
GRANT USAGE ON SCHEMA sales TO anon plus a change to Exposed schemas
```

Accidentally broadening the exposed schema list can publish unintended endpoints when grants permit access.

**Proposal** — Extension DSL · Supabase service configuration. Store the exact service exposure configuration in one objects entry of kind apiExposure. Resolve namespace pointers, retain grants independently and compare both allowed and denied API calls.

**Acceptance** — Compare a direct SQL read and a Data API read for the same role with exposure toggled.

### C23 Firebase Realtime Database — Inherited rules on a JSON tree

**Critical** · Extension

`objects.* / policies` · [Provider source](https://firebase.google.com/docs/database/security/core-syntax) · Documentation review

```text
Parent .read allows a principal while a child .read evaluates to false
```

Flattening inherited access rules can grant unauthorized reads.

**Proposal** — Extension DSL · Firebase Rules JSON. Keep a complete ruleset object preserving the provider tree and literal path variables. Require emulator tests for ancestor grants and descendant reads before publishing.

**Acceptance** — Evaluate parent and child reads under the same identity in an emulator. Repeat after changing the parent rule.

### C25 PocketBase — Locked versus empty API rule

**Critical** · Expression

`collections.*.policies / native.value` · [Provider source](https://pocketbase.io/docs/api-rules-and-filters/) · Documentation review

```text
listRule = null vs listRule = ""
```

Collapsing null and empty text can change a locked endpoint into a public one.

**Proposal** — Owner DSL · PocketBase collection JSON and rule expressions. Preserve native JSON null, empty string and absence separately. Never compact inside native payloads. Treat an unreadable access policy as unresolved and block release.

**Acceptance** — Compare an anonymous list request under each rule and round-trip both values through the serializer.

### C33 OpenSearch — Alias routes reads and writes differently

**Critical** · Extension

`objects.* / dependsOn` · [Provider source](https://docs.opensearch.org/latest/api-reference/alias/create-alias/) · Documentation review

```text
Alias current covers logs_1 and logs_2, with is_write_index on logs_2 and a filter
```

A wrong write target can silently direct production writes to another index.

**Proposal** — Extension DSL · OpenSearch alias JSON. Preserve the OpenSearch Get Alias response for the named alias in one extension. Verify all target pointers, filters, routing and is_write_index. Check a disposable write before release.

**Acceptance** — Write through the alias, identify the receiving index and test the search filter separately.

### C42 PostgreSQL 17 — Composite FK with selective SET NULL

**Critical** · Expression

`constraints.*.deleteFields` · [Provider source](https://www.postgresql.org/docs/17/sql-createtable.html) · Local observations G8

```text
FOREIGN KEY (tenant,customer_id) REFERENCES customers(tenant,id) ON DELETE SET NULL (customer_id)
```

The demonstrated delete fails. On nullable members it could silently clear unrelated key data.

**Proposal** — Owner DSL · PostgreSQL SQL. Keep ON DELETE SET NULL (customer_id) in PostgreSQL SQL. Convert legacy deleteFields only after verifying the ordered local FK subset. Reject conflicting or unsupported SQL. Test both the delete and the surviving tenant value.

**Acceptance** — The two-column probe failed with SQLSTATE 23502 under generated SQL. The correct clause preserved tenant 2 and cleared customer_id.

### C01 PostgreSQL 17 — Inherited versus explicit nullability

**High** · Expression

`domains / properties.nullable` · [Provider source](https://www.postgresql.org/docs/17/sql-createdomain.html) · Local observations P1

```text
CREATE DOMAIN code AS text NOT NULL; CREATE TABLE sample(a code,b code NOT NULL);
```

Changing a domain can unexpectedly relax or retain a column restriction.

**Proposal** — Owner DSL · PostgreSQL SQL. Preserve PostgreSQL domain and column definitions in SQL. Resolve the domain pointer. Derive effective nullable for review and compare the local NOT NULL clauses independently.

**Acceptance** — Inspect attnotnull and typnotnull before relaxing the domain. Compare the joined view separately.

### C02 ClickHouse — Append versus replace on refresh

**High** · Expression

`materializedViews.*.materialization` · [Provider source](https://clickhouse.com/docs/sql-reference/statements/create/view) · Documentation review

```text
REFRESH EVERY 1 HOUR APPEND TO snapshots
```

Repeated refreshes can silently duplicate or replace historical output.

**Proposal** — Owner DSL · ClickHouse SQL. Preserve REFRESH EVERY 1 HOUR APPEND and the target in ClickHouse SQL. Compare the effect of two refreshes. Do not infer APPEND from a TimescaleDB freshness policy.

**Acceptance** — Refresh twice with the same input. Compare row counts, then repeat without APPEND.

### C04 Redis — Search index spanning key patterns

**High** · Extension

`keyPatterns / objects` · [Provider source](https://redis.io/docs/latest/commands/ft.create/) · Documentation review

```text
FT.CREATE ix ON HASH PREFIX 2 order: invoice: SCHEMA state TAG
```

Losing one prefix silently removes matching documents from results.

**Proposal** — Extension DSL · Redis FT.CREATE. Use one objects entry of kind searchIndex. Preserve FT.CREATE as a complete command and point dependsOn at both key patterns. The adapter owns creation and deletion of that single resource.

**Acceptance** — Create matching hashes under both prefixes and a control prefix. Compare indexed counts.

### C05 SQLite — Nullable primary key on a rowid table

**High** · Expression

`tables.*.constraints / nullable` · [Provider source](https://sqlite.org/lang_createtable.html) · Local observations S1

```text
CREATE TABLE t(k TEXT PRIMARY KEY); INSERT INTO t VALUES(NULL),(NULL);
```

A legal schema is rejected. Forcing NOT NULL can invalidate existing rows.

**Proposal** — Owner DSL · SQLite SQL. Preserve the complete SQLite CREATE TABLE SQL. Validate nullable keys against table kind and key declaration in the SQLite adapter after shorthand expansion. Reject unsupported combinations. Keep effective nullable true in verified projections.

**Acceptance** — Insert two null keys and compare table_info and stored rows. Repeat on the stricter variants.

### C06 MySQL 8.4 — Invisible column changes SELECT star

**High** · Expression

`tables.*.properties / propertyOrder` · [Provider source](https://dev.mysql.com/doc/refman/8.4/en/invisible-columns.html) · Documentation review

```text
CREATE TABLE t(id INT, internal_id INT INVISIBLE)
```

Wildcard reads can expose a previously hidden column.

**Proposal** — Owner DSL · MySQL SQL. Preserve INVISIBLE as a column fragment. Have the adapter derive wildcard visibility independently of physical propertyOrder. Do not equate invisibility with permission denial.

**Acceptance** — Compare SELECT * with SELECT id,internal_id and inspect column metadata.

### C07 MariaDB — System-versioned history

**High** · Common

`tables.*.generation / lifecycle` · [Provider source](https://mariadb.com/docs/server/reference/sql-structure/temporal-tables/system-versioned-tables) · Documentation review

```text
CREATE TABLE t(id INT) WITH SYSTEM VERSIONING
```

The recreated table can lose future version history.

**Proposal** — Use temporal.mode systemVersioned for the shared behavior. Preserve implicit periods and WITH SYSTEM VERSIONING in MariaDB SQL. Check that later updates create versions.

**Acceptance** — Update a row and inspect FOR SYSTEM_TIME ALL. Compare period declarations independently of historical contents.

### C08 Microsoft SQL Server — Temporal history table binding

**High** · Common

`tables / systemFields / dependsOn` · [Provider source](https://learn.microsoft.com/en-us/sql/relational-databases/tables/temporal-tables?view=sql-server-ver17) · Documentation review

```text
PERIOD FOR SYSTEM_TIME(valid_from,valid_to) … SYSTEM_VERSIONING = ON (HISTORY_TABLE = audit.OrdersHistory)
```

A new or incorrect history target can leave old history unreachable.

**Proposal** — Use temporal.mode systemVersioned. Keep PERIOD FOR SYSTEM_TIME and HISTORY_TABLE in SQL Server SQL. Expose verified period and history references through dependencies for review. Check the physical target.

**Acceptance** — Inspect the bound history table and period identifiers. Update a row and query an earlier version.

### C09 Oracle Database 21c — Public synonym through a database link

**High** · Extension

`objects.* / namespaces` · [Provider source](https://docs.oracle.com/en/database/oracle/oracle-database/21/sqlrf/CREATE-SYNONYM.html) · Documentation review

```text
CREATE PUBLIC SYNONYM orders FOR sales.orders@east
```

Resolution under a different scope can silently read a different object.

**Proposal** — Extension DSL · Oracle SQL. Use objects with kind synonym, exact PUBLIC and remote link syntax. Bind the connection by identity. Retain remote symbols without inventing a local table.

**Acceptance** — Resolve the name as two users, including one with a local object of the same name.

### C13 Microsoft Access — Omitting nulls from an index

**High** · Expression

`tables.*.indexes` · [Provider source](https://learn.microsoft.com/en-us/office/client-developer/access/desktop-database-reference/create-index-statement-microsoft-access-sql) · Documentation review

```text
CREATE INDEX ix ON T (code) WITH IGNORE NULL
```

Confusing excluded null rows with prohibited nulls changes valid writes.

**Proposal** — Owner DSL · Access SQL. Keep IGNORE NULL or DISALLOW NULL as the exact index clause. Test null admission independently of whether a row enters the index.

**Acceptance** — Inspect the index IgnoreNulls setting and confirm a null row is still accepted.

### C14 CockroachDB — Regional rows and generated locality

**High** · Expression

`tables.*.partitioning / indexes` · [Provider source](https://docs.cockroachlabs.com/docs/stable/table-localities) · Documentation review

```text
ALTER TABLE orders SET LOCALITY REGIONAL BY ROW
```

Locality and generated partitions may drift across regions.

**Proposal** — Owner DSL · CockroachDB SQL. Keep the locality clause and region-column identity on the table. Mark generated artifacts as derived. Verify effective placement before accepting physical equivalence.

**Acceptance** — Add an index in a test region setup and inspect the resulting implicit partitioning.

### C17 Snowflake — Downstream-driven dynamic tables

**High** · Extension

`materializedViews / objects` · [Provider source](https://docs.snowflake.com/en/user-guide/dynamic-tables/target-lag) · Documentation review

```text
TARGET_LAG = DOWNSTREAM WAREHOUSE = wh
```

A fabricated clock changes refresh dependencies and staleness.

**Proposal** — Extension DSL · Snowflake SQL. Use an object of kind dynamicTable with complete native definition. Preserve DOWNSTREAM, warehouse and upstream edges. The handler must distinguish a consumer-driven schedule from an interval.

**Acceptance** — Compare refresh behavior with and without a downstream consumer having an explicit time target.

### C19 Amazon Redshift — Late-bound view with a missing target

**High** · Expression

`views.*.query / dependsOn` · [Provider source](https://docs.aws.amazon.com/redshift/latest/dg/r_CREATE_VIEW.html) · Documentation review

```text
CREATE VIEW v AS SELECT id FROM sales.orders WITH NO SCHEMA BINDING
```

A valid late-bound view can be rejected or its dependency can disappear from review.

**Proposal** — Owner DSL · Redshift SQL. Preserve WITH NO SCHEMA BINDING and target names in Redshift SQL. Report late resolution from the dialect parser. Never invent dangling pointers or relax ordinary reference checks.

**Acceptance** — Create the view before the table. Check failure on use, then create the target and retry.

### C20 Valkey — Library owns multiple functions

**High** · Extension

`objects.* / functions` · [Provider source](https://valkey.io/commands/function-load/) · Documentation review

```text
FUNCTION LOAD with a Lua library registering read_order and write_order
```

Replacing one function can remove sibling registrations.

**Proposal** — Extension DSL · Valkey FUNCTION and library source. Treat the whole function library as one complete native object. Link exported callables to the library. Replace once and verify all entry points.

**Acceptance** — List registrations and compare library code after replacing only one function in the source.

### C22 Cloud Firestore — Collection group versus collection query

**High** · Expression

`collections.*.indexes` · [Provider source](https://firebase.google.com/docs/firestore/reference/rest/Shared.Types/QueryScope) · Documentation review

```text
collectionGroup: orders, queryScope: COLLECTION_GROUP
```

A collection-scoped index may fail a collection-group query.

**Proposal** — Owner DSL · Firestore index JSON. Retain the native index scope and collection group identifier on the index. Compare the full resource target before deduplication.

**Acceptance** — Create orders under two parents. Compare a local query and a collection-group query.

### C24 Azure Cosmos DB for NoSQL — Partition-scoped uniqueness on a path

**High** · Expression

`collections.*.partitioning / constraints` · [Provider source](https://learn.microsoft.com/azure/cosmos-db/unique-keys) · Documentation review

```text
partition key /tenant and unique key /email
```

Incorrect partition scope admits or rejects the wrong combinations.

**Proposal** — Owner DSL · Cosmos DB container JSON. Preserve the unique-key policy and exact path casing on the container with its partition declaration. Verify missing and explicit null behavior within and across partitions.

**Acceptance** — Try a duplicate in one partition and across two. Then try two missing emails in the same partition.

### C26 Couchbase — Distinct versus all array entries

**High** · Expression

`indexes.*.keys[].expression` · [Provider source](https://docs.couchbase.com/cloud/n1ql/n1ql-language-reference/indexing-arrays.html) · Documentation review

```text
DISTINCT ARRAY x FOR x IN tags END vs ALL ARRAY x FOR x IN tags END
```

Element multiplicity and membership can change.

**Proposal** — Owner DSL · Couchbase SQL++. Preserve the complete SQL++ expression inside the ordered index key. Compare ALL versus DISTINCT and any filter. Never substitute index-level uniqueness.

**Acceptance** — Inspect the reconstructed index expression and explain a matching array query over repeated elements.

### C27 CouchDB — Map and reduce in one design document

**High** · Extension

`objects.* / views` · [Provider source](https://docs.couchdb.org/en/stable/ddocs/ddocs.html) · Documentation review

```text
_design/orders contains views.totals.map and views.totals.reduce
```

Writing a single view can overwrite siblings or remove a reducer.

**Proposal** — Extension DSL · CouchDB design document JSON. Use one designDocument object containing the complete document. Maintain member pointers for views. Reject partial replacement when the full sibling set is unknown.

**Acceptance** — Modify one map and verify its reduce function and all sibling views remain present.

### C30 Neo4j — Node key versus composite uniqueness

**High** · Expression

`nodeTypes.*.constraints` · [Provider source](https://neo4j.com/docs/cypher-manual/current/schema/constraints/create-constraints/) · Documentation review

```text
REQUIRE (n.tenant,n.code) IS NODE KEY
```

Uniqueness alone permits missing members, while per-field uniqueness rejects valid combinations.

**Proposal** — Owner DSL · Neo4j Cypher. Use one native owner-level node key constraint. Preserve the label, composite property list and existence requirement. Forbid expansion into property rules.

**Acceptance** — Try a missing property, a duplicate pair and a repeated tenant with a distinct code on an edition supporting node keys.

### C31 Datomic — Derived composite tuple

**High** · Expression

`properties.*.generation / options` · [Provider source](https://docs.datomic.com/schema/schema-reference.html) · Documentation review

```text
:db/tupleAttrs [:order/tenant :order/id]
```

Reordered or writable tuple components change identity and lookup behavior.

**Proposal** — Owner DSL · Datomic EDN. Preserve the ordered native tupleAttrs vector. Add dependsOn pointers to each source. Mark the result as derived in the adapter and never emit client writes for it.

**Acceptance** — Change one source attribute and inspect the derived tuple. Compare the order and missing-slot behavior.

### C32 Elasticsearch — First matching dynamic template wins

**High** · Expression

`collections.*.options / native.value` · [Provider source](https://www.elastic.co/docs/manage-data/data-store/mapping/dynamic-templates) · Documentation review

```text
dynamic_templates: [id_suffix_as_keyword, all_strings_as_text]
```

Future fields may receive the wrong mapping without any change to existing fields.

**Proposal** — Owner DSL · Elasticsearch mapping JSON. Keep dynamic_templates in an ordered native array. Reject accidental conversion into a sorted map. Test newly introduced fields matching multiple templates.

**Acceptance** — Index a new product_id field into two fresh indexes with reversed templates. Compare the mapped type.

### C34 Qdrant — Multiple named vector spaces

**High** · Expression

`collections.*.options / native.value` · [Provider source](https://qdrant.tech/documentation/manage-data/collections/) · Documentation review

```text
vectors: {title: {size: 384, distance: Cosine}, image: {size: 768, distance: Dot}}
```

A query can use the wrong metric or reject its vector dimensions.

**Proposal** — Owner DSL · Qdrant collection JSON. Retain the complete named vectors configuration on the collection. Validate each name, size and distance independently. Keep payload mappings separate.

**Acceptance** — Query both names with valid dimensions and then exchange vector lengths. Compare each metric after recreation.

### C37 TimescaleDB — Real-time continuous aggregates

**High** · Expression

`materializedViews.*.materialization / jobs` · [Provider source](https://www.tigerdata.com/docs/learn/continuous-aggregates/real-time-aggregates) · Documentation review

```text
timescaledb.materialized_only = true vs false
```

Queries may omit recent data despite identical refresh schedules.

**Proposal** — Owner DSL · TimescaleDB SQL. Keep timescaledb.materialized_only in TimescaleDB SQL. Preserve a separately managed refresh policy through its own SQL extension. Compare versions and results before refresh.

**Acceptance** — Insert a recent row beyond the materialization watermark and query before the next refresh under each setting.

### C38 PostgreSQL 17 — Primary-key name and covering columns discarded

**High** · Existing

`constraints.*.name / include` · [Provider source](https://www.postgresql.org/docs/17/sql-createtable.html) · Local observations G1 G2 G7

```text
CONSTRAINT new_pk PRIMARY KEY(id) INCLUDE(total)
```

Generated SQL succeeds with a different physical name and index payload.

**Proposal** — Emit physical name from name before using the declaration key. Resolve include in order. Unsupported clauses must stop generation. Compare pg_constraint and the backing index, including non-key attributes.

**Acceptance** — Run both DDL variants and compare pg_constraint and pg_get_constraintdef. The probe did this with PGlite.

### C39 PostgreSQL 17 — Option D can under-report dependencies

**High** · Existing

`properties.a.constraints.valid` · [Provider source](https://www.postgresql.org/docs/17/sql-createtable.html) · Local observations O1

```text
CHECK (a < b) placed under a
```

Change review may authorize removal of a referenced field.

**Proposal** — Keep Option D. Compare inferred local fields with provider-resolved dependencies. Reject multi-field or unverifiable nested checks and require owner placement. Never infer dependencies by string matching.

**Acceptance** — Compare normalized fields with pg_constraint.conkey. Attempt removing b in a disposable copy.

### C40 PostgreSQL 17 — Pending validation upgraded silently

**High** · Existing

`constraints.*.validation.state` · [Provider source](https://www.postgresql.org/docs/17/sql-createtable.html) · Local observations G3

```text
orders_total_check.validation.state = pending
```

A pending check silently becomes an immediate validation request.

**Proposal** — Implement a provider state matrix. Reject pending unless the target can reproduce that state. Do not silently substitute validated or unvalidated.

**Acceptance** — Change just the validation state and compare emitted SQL. Verify convalidated when supported.

### C43 PostgreSQL 17 — Result nullability is unknown at import

**High** · Existing

`views.*.properties.*.nullable` · [Provider source](https://www.postgresql.org/docs/17/sql-createview.html) · Local observations P1 S3

```text
SELECT right_side.id FROM left_side LEFT JOIN right_side ON false
```

An unknown result can become a false non-null promise to clients.

**Proposal** — Keep unresolved nullability in inspection diagnostics. Preserve the view SQL. Withhold an incomplete property contract until analysis or an explicit application contract resolves it. Never default an unknown observation to false.

**Acceptance** — Test an unmatched row. Compare a descriptor with omitted nullable and one with explicit false after compaction.

### C46 ClickHouse — Unrecognized settings dialect still emitted

**High** · Existing

`tables.*.native.language` · [Provider source](https://clickhouse.com/docs/concepts/best-practices/use-materialized-views) · Local observations G4

```text
Change the settings fragment language from sql to unknown-dialect
```

The generator emits code it cannot establish belongs to this provider.

**Proposal** — Require a supported provider, version, language, mode and clause combination. Refuse unknown executable fragments even when they resemble known SQL. Preserve their bytes for review.

**Acceptance** — Mutate only the language marker. Require a diagnostic before any SQL is emitted.

### C47 ClickHouse — Creation time changes materialized rows

**High** · Boundary

`materializedViews.*.materialization` · [Provider source](https://clickhouse.com/docs/concepts/best-practices/use-materialized-views) · Previous Flyway run

```text
Insert 10 before creating an on-insert aggregate, then insert 20
```

Identical schema can give different aggregates when load timing differs.

**Proposal** — Preserve persistent population options only. Record historical row coverage in an independent verification result. Require a separate data check for cutover. Do not put DML or a transition program in DBAPI.

**Acceptance** — Compare the bundled ClickHouse report across original, fresh and upgrade paths. This is prior live evidence.

### C48 MongoDB — Missing values in a unique index

**High** · Expression

`indexes.*.unique / where` · [Provider source](https://www.mongodb.com/docs/manual/core/index-unique/) · Documentation review

```text
Unique single-field email index versus one filtered to documents with email
```

An ordinary unique index can reject a second missing value unexpectedly.

**Proposal** — Owner DSL · MongoDB BSON. Keep the partialFilterExpression or sparse option on the index. Preserve exact missing versus null membership rules. Verify duplicate writes with both inputs.

**Acceptance** — Insert two documents without email and compare with two explicitly null values under each definition.

### C51 Snowflake — Table kind changes enforcement

**High** · Expression

`tables.*.options / constraints.*.validation` · [Provider source](https://docs.snowflake.com/en/sql-reference/constraints) · Documentation review

```text
PRIMARY KEY (id) on a standard table versus a hybrid table
```

The same PK can change from informational to enforced when recreated on a different table kind.

**Proposal** — Owner DSL · Snowflake SQL. Retain table kind in the native engine definition. Validate it against the common enforcement mode and refuse incompatible combinations.

**Acceptance** — Compare table kind, key metadata and observed duplicate rejection in disposable tables.

### C52 Databricks SQL — Optimizer reliance is independent of enforcement

**High** · Expression

`constraints.*.options` · [Provider source](https://docs.databricks.com/aws/en/tables/constraints) · Documentation review

```text
PRIMARY KEY (id) NOT ENFORCED RELY vs NORELY
```

An optimizer may rely on a condition that has never been verified.

**Proposal** — Owner DSL · Databricks SQL. Preserve the exact RELY or NORELY clause independently from enforcement. Reject inferred reliance. Check data assumptions before opting in.

**Acceptance** — Compare reconstructed constraint text and metadata on a supported runtime. Validate data before enabling reliance.

### C11 DuckDB — Table macro expansion

**Moderate** · Extension

`objects.* / functions` · [Provider source](https://duckdb.org/docs/current/sql/statements/create_macro) · Documentation review

```text
CREATE MACRO by_id(x) AS TABLE SELECT * FROM orders WHERE id=x
```

An unsupported macro prevents reconstruction of dependent queries.

**Proposal** — Extension DSL · DuckDB SQL. Use an independently named tableMacro object. Capture complete SQL, arguments including defaults, expansion context and dependency pointers. Verify the bound relation shape.

**Acceptance** — Call it in FROM and compare the bound output columns and result for two input values.

### C12 H2 — Java alias with a classpath dependency

**Moderate** · Extension

`functions.* / objects.*` · [Provider source](https://h2database.com/html/commands.html) · Documentation review

```text
CREATE ALIAS ROOT_FN FOR 'java.lang.Math.sqrt'
```

A missing JVM method blocks execution even when the alias exists.

**Proposal** — Extension DSL · H2 SQL. Retain the complete alias and a versioned external implementation reference. Verify target method signature and runtime prerequisites without embedding binary code or credentials in SQL.

**Acceptance** — Resolve the method on a clean target with the pinned classpath. Test missing and changed overloads.

### C21 Amazon DynamoDB — Non-key attributes are outside table DDL

**Moderate** · Existing

`collections.*.properties / serialization` · [Provider source](https://docs.aws.amazon.com/AWSCloudFormation/latest/TemplateReference/aws-resource-dynamodb-table.html) · Documentation review

```text
AttributeDefinitions: [{AttributeName: pk, AttributeType: S}] with items containing amount
```

The API contract cannot be reconstructed from key-only metadata.

**Proposal** — Use shape open. Emit only declared key types. Supply non-key expectations through existing component schemas and serialization. Missing contracts block typed workflow generation only.

**Acceptance** — Compare DescribeTable with two differently shaped items. Regenerate the key definition independently.

### C29 Apache HBase — Dynamic column qualifiers

**Moderate** · Existing

`tables.*.shape / objects` · [Provider source](https://hbase.apache.org/docs/datamodel/) · Documentation review

```text
Family info contains info:country today and info:plan tomorrow
```

A set of observed qualifiers cannot prove a stable type contract.

**Proposal** — Keep family definitions as physical resources and qualifiers open. Attach codecs only from explicit serialization contracts. Block inference of a closed set from samples.

**Acceptance** — Compare the descriptor before and after inserting a previously unseen qualifier.

### C35 Milvus — Dynamic fields in a reserved JSON container

**Moderate** · Expression

`collections.*.shape / systemFields` · [Provider source](https://milvus.io/docs/v2.5.x/enable-dynamic-field.md) · Documentation review

```text
enable_dynamic_field = true with an undeclared attribute color
```

An omitted setting rejects extra fields or creates an invalid reserved column.

**Proposal** — Owner DSL · Milvus collection API. Keep the native dynamic field switch with shape open when enabled. Represent exposed reserved metadata under systemFields. Reject generated user columns with reserved names.

**Acceptance** — Insert an extra scalar field with the switch on and off and compare the resulting schema and read behavior.

### C36 InfluxDB 3 Core — First write determines physical order

**Moderate** · Existing

`tables.*.propertyOrder` · [Provider source](https://docs.influxdata.com/influxdb3/core/write-data/best-practices/schema-design/) · Documentation review

```text
weather,city=Rome,site=A temp=21.5 vs weather,site=A,city=Rome temp=21.5
```

The schema may lose physical fidelity while queries by name continue to work.

**Proposal** — Capture propertyOrder and tag roles from the effective catalog. Withhold physical verification when order is unknown. Do not invent a seed write.

**Acceptance** — Inspect newly created tables after different first writes. Compare the physical order separately from name and type equality.

### C41 PostgreSQL 17 — Valid field name or literal rejected

**Moderate** · Existing

`properties.*.name / default` · [Provider source](https://www.postgresql.org/docs/17/sql-createtable.html) · Local observations G5 G6

```text
note: {type: text, name: comment} or default: {literal: old}
```

Valid inputs fail with a visible error before SQL runs.

**Proposal** — Use name for the physical column, preserve pointer identity and add typed literal rendering. Treat default omission, literal null and string values differently. Fail explicitly on unsupported encodings.

**Acceptance** — Verify that either the intended column and default appear or generation stops with the relevant path.

### C45 ClickHouse — Nullability under a wrapper

**Moderate** · Existing

`properties.*.type / nullable` · [Provider source](https://clickhouse.com/docs/reference/data-types/lowcardinality) · Local observations C1

```text
type: LowCardinality(Nullable(String)), nullable: true
```

A valid ClickHouse declaration is rejected before SQL runs.

**Proposal** — Use a version-aware native type parser or catalog introspection. Determine nullability at the value level. Test both LowCardinality(Nullable(String)) and Array(Nullable(String)) without inferring a nullable array.

**Acceptance** — ClickHouse local accepted a null cast and returned the nested type. The generator rejected that same declaration.

### C49 SQLite — Deliberately untyped columns

**Moderate** · Expression

`properties.*.type` · [Provider source](https://sqlite.org/lang_createtable.html) · Local observations S2

```text
CREATE TABLE flexible(v)
```

A legal untyped declaration is rejected or given unintended type affinity.

**Proposal** — Owner DSL · SQLite SQL. Keep the original SQLite CREATE TABLE SQL as the complete definition. Permit a native-only table when structured members cannot express absence. Distinguish proven type omission from missing metadata. Never infer TEXT.

**Acceptance** — Inspect PRAGMA table_info and typeof after inserting integer, real and null values.

### C03 MongoDB — Ordered compound indexes

**Control** · Existing

`collections.*.indexes.*.keys` · [Provider source](https://www.mongodb.com/docs/manual/core/indexes/index-types/index-compound/sort-order/) · Local observations S4

```text
{tenant: 1, ts: -1} vs {ts: -1, tenant: 1}
```

A map permutation can change the useful index prefix.

**Proposal** — Keep keys as an ordered array. Reject unordered import of a compound key unless the source preserves order. Compare direction and ordinal together.

**Acceptance** — Compare ordered listIndexes keys and explain a tenant-filtered time sort. The probe tests object equality only.

### C16 BigQuery — Informational primary key

**Control** · Existing

`constraints.*.validation` · [Provider source](https://docs.cloud.google.com/bigquery/docs/primary-foreign-keys) · Documentation review

```text
PRIMARY KEY (id) NOT ENFORCED
```

Treating an informational key as enforced changes write behavior.

**Proposal** — Use validation.mode informational with enforcement disabled. Do not infer validated from declaration. Check duplicates independently.

**Acceptance** — Inspect the constraint and run an independent duplicate scan. Do not use the key itself as proof.

### C18 Databricks SQL — Explicit values for identity columns

**Control** · Existing

`properties.*.generation` · [Provider source](https://docs.databricks.com/aws/en/tables/features/generated-columns) · Documentation review

```text
BIGINT GENERATED ALWAYS AS IDENTITY vs BIGINT GENERATED BY DEFAULT AS IDENTITY
```

Explicit values can become unexpectedly accepted or rejected.

**Proposal** — Keep generation.mode always or byDefault with start and increment. Verify both explicit and omitted writes.

**Acceptance** — Inspect the definition. Test an omitted identity and an explicitly supplied identity in both modes.

### C28 Apache Cassandra — Composite partition and clustering keys

**Control** · Existing

`partitioning.terms / layout.clusterBy` · [Provider source](https://cassandra.apache.org/doc/latest/cassandra/developing/cql/ddl.html) · Documentation review

```text
PRIMARY KEY ((tenant,region),ts) vs PRIMARY KEY (tenant,region,ts)
```

Flattening partition and clustering fields changes locality and supported queries.

**Proposal** — Preserve ordered partitioning.terms separately from layout.clusterBy and its direction. Compare positions in each list.

**Acceptance** — Compare partition-key and clustering positions from metadata. Test a query restricted by tenant alone.

### C44 PostgreSQL 17 — Security mode and policy composition

**Control** · Existing

`tables.*.rowSecurity / policies` · [Provider source](https://www.postgresql.org/docs/17/sql-createpolicy.html) · Documentation review

```text
AS RESTRICTIVE USING (tenant_id = current_user) plus a permissive policy
```

Flattening permissive and restrictive policies could broaden access.

**Proposal** — Keep policy mode, role targets, USING, WITH CHECK and table enforcement independent. Test reads and writes with non-owner roles.

**Acceptance** — Compare read and write results for two non-owner roles and inspect the policy mode.

### C50 SQLite — Conditional uniqueness

**Control** · Existing

`indexes.*.where` · [Provider source](https://www.sqlite.org/partialindex.html) · Documentation review

```text
CREATE UNIQUE INDEX one_lead ON team(team_id) WHERE leader=1
```

Blanket uniqueness would reject valid rows.

**Proposal** — Keep unique true with an ordered index key and where predicate. Verify both included and excluded rows.

**Acceptance** — Two non-leaders may coexist. A second leader for the same team must fail.

## Shared risks

### X01 Export scope

**Critical** · Common

An object absent from a restricted export can be mistaken for a deletion.

**Proposal** — Add document coverage entries by catalog, namespace and collection, with complete, partial or unknown status and a comparable visibility context. Never infer a drop across unequal or incomplete scopes.

**Acceptance** — Export with a restricted principal, then compare with an unrestricted snapshot. Expect an unresolved object and zero inferred drops.

### X03 Rename versus replacement

**Critical** · Existing

A same-shape match may lead to destructive replacement or attach data to a new business entity.

**Proposal** — Keep the existing inferred rename rule for review. Require stable ID continuity or a confirmed match before acting on ambiguous identity. Never generate a drop merely because a heuristic failed.

**Acceptance** — Compare a real rename with a drop and recreate of the same shape. Show the inference, block destructive automation without independent evidence.

### X02 Multiple native clauses

**High** · Common

One native slot cannot describe several independently editable clauses at one member. Concatenation can attach text in the wrong place.

**Proposal** — Allow a keyed nativeFragments map and explicit fragmentOrder where necessary. Reuse native fragment descriptors. One complete definition excludes executable fragments at the same owner. Require provider validation of placement and order.

**Acceptance** — Change one of two clauses, preserve the other exactly, reject unknown placement and compare reconstructed DDL.

### X04 Unresolved targets

**High** · Existing

A broken reference, an excluded dependency and an intentionally late-bound name need different outcomes.

**Proposal** — Keep dependsOn strict. Read late and external symbols from the vendor DSL and report resolution as diagnostics. Keep accidental missing pointers invalid. Resolve a target only from verified identity. See C19.

**Acceptance** — Test a missing local pointer, an external name and a valid late view separately. Only the missing pointer is structurally invalid.

### X05 Historical population

**High** · Boundary

A correct final materialized definition can still omit historical rows.

**Proposal** — Keep refresh intent and target definition in the schema. Compare historical coverage in separate data assertions, without migration programs in DBAPI. See C47.

**Acceptance** — Require a deliberate preload and postload check. The saved example distinguished 20 from 30 even with matching definitions.

## Workbook rules

### W02 Stable identity

**High** · Existing

22 workbook pairs across `tables.*.id`, `collections.*.id`

An inferred identity can misclassify a rename and induce an unsafe migration.

**Proposal** — Join the prior reviewed declaration by stable identity. Leave unmatched identity unresolved and use X03 before destructive actions.

**Acceptance** — Compare rename and replacement histories against the same final catalog.

### W04 Enabled actions

**High** · Existing

32 workbook pairs across `tables.*.actions`, `collections.*.actions`, `keyPatterns.*.actions`

Enabling guessed operations can expose unintended writes.

**Proposal** — Use explicit action allowlists. Missing declarations enable nothing. Keep grants and actual invocation checks separate.

**Acceptance** — With no author input, assert zero generated write operations even for privileged users.

### W06 Command inputs

**High** · Existing

37 workbook pairs across `operations.*.command.parameters`

Invented argument positions or requiredness can change writes.

**Proposal** — Bind named parameters to explicit schemas and native slots. Preserve absent versus explicit null and reject ambiguous bindings.

**Acceptance** — Run positional, missing-value and null parameter tests before enabling mutations.

### W08 Operation dependencies

**High** · Existing

74 workbook pairs across `operations.*.reads`, `operations.*.writes`

Incomplete impact analysis can omit affected operations.

**Proposal** — Infer verified dependencies from understood commands and union them with explicit global pointers. Mark opaque dependencies unresolved.

**Acceptance** — Change a referenced nested property and check that all affected operations are listed.

### W09 Wire representation

**High** · Existing

22 workbook pairs across `tables.*.properties.*.serialization`, `collections.*.properties.*.serialization`

Guessing a numeric or byte encoding can silently change values.

**Proposal** — Bind the actual caller codec and precision policy at the property. Require producer and consumer samples.

**Acceptance** — Round-trip large integers, supplementary Unicode and arbitrary bytes with the intended decoder.

### W11 Validation links

**High** · Existing

16 workbook pairs across `tables.*.properties.*.document.validation.via`

A matching-looking predicate is insufficient evidence of schema enforcement.

**Proposal** — Point via to the actual canonical validator and record validation mode separately. Require equivalence evidence before claiming complete validation.

**Acceptance** — Make one schema assertion stricter and verify that the old check is no longer sufficient.

### W12 External implementation

**High** · Extension

19 workbook pairs across `functions`, `functions.*.body`, `aggregates`

A signature alone can leave a function unusable or bind unintended behavior.

**Proposal** — Preserve the vendor DSL for the binding in the extension. Prefer extractable stored bodies. Otherwise bind the exact module, signature, artifact digest and runtime. Fail if the implementation is missing or incompatible.

**Acceptance** — Load in a clean environment and verify representative function or aggregate calls. Reject a changed digest.

### W14 Key expiry and validation

**High** · Existing

4 workbook pairs across `keyPatterns.*.lifecycle`, `keyPatterns.*.validation.mode`

One observed TTL or valid value can be mistaken for a guaranteed rule.

**Proposal** — Use declared lifecycle policy and validation mode. Identify the enforcing writer or service. Never copy a countdown as a default duration.

**Acceptance** — Write through each allowed path and check TTL assignment and invalid-value handling.

### W16 External validators

**High** · Extension

6 workbook pairs across `collections.*.constraints.*.validation`, `collections.*.document.validation`, `tables.*.properties.*.document.validation`

Storage DDL alone cannot deliver a required application validator.

**Proposal** — Preserve the validator language or service configuration in its extension. Use validation.mode external, point via to an independently versioned validator object and verify its deployment on every writer. Block claims of native enforcement. A direct unvalidated write path means the requirement remains unmet.

**Acceptance** — Run invalid inputs through the application and a direct writer. Record the two outcomes independently.

### W17 Missing, deleted and null

**High** · Expression

3 workbook pairs across `tables.*.properties.*.nullable`

One nullable flag cannot express provider-specific read and write behavior for absent or deleted values.

**Proposal** — Keep shared nullable and required flags. Use native operation expressions in CQL, HBase API requests or InfluxDB line protocol where applicable. Verify implicit behavior with adapter tests. Do not invent a clause for a runtime default. Mark original state unrecoverable when the engine collapses it.

**Acceptance** — Write, omit, clear and delete independently. Compare reads, available metadata and actual errors. Never promise recovery of indistinguishable states.

### W03 Contract registry

**Moderate** · Existing

74 workbook pairs across `components [schema registry]`, `components.schemas`

The database cannot supply application schema names or the complete wire contract.

**Proposal** — Compose reviewed JSON Schemas by global references. Validate schema dialect and version. Do not generate application schemas from storage types alone.

**Acceptance** — Resolve the registry on a clean checkout and validate both accepted and rejected examples.

### W05 Operations and queries

**Moderate** · Existing

81 workbook pairs across `operations`, `operations.*.command`, `operations.*.command [search]`

A replay cannot identify approved application operations or native command text.

**Proposal** — Load reviewed operation definitions. Keep provider commands in their own language and leave unspecified operations unavailable.

**Acceptance** — Verify the exact command and operation allowlist against a known workflow.

### W07 Result contracts

**Moderate** · Existing

37 workbook pairs across `operations.*.result`

Result shape and cardinality are application decisions.

**Proposal** — Supply the approved result schema, cardinality and decoder. Flag missing contracts instead of inferring from a table.

**Acceptance** — Exercise zero, one and several results against the declared cardinality.

### W10 Document schema

**Moderate** · Existing

20 workbook pairs across `tables.*.properties.*.document.schema`, `collections.*.properties.*.document.schema`

A storage check establishes only a subset of the application schema.

**Proposal** — Reference the versioned schema. Record known storage checks independently. Do not infer closed objects from paths.

**Acceptance** — Test one document valid in storage but invalid under the caller schema.

### W13 Key patterns

**Moderate** · Existing

10 workbook pairs across `keyPatterns`, `keyPatterns.*.address.template`, `keyPatterns.*.parameters`, `keyPatterns.*.properties`, `keyPatterns.*.storageType`

Observed live keys cannot prove a durable naming and value contract.

**Proposal** — Supply a declared key template, typed parameters and codec. Keep sampled data separate from contract declarations.

**Acceptance** — Validate a key never seen in discovery and reject keys outside the template.

### W15 Dynamic properties

**Moderate** · Existing

14 workbook pairs across `collections.*.properties`, `collections.*.properties.*.required`, `tables.*.properties`

Sampling can incorrectly close an open schema or invent required fields.

**Proposal** — Preserve declared fields only. Use shape open for dynamic values. Keep a separate application contract and record unobserved catalog facts.

**Acceptance** — Insert a previously unseen field and compare the true schema with the exported projection.

### W01 Document metadata

**Low** · Existing

74 workbook pairs across `dbapi`, `info`

Tool and API versions are authoring inputs. Missing labels prevent a complete publication but do not change DDL.

**Proposal** — Pin the exporter format version and take the API revision from release metadata. Never substitute the database version.

**Acceptance** — Change the release version without touching DDL. Verify only the intended metadata changes.

### W18 Runtime values

**Low** · Boundary

6 workbook pairs across `objects [channel]`, `objects [large object]`

Live listeners and individual object contents are outside persistent schema scope.

**Proposal** — Retain durable definitions and callable contracts. Move runtime listeners, current values and binary data to separate operational or data checks.

**Acceptance** — Show that inserting an object or starting a listener causes no schema migration.


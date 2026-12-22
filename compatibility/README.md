# DBAPI 0.1.0 compatibility review

[Interactive compatibility matrix](simplification/matrix.html) · [Compact declaration guide](simplification/README.md)

The workbook’s **Scopes** sheet separates physical schema, API and deployment. The three stage sheets use expanded paths and compact examples. Omit `additionalProperties` for closed records. Use `additionalProperties: true` only at the level that allows extra fields. Embedded validation schemas follow their own dialect.

[Retest of all 48 original discovery gaps](discovery-48.html) · [Examples and evidence](discovery-48.md) · [Unique constraint discovery](unique-discovery.md)

Run `npm run test:discovery` to repeat the 48 original cases and their negative controls. Run `node compatibility/discovery-report.cjs` to regenerate the case report. The workbook's Retest sheet records the original input, current rating, evidence type and additional evidence needed. For the optional embedded-engine run, set `H2_JAR` to the H2 jar, `JAVA` to a Java executable and `PYTHON` to a Python interpreter with DuckDB. Then run `node compatibility/unique-engines.cjs`. The additional run used H2 2.3.232, DuckDB 1.4.3 and PostgreSQL 17.5 through PGlite.

**Current assessment** — [Database schema, database API and deployment verification](scopes.md). All 21 in-scope decisions are adopted in the [specification](../SPEC.md#discovery-from-approved-declarations). Run `python3 compatibility/scopes.py --check` to reconcile the scopes with the baseline.

[Architecture C decisions and tests](architecture-c-options.html) · [Detailed design and implementation order](architecture-c-options.md)

[Compare current DBAPI 0.1 and proposed declarations side by side](gap-comparison.html) · [Read all examples with commented vendor source and the gap mapping](gap-examples.md)

[Open the current workbook](DBAPI-0.1.0-compatibility.xlsx) · [Specification](../SPEC.md) · [Source inventory](../analytics/inventory.md) · [Reproduce the scores](verify.py) · [Run the database probes](probes.cjs)

**Physical schema discovery rose from 98.84% to 99.30%.** Of 3,738 pairs, 30 still lack evidence from the original input. All 15 key allocation cases and three name-origin cases now fit. SQLite supplied stored DDL. SQL Server and Oracle used metadata fixtures. PostgreSQL, SQLite, H2 and DuckDB were exercised locally. The remaining profiles use fixtures. Representation and generation remain at 100% in the physical scope. Deployment still has 13 generation gaps.

## Full audit including historical controls

The review covers 37 provider profiles and 989 source entries across 13 inventory roles. The Definitions sheet groups identical candidate paths and terms into 645 rows. Inventory retains every source occurrence. The three stage matrices use a separate set of 461 sorted declaration paths and explicit tests. Some tests cover an edge case of a broader path. The most useful unit for planning fixes is a finding ID.

| Scope | Measure | Weighted fit | Applicable pairs | Failed pairs |
|---|---|---:|---:|---:|
| Schema | Representation | 100.00% | 3,784 | 0 |
| Schema | Discovery | 98.18% | 3,784 | 64 |
| Schema | Generation | 99.96% | 3,094 | 3 |
| Schema and application contract | Representation | 99.38% | 4,390 | 37 |
| Schema and application contract | Discovery | 89.31% | 4,353 | 610 |
| Schema and application contract | Generation | 99.84% | 3,133 | 13 |

These are **design estimates for the selected requirements**. They assume a competent dialect adapter with the required bindings. Live checks below cover selected PostgreSQL and SQLite behavior. The JSON Schema, importers, SQL generators and viewers have their own implementation status. A green score gives no assurance that a particular tool implements the syntax.

Use Gaps to filter 610 distinct failing provider and requirement pairs by scope and stage. One pair can fail several stages. Findings gives causes, fixes and acceptance tests. Profiles identifies a check for each provider. The 610 pairs map to 21 finding IDs, including the historical controls.

## Schema regression checks

Run [`node compatibility/audit-examples.cjs`](audit-examples.cjs) from the repository root to check YAML and JSON examples in this directory's Markdown files. The audit supplies the surrounding declaration, provider context and referenced objects for excerpts. It checks declared SQL read targets in [G19](gap-examples.md#g19), [W06](gap-examples.md#w06) and [W07](gap-examples.md#w07). It does not execute vendor commands.

Of 290 blocks, 23 contain source comments alone. The structural schema accepts 251 fragments and rejects 16 intentionally superseded forms in the [foreign key design comparison](foreign-key-options.md). The 21 other historical comparison fragments stop at structural validation. Among the remaining 230 examples, 222 pass semantic validation. Eight must fail for specific reasons. Six [G09](gap-examples.md#g09) drafts omit the parent, [G07](gap-examples.md#g07) treats a wildcard as a local property and [G15](gap-examples.md#g15) places a provider-wide lookup on one owner.

| Test | Profiles | Current declaration | What to verify |
|---|---|---|---|
| [G02](gap-examples.md#g02) | PostgreSQL, Supabase, TimescaleDB | `unique: [true, {deferrable: true}]` | Preserve both constraints and their separate deferral settings. |
| [G03](gap-examples.md#g03) | SQL Server | `method: clustered columnstore` | Omit the implicit key list. Reject an empty array and missing ordinary index keys. |

Supabase and TimescaleDB inherit the PostgreSQL assessment for ordinary PostgreSQL tables. Their managed environments and hypertable restrictions were not tested. No row implies that an untested dialect rejects the same case.

### Foreign key retest

The foreign key and parent key changes account for 23 resolved pairs. G01 closes four repeated-source cases, G04 closes 17 ordering cases, and G21 and G22 close one SQLite case each. The 23 generation failures removed include six that also affected representation and discovery. Do not sum those stage counts.

```yaml
# FOREIGN KEY(x,x) REFERENCES parent(a,b)
properties:
  x:
    type: int
    foreignKeys:
      parent:
        references:
          - x: "#/tables/parent/properties/a"
          - x: "#/tables/parent/properties/b"
```

[PostgreSQL constraint ordinals](https://www.postgresql.org/docs/17/catalog-pg-constraint.html) and [SQLite foreign key metadata](https://www.sqlite.org/pragma.html#pragma_foreign_key_list) preserve the two occurrences. The first source owns the only declaration. Array order survives object reordering. G20 continues to pass with reversed targets.

**G09 remains open for discovery.** PostgreSQL, Supabase, TimescaleDB and SQLite can preserve a reference to a parent without a column list. A fragment missing the parent cannot establish the target columns. Supply the parent and verify primary-key order before generation. See the [worked example](gap-examples.md#g09).

### Unique constraints and repeated members

```sql
-- PostgreSQL
CREATE TABLE rules(id int, UNIQUE(id), UNIQUE(id) DEFERRABLE);

-- SQLite
CREATE TABLE p(a,b, PRIMARY KEY(a,b), UNIQUE(a,a));
CREATE TABLE t(x,y, FOREIGN KEY(x,y) REFERENCES p(a,a));
```

The PostgreSQL catalog retained two constraints with different deferrability. A catalog import can use the generated physical names. Importing the original DDL instead preserves both anonymous rules in the property array. In SQLite the unique index retains two positions for `a`. Collapsing it to a single-property flag breaks the referenced tuple. The probe verifies the two positions and inserts a valid child with foreign keys enabled.

### Keyless SQL Server index

```sql
CREATE CLUSTERED COLUMNSTORE INDEX ix ON dbo.T;
```

[SQL Server's syntax](https://learn.microsoft.com/en-us/sql/t-sql/statements/create-columnstore-index-transact-sql?view=sql-server-ver17) distinguishes a clustered columnstore from an explicit nonclustered column list. G03 uses the documented implicit scope. A live SQL Server test of automatic coverage after adding a column is still pending. A complete CREATE INDEX statement cannot be placed in `$ext`. Moving an ordinary owned index to a generic catch-all vendor resource would hide its ownership and shared semantics.

## Remaining generation gaps

All three schema generation failures concern write semantics (W17). Cassandra, HBase and InfluxDB expose distinctions between assignment, absence, clearing or merged values that ordinary nullability cannot reconstruct. Preserve write intent in commands and test it separately from DDL. The latter three cases are behavioral limits, not missing SQL clauses.

**G17 and W16 account for 10 additional contract generation failures on five profiles.** A reference to an external validator describes the desired contract. It cannot prove database-wide enforcement if a direct writer bypasses the application. Check the validator deployment and every permitted write route, or narrow the guarantee to a named operation.

## Remaining discovery gaps

| Evidence missing | Finding IDs | Schema pairs | Action |
|---|---|---:|---|
| Authored constraint name | G05 | 12 | Retain known physical names. Reserve explicit names and sort colliding tuples deterministically before suffixing. |
| Parent missing from an input fragment | G09 | 4 | Resolve the referenced primary key from the composed schema before assigning field pointers. |
| External routine or aggregate implementation | W12 | 19 | Pin runtime, module and implementation identity. Verify registration on a clean target. |
| Key pattern or expiry policy inferred from instances | W13, W14 | 12 | Supply a reviewed template and expected lifecycle. A live countdown cannot recover the original TTL policy. |
| Dynamic fields inferred from samples | W15 | 14 | Preserve declared members and set `additionalProperties: true` for open records. Add an unseen field in acceptance tests. |
| Historical write distinctions lost by storage | W17 | 3 | Verify write paths independently. Do not claim reconstruction of the original operation. |

The other 546 discovery failures are contract or authoring requirements. Their most common causes are absent application operations, command bindings, codecs, stable IDs and validation agreements. A second schema scan cannot recover independent application decisions. Compose explicit declarations in the same DBAPI document.

**G19 is outside DBAPI scope.** The baseline retains 37 caller-only cases for comparability. The SQL returns no rows for equal or reversed bounds. Any rule requiring the lower bound to be smaller belongs in the calling application or workflow. Preserve the query and both bindings unchanged.

## Cases already representable with care

- **G06–G08.** A [MongoDB view](https://www.mongodb.com/docs/manual/reference/command/create/) needs an input collection as well as a pipeline. Use `$ext` for `viewOn`, `$query` for stages and explicit dependencies for secondary collections. Use a provider expression for the [wildcard term](https://www.mongodb.com/docs/manual/core/indexes/index-types/index-wildcard/create-wildcard-index-all-fields/). Preserve [BSON field order](https://www.mongodb.com/docs/manual/core/document/#field-order) using ordered terms or an exact source encoding where order matters.
- **G11 and G16.** Enum labels define order. A pointer to array index 1 can change meaning after inserting an earlier label. Compare by label, verify dependent references and allow a provider-supported empty enum. See [PostgreSQL enum types](https://www.postgresql.org/docs/17/datatype-enum.html).
- **G12–G13.** Removing entity-level keys does not remove physical routing. Preserve [DynamoDB HASH and RANGE roles](https://docs.aws.amazon.com/amazondynamodb/latest/APIReference/API_CreateTable.html) per table and secondary index. Split [Cassandra partition tuples and clustering columns](https://cassandra.apache.org/doc/latest/cassandra/developing/cql/ddl.html) before mapping them to partitioning and layout.
- **G14.** Keep [ClickHouse ALIAS and MATERIALIZED](https://clickhouse.com/docs/reference/statements/create/table) in the generation clause. Compare the stored definition and selected columns. Both may compute the same values.
- **G15.** A [Neo4j token lookup](https://neo4j.com/docs/cypher-manual/current/indexes/search-performance-indexes/create-indexes/) spans labels or relationship types. It has no single owner. A grouped resource can preserve it, unlike an ordinary owned index.
- **G18.** The PostgreSQL probe distinguished SQL NULL from JSON null using `IS NULL` and `jsonb_typeof`. Keep `default: null` for SQL NULL and use `$default: "'null'::jsonb"` for JSON null.
- **G20.** An ordinary reordered SQLite foreign key fits when each pair is explicit. Check the catalog sequence before and after round trip.

## How to interpret the baseline

The source evidence predates the adopted discovery and generation rules. The workbook preserves the original 48-case cohort in Retest. Discovery and Gaps reflect the current results. The historical examples retain original counts for comparison. Its counts remain available for comparison. The assessed revision had SHA-256 `a306278b50b5278e55f4f8dc8b70bd938e581d72ab714fcc0605750a01385963`. It retains the [prior measurement workbook](DBAPI-0.1.0-three-measures.xlsx) as an input because the original audit checks fixed addresses in that file. The current workbook supersedes it for design review.

- Baseline row references identify inherited applicability and rating inputs. They are estimates. The audit removed duplicate expression-wrapper rows and entity-level keys, consolidated enums, relocated foreign keys and updated defaults, constraint clauses, expression fields and index terms. New tests include both ordinary and exceptional declarations. Bracketed labels describe requirements and do not belong in YAML.
- The previous 196-topic rollup and these path-level scores have different denominators. Do not interpret the percentage difference as a regression trend. Frequently repeated metadata fields can raise the average. Always inspect the failed pairs before release.
- The original runtime addendum contained 12 unscored checks. Separate parameter validation is G19. Input inference belongs to W04–W08. The two flags alone cannot model every missing/null/write distinction. The previous watch list included MongoDB, BigQuery, Snowflake, PocketBase, Cassandra, HBase, Datomic, Elasticsearch, OpenSearch and InfluxDB. Recheck using commands and provider rules. Remote URI fetching is a resolver capability. Local composition and pointer tests are outside the schema score.
- Each provider score equals passing paths divided by applicable paths. Native, expression and extension fit receive equal credit. NA receives no vote. Project fit averages those ratios with a 60% PostgreSQL allocation. The other 36 share the balance proportionally using the baseline counts and a 64-unit fallback for seven unlisted profiles. This is a project scenario. Equal-provider fit is also available. Each path row renormalizes over applicable providers.
- The source inventory provides coverage boundaries. Names under `extensions` in the inventory are candidate group names. A working handler, external code or permission to discover every resource has not been established. An absent term in Definitions indicates no inventoried entry for that combination. NA in a stage matrix means that the defined test is outside the scoring scope there.
- The review does not certify every vendor version, plugin or DDL permutation. The additional provider references are entry points for follow-up tests. Version, edition and installed extensions can change applicability.

Run `python3 compatibility/verify.py` from the DBAPI directory to reconcile the saved workbook, inventory, scores and failed cells. Run `node compatibility/probes.cjs` with the repository dependencies and Python 3 to repeat the in-memory database probes. The probes check the source engines, independently of converter behavior.

## Provider review register

Each count below includes schema requirements only. Columns R, D and G give the number of failed path tests. Zero means no failure in this sample. The provider links identify source material for each profile.

| Provider | Inventory entries | R | D | G | Definition to verify |
|---|---:|---:|---:|---:|---|
| [PostgreSQL 17](https://www.postgresql.org/docs/17/sql-commands.html) | 61 | 0 | 2 | 0 | Use ordered property pairs. PostgreSQL retains duplicate source positions and separately deferrable unique rules. Block silent merging. |
| [ClickHouse](https://clickhouse.com/docs/sql-reference/statements/create) | 46 | 0 | 0 | 0 | Keep layout.primaryKey distinct from orderBy. Verify ALIAS and MATERIALIZED against SHOW CREATE and keep GRANULARITY with its skipping index. |
| [MongoDB](https://www.mongodb.com/docs/manual/reference/command/) | 41 | 0 | 0 | 0 | Retain viewOn separately from the ordered pipeline. Preserve wildcard projections and BSON order. Do not infer a closed validator from scanned records. |
| [Redis](https://redis.io/docs/latest/commands/) | 36 | 0 | 7 | 0 | Keep the key template and typed arguments explicit. Describe multi-prefix FT.CREATE as a standalone search resource. TTL observations cannot establish an expiry policy. |
| [SQLite](https://www.sqlite.org/lang.html) | 26 | 0 | 4 | 0 | Check both source and target ordinals, including repeated columns. Preserve STRICT and WITHOUT ROWID as owner clauses and compare table_xinfo. |
| [MySQL 8.4](https://dev.mysql.com/doc/refman/8.4/en/sql-data-definition-statements.html) | 33 | 0 | 1 | 0 | Keep the prefix in the complete `$keys` term. Preserve invisible indexes, inline ENUM labels and AUTO_INCREMENT settings. |
| [MariaDB](https://mariadb.com/docs/server/reference/sql-structure/sequences/create-sequence) | 33 | 0 | 1 | 0 | Preserve the period and history behavior separately from ordinary timestamps. Keep ignored index syntax in the dialect when it differs from visibility. |
| [Microsoft SQL Server](https://learn.microsoft.com/en-us/sql/t-sql/statements/statements?view=sql-server-ver17) | 56 | 0 | 2 | 0 | Omit keys for a clustered columnstore. Preserve history targets, default constraint names and predicates on filtered indexes separately. |
| [Oracle Database 21c](https://docs.oracle.com/en/database/oracle/oracle-database/21/sqlrf/toc.htm) | 53 | 0 | 0 | 0 | Distinguish package specification from implementation. Capture ENABLE NOVALIDATE separately from optimizer reliance and enforcement on new writes. |
| [IBM Db2 LUW](https://www.ibm.com/docs/en/db2/11.5.x?topic=elements-identifiers) | 39 | 0 | 1 | 0 | Qualify object identities by schema. Retain associated type, materialized query refresh and statistical objects as distinct declarations. |
| [DuckDB](https://duckdb.org/docs/sql/statements/create_macro) | 27 | 0 | 3 | 0 | Preserve scalar and table macro signatures and bodies. Recreating a host UDF needs the host registration and implementation. |
| [H2](https://h2database.com/html/commands.html) | 26 | 0 | 4 | 0 | Recreate aliases from declared Java bindings. An alias name cannot establish that the referenced class is available. |
| [Microsoft Access](https://learn.microsoft.com/en-us/office/client-developer/access/desktop-database-reference/data-definition-language) | 19 | 0 | 1 | 0 | Preserve QueryDef parameter order and query kind. Linked table definitions need a binding to a separately provisioned data source. |
| [CockroachDB](https://www.cockroachlabs.com/docs/stable/sql-statements) | 31 | 0 | 1 | 0 | Keep locality clauses, hash shard settings and STORING columns. Omit derived hidden columns only with proof of ownership. |
| [Supabase](https://supabase.com/docs/guides/api) | 12 | 0 | 2 | 0 | Derive relations from actual constraints. Schema exposure, RPC authorization and permitted application calls require separate service evidence. |
| [BigQuery](https://docs.cloud.google.com/bigquery/docs/primary-foreign-keys) | 30 | 0 | 0 | 0 | Keep key declarations separate from enforced uniqueness. Preserve partition expressions, clustering and authorized-view access independently. |
| [Snowflake](https://docs.snowflake.com/en/sql-reference/constraints-overview) | 44 | 0 | 1 | 0 | Resolve standard versus hybrid table type before inferring constraint enforcement. Keep streams, stages and policy bindings individually addressable. |
| [Databricks SQL](https://docs.databricks.com/aws/en/tables/constraints) | 33 | 0 | 0 | 0 | Preserve catalog and schema boundaries for tables, volumes and external locations. Distinguish informational key declarations from enforced checks. |
| [Amazon Redshift](https://docs.aws.amazon.com/redshift/latest/dg/t_Defining_constraints.html) | 29 | 0 | 1 | 0 | Keep distribution style, encoding and ordered sort terms. A declared primary key alone cannot prove row uniqueness. |
| [Valkey](https://valkey.io/commands/) | 23 | 0 | 7 | 0 | Describe key patterns independently of observed keys. Persist a function library definition and distinguish it from transient script cache entries. |
| [Amazon DynamoDB](https://docs.aws.amazon.com/amazondynamodb/latest/APIReference/API_CreateTable.html) | 15 | 0 | 2 | 0 | Retain HASH and RANGE roles separately for each index. Projection and throughput settings belong to that index. Non-key attributes may lack catalog evidence. |
| [Cloud Firestore](https://firebase.google.com/docs/firestore/data-model) | 18 | 0 | 2 | 0 | Scope composite indexes and field overrides to collection groups. Document paths alone cannot establish rules or all accepted shapes. |
| [Firebase Realtime Database](https://firebase.google.com/docs/database/security/core-syntax) | 10 | 0 | 0 | 0 | Preserve nested .read, .write and .validate with wildcard bindings and inherited scope. A flat grant list loses parent rules. |
| [Azure Cosmos DB for NoSQL](https://learn.microsoft.com/en-us/azure/cosmos-db/unique-keys) | 21 | 0 | 2 | 0 | Preserve hierarchical partition path order, indexing policy and uniqueness scope. Partition-scoped uniqueness cannot be promoted to global uniqueness. |
| [PocketBase](https://pocketbase.io/docs/api-rules-and-filters/) | 19 | 0 | 0 | 0 | Keep the difference between locked, public and conditional API rules. Preserve relation targets and distinguish base, auth and view collections. |
| [Couchbase](https://docs.couchbase.com/server/current/n1ql/n1ql-language-reference/createprimaryindex.html) | 16 | 0 | 2 | 0 | A primary index without explicit fields needs a provider resource. Keep partial predicates separate from array key expressions and index options. |
| [CouchDB](https://docs.couchdb.org/en/stable/ddocs/ddocs.html) | 16 | 0 | 2 | 0 | Group map and reduce functions with their design document. Keep validate_doc_update distinct from a query filter and preserve the JavaScript source. |
| [Apache Cassandra](https://cassandra.apache.org/doc/latest/cassandra/developing/cql/ddl.html) | 21 | 0 | 3 | 1 | Separate the composite partition key from ordered clustering columns. Null and tombstone behavior requires write tests beyond the schema. |
| [Apache HBase](https://hbase.apache.org/book.html) | 14 | 0 | 2 | 1 | Store family descriptors and TTL separately from qualifier patterns. A finite sample of qualifiers cannot establish a full column schema. |
| [Neo4j](https://neo4j.com/docs/cypher-manual/current/schema/) | 22 | 0 | 3 | 0 | Use a root resource for label and relationship token lookups. Preserve full-text indexes spanning labels with all dependencies. |
| [Datomic](https://docs.datomic.com/schema/identity.html) | 17 | 0 | 2 | 0 | Preserve cardinality, component references and identity versus value uniqueness using the attribute definition. Keep EDN tags and symbols intact. |
| [Elasticsearch](https://www.elastic.co/docs/api/doc/elasticsearch/operation/operation-indices-create) | 27 | 0 | 0 | 0 | Retain component template precedence and alias routing. Preserve analyzer definitions on their owner and query scripts in their actual language. |
| [OpenSearch](https://docs.opensearch.org/latest/api-reference/index-apis/create-index/) | 23 | 0 | 0 | 0 | Retain the ordered processor chain, failure paths and ISM policy attachment. Resolve plugin prerequisites before emitting vector settings. |
| [Qdrant](https://qdrant.tech/documentation/concepts/collections/) | 12 | 0 | 2 | 0 | Keep each named vector, distance function and dimension together. Payload indexes cannot prove database-wide document validation. |
| [Milvus](https://milvus.io/docs/schema.md) | 17 | 0 | 0 | 0 | Keep the primary field distinct from partition and clustering keys. Preserve dynamic-field settings, vector dimensions and analyzer options. |
| [InfluxDB 3 Core](https://docs.influxdata.com/influxdb3/core/admin/databases/) | 10 | 0 | 2 | 1 | Preserve tags, timestamp and field roles. Repeated point writes can collapse history. Keep cache definitions separate from cached contents. |
| [TimescaleDB](https://docs.timescale.com/use-timescale/latest/hypertables/) | 13 | 0 | 2 | 0 | Keep the hypertable linked to its base table. Distinguish partition dimensions, retention policy, continuous aggregate and scheduler job from derived chunks. |

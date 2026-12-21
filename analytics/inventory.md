# Database declaration inventory

[DBAPI specification](../SPEC.md) · [PostgreSQL JSONB](../examples/postgresql/schema.dbapi.yaml) · [Structured data](inventory.json)

The baseline is every named option in the [2026 Stack Overflow database question](https://survey.stackoverflow.co/2026/technology/data/databases), excluding “Other”. Added Couchbase, CouchDB, HBase, OpenSearch, Qdrant, Milvus and TimescaleDB to cover distinct declaration patterns. This measures developer exposure. It does not rank production installations.

Each heading links to its primary documentation. Examples are independent fragments or API sketches with assumed prerequisites. The inventory includes named objects, attached clauses, implicit structures and application conventions because all can change what clients may ask or observe. Roles group by purpose, not by whether CREATE exists. An omitted role means unlisted. 989 entries include variants and options, so counts cannot measure feature parity. Versions are explicit where pinned. Other profiles follow the linked documentation and can combine edition-specific or optional features. Only the PostgreSQL worked example has executable checks.

Excluded from systematic coverage are per-record instances, built-in function and type catalogs, physical infrastructure, backup, replication administration, credentials, transient query-local names and arbitrary plugin-defined objects. Some boundary objects appear where they change resolution, visibility or results. Vendor references are starting points for each profile, not feature-by-feature certification.

| Role | Meaning | Profiles listing it |
|---|---|---:|
| scope | Name resolution boundary | 37 |
| store | Queryable data or logical family of instances | 37 |
| field | Addressable member, path or key component | 36 |
| type | Value representation or reusable domain | 12 |
| rule | Integrity or validation declaration | 25 |
| access | Physical organization or lookup path | 32 |
| derived | Computed or redirected read surface | 26 |
| call | Callable, expression or program binding | 28 |
| generator | Value source | 10 |
| effect | Write, maintenance, event or retention behavior | 23 |
| policy | Authorization and visibility | 25 |
| binding | External, extension or configuration dependency | 18 |
| search | Search definition or analysis component | 6 |

[PostgreSQL 17](#db1) · [ClickHouse](#db2) · [MongoDB](#db3) · [Redis](#db4) · [SQLite](#db5) · [MySQL 8.4](#db6) · [MariaDB](#db7) · [Microsoft SQL Server](#db8) · [Oracle Database 21c](#db9) · [IBM Db2 LUW](#db10) · [DuckDB](#db11) · [H2](#db12) · [Microsoft Access](#db13) · [CockroachDB](#db14) · [Supabase](#db15) · [BigQuery](#db16) · [Snowflake](#db17) · [Databricks SQL](#db18) · [Amazon Redshift](#db19) · [Valkey](#db20) · [Amazon DynamoDB](#db21) · [Cloud Firestore](#db22) · [Firebase Realtime Database](#db23) · [Azure Cosmos DB for NoSQL](#db24) · [PocketBase](#db25) · [Couchbase](#db26) · [CouchDB](#db27) · [Apache Cassandra](#db28) · [Apache HBase](#db29) · [Neo4j](#db30) · [Datomic](#db31) · [Elasticsearch](#db32) · [OpenSearch](#db33) · [Qdrant](#db34) · [Milvus](#db35) · [InfluxDB 3 Core](#db36) · [TimescaleDB](#db37)

<a id="db1"></a>

## 1. [PostgreSQL 17](https://www.postgresql.org/docs/17/sql-commands.html)

SQL, PL/pgSQL and extension DDL

| Role | Native forms and contract members |
|---|---|
| scope | database, schema |
| store | table, partitioned table, partition, foreign table, temporary table, unlogged table |
| field | column, generated column, identity column |
| type | enum, domain, composite, range, multirange, base type, shell type, array type, table row type, collation |
| rule | primary key, unique, exclusion, foreign key, check, not null, domain check |
| access | index, partitioned index, operator class, operator family, extended statistics |
| derived | view, materialized view |
| call | function, procedure, aggregate, operator, cast, conversion, language, transform |
| generator | sequence |
| effect | trigger, event trigger, rewrite rule |
| policy | row security policy, role, grant, default privileges |
| binding | extension, foreign data wrapper, server, user mapping, publication, subscription |
| search | text search configuration, dictionary, parser, template |

Declaration → use

```text
CREATE TYPE sales.state AS ENUM ('new','paid')
SELECT 'new'::sales.state
```

Resolve routines by schema and input signature. Track implicit row types and constraint-owned indexes as generated dependencies. Preserve enum order, partial predicates, expression keys, INCLUDE and NULLS NOT DISTINCT. [Catalog map](https://www.postgresql.org/docs/17/catalogs-overview.html) and [type forms](https://www.postgresql.org/docs/17/sql-createtype.html).

<a id="db2"></a>

## 2. [ClickHouse](https://clickhouse.com/docs/sql-reference/statements/create)

ClickHouse SQL

| Role | Native forms and contract members |
|---|---|
| scope | database |
| store | table, temporary table, distributed table |
| field | column, DEFAULT column, MATERIALIZED column, ALIAS column, EPHEMERAL column, subcolumn |
| type | Enum8, Enum16, Nullable, LowCardinality, Nested, Array, Tuple, Map, aggregate state |
| rule | CHECK, ASSUME |
| access | sorting key, sparse primary key, partition expression, sampling key, skipping index, projection, codec |
| derived | view, parameterized view, incremental materialized view, refreshable materialized view, dictionary |
| call | SQL UDF, executable UDF, table function |
| policy | row policy, role, grant, settings profile, quota |
| binding | named collection, table engine, database engine |
| effect | table TTL, column TTL |

Declaration → use

```text
CREATE TABLE events (id UInt64) ENGINE = MergeTree ORDER BY id
SELECT id FROM events
```

A sorting key does not promise uniqueness. Preserve dictionary lookup keys, target table and insert versus scheduled refresh. [MergeTree](https://clickhouse.com/docs/engines/table-engines/mergetree-family/mergetree), [views](https://clickhouse.com/docs/sql-reference/statements/create/view), [inline enum codes](https://clickhouse.com/docs/sql-reference/data-types/enum).

<a id="db3"></a>

## 3. [MongoDB](https://www.mongodb.com/docs/manual/reference/command/)

BSON commands, aggregation expressions and validator DSL

| Role | Native forms and contract members |
|---|---|
| scope | database |
| store | collection, clustered collection, capped collection, time series collection, GridFS files and chunks convention |
| field | BSON field path, nested document, array element, timeField, metaField |
| rule | validator, $jsonSchema, $expr, required path, inline enum, validationLevel, validationAction |
| access | _id index, single field index, compound index, multikey behavior, wildcard index, text index, geospatial index, hashed index, TTL index, partial index, sparse index, unique index, clustered key, shard key |
| derived | standard view, aggregation output collection |
| search | Search index, Vector Search index, analyzer |
| policy | role, privilege |
| binding | default collation, encrypted fields configuration |

Declaration → use

```text
db.createCollection("orders",{validator:{$jsonSchema:{required:["state"]}}})
db.orders.find({state:"new"})
```

Required alone permits null. A validator can warn or ignore existing invalid documents. Preserve BSON types and ordered index keys. A stored pipeline view differs from output maintained by $merge. [Validation](https://www.mongodb.com/docs/manual/core/schema-validation/), [views](https://www.mongodb.com/docs/manual/core/views/), [indexes](https://www.mongodb.com/docs/manual/reference/command/createIndexes/).

<a id="db4"></a>

## 4. [Redis](https://redis.io/docs/latest/commands/)

RESP commands, Lua libraries and optional Search

| Role | Native forms and contract members |
|---|---|
| scope | logical database |
| store | key pattern, string, hash, list, set, sorted set, stream, bitmap encoding, bitfield encoding, HyperLogLog, geospatial sorted set, JSON document, time series, probabilistic structure |
| field | hash field, JSON path, stream entry field, sorted set member and score |
| search | search index, alias, indexed field, vector field, synonym group, spellcheck dictionary |
| call | function library, function, cached script |
| effect | expiration, hash field expiration, stream consumer group, stream trimming, Pub/Sub channel pattern |
| policy | ACL user, key permission pattern, channel permission pattern |

Declaration → use

```text
FT.CREATE idx ON HASH PREFIX 1 order: SCHEMA state TAG
FT.SEARCH idx @state:{new}
```

Search requires the feature. Key shapes and channel payloads are external contracts. TTL is native per instance. Keep the key encoder separate from cluster hash tags. Scripts in cache lack durable library identity. [Keys](https://redis.io/docs/latest/develop/using-commands/keyspace/), [functions](https://redis.io/docs/latest/develop/programmability/functions-intro/), [FT.CREATE](https://redis.io/docs/latest/commands/ft.create/).

<a id="db5"></a>

## 5. [SQLite](https://www.sqlite.org/lang.html)

SQL and connection APIs

| Role | Native forms and contract members |
|---|---|
| scope | main, temp, attached database |
| store | table, STRICT table, WITHOUT ROWID table, virtual table, shadow table |
| field | column, generated column, rowid |
| rule | primary key, unique, foreign key, check, not null |
| access | index, partial index, expression index |
| derived | view |
| effect | trigger |
| call | registered function, aggregate, window function, collation |
| binding | virtual table module |

Declaration → use

```text
CREATE TABLE t(id INTEGER PRIMARY KEY)
SELECT rowid FROM t
```

Preserve exact declared type and affinity. Distinguish rowid aliases, connection registrations, foreign key settings and extension modules such as FTS5.

<a id="db6"></a>

## 6. [MySQL 8.4](https://dev.mysql.com/doc/refman/8.4/en/sql-data-definition-statements.html)

SQL and stored programs

| Role | Native forms and contract members |
|---|---|
| scope | database or schema |
| store | table, temporary table, partition, subpartition |
| field | column, generated column, invisible column |
| type | inline ENUM, SET, character set, collation |
| rule | primary key, unique, foreign key, check, not null |
| access | index, functional key part, fulltext index, spatial index, invisible index, multi-valued index |
| derived | view |
| call | procedure, stored function, loadable function |
| effect | trigger, scheduled event |
| generator | AUTO_INCREMENT |
| policy | role, grant, definer context |

Declaration → use

```text
CREATE TABLE t(s ENUM('new','paid'))
SELECT s FROM t ORDER BY s
```

Enum ordinal and collation affect sorting. Capture SQL mode, engine, enforced flags, prefix lengths and definer privileges.

<a id="db7"></a>

## 7. [MariaDB](https://mariadb.com/docs/server/reference/sql-structure/sequences/create-sequence)

SQL and stored programs

| Role | Native forms and contract members |
|---|---|
| scope | database |
| store | table, temporary table, system-versioned table, partition |
| field | column, virtual column, persistent column, period |
| type | inline ENUM, SET, collation |
| rule | primary key, foreign key, unique, check, not null |
| access | index, spatial index, fulltext index, ignored index |
| derived | view |
| call | function, procedure, package, package body, aggregate function |
| effect | trigger, event |
| generator | sequence, AUTO_INCREMENT |
| policy | role, grant |

Declaration → use

```text
CREATE SEQUENCE ticket_seq
SELECT NEXT VALUE FOR ticket_seq
```

A sequence has independent identity. Keep temporal periods and package modes in the MariaDB profile. [SQL guide](https://mariadb.com/docs/server/mariadb-quickstart-guides/mariadb-sql-cheat-cheat-guide).

<a id="db8"></a>

## 8. [Microsoft SQL Server](https://learn.microsoft.com/en-us/sql/t-sql/statements/statements?view=sql-server-ver17)

T-SQL

| Role | Native forms and contract members |
|---|---|
| scope | database, schema |
| store | table, temporal history table, ledger table, graph node table, graph edge table, external table, temporary table, memory optimized table |
| field | column, computed column, identity, period |
| type | alias type, CLR type, table type, XML schema collection |
| rule | primary key, unique, foreign key, check, default constraint, edge constraint |
| access | clustered index, nonclustered index, filtered index, columnstore index, XML index, spatial index, fulltext catalog, fulltext index, statistics, partition function, partition scheme |
| derived | view, indexed view, synonym |
| call | scalar function, table-valued function, procedure, CLR aggregate |
| generator | sequence |
| effect | DML trigger, DDL trigger |
| policy | security policy, filter predicate, block predicate, mask, role, grant, deny |
| binding | assembly, external data source, external file format, linked server |

Declaration → use

```text
CREATE SYNONYM dbo.sales FOR archive.dbo.sales
SELECT * FROM dbo.sales
```

Resolve cross-database targets separately. Model indexed views through their unique clustered index. [Synonyms](https://learn.microsoft.com/en-us/sql/relational-databases/synonyms/create-synonyms?view=sql-server-ver17) and [policies](https://learn.microsoft.com/en-us/sql/relational-databases/system-catalog-views/sys-security-policies-transact-sql?view=sql-server-ver17).

<a id="db9"></a>

## 9. [Oracle Database 21c](https://docs.oracle.com/en/database/oracle/oracle-database/21/sqlrf/toc.htm)

SQL and PL/SQL

| Role | Native forms and contract members |
|---|---|
| scope | container, pluggable database, schema, edition |
| store | table, object table, nested table, index-organized table, external table, temporary table, partition, cluster |
| field | column, virtual column, identity |
| type | object type, type body, VARRAY, nested table type, package subtype |
| rule | primary key, unique, check, foreign key, REF constraint, not null |
| access | index, bitmap index, function-based index, domain index, indextype, materialized view log |
| derived | view, editioning view, materialized view, synonym, analytic view, attribute dimension, hierarchy |
| call | function, procedure, package, package body, method, operator, library |
| generator | sequence |
| effect | trigger |
| policy | role, grant, application context |
| binding | database link, directory |

Declaration → use

```text
CREATE SYNONYM orders FOR sales.orders
SELECT * FROM orders
```

Distinguish public and private resolution, remote links and editions. Package signatures can remain stable while bodies change. [Synonyms](https://docs.oracle.com/en/database/oracle/oracle-database/21/sqlrf/CREATE-SYNONYM.html).

<a id="db10"></a>

## 10. [IBM Db2 LUW](https://www.ibm.com/docs/en/db2/11.5.x?topic=elements-identifiers)

Db2 SQL and SQL PL

| Role | Native forms and contract members |
|---|---|
| scope | database, schema, module |
| store | table, typed table, temporary table, temporal table, partition |
| field | column, generated column, period |
| type | distinct type, structured type, array type, row type |
| rule | primary key, foreign key, unique, check, not null |
| access | index, index extension |
| derived | view, materialized query table, alias, nickname |
| call | procedure, function, method, global variable |
| generator | sequence |
| effect | trigger |
| policy | row permission, column mask, role, grant |
| binding | wrapper, server, user mapping |

Declaration → use

```text
CREATE ALIAS orders FOR sales.orders
SELECT * FROM orders
```

An [alias](https://www.ibm.com/docs/en/db2/11.5.x?topic=aliases-creating-database-object) resolves an object while a [nickname](https://www.ibm.com/docs/en/db2/11.5.x?topic=sources-registering-nicknames-db2-tables-views) binds a federated source. Preserve specific routine names.

<a id="db11"></a>

## 11. [DuckDB](https://duckdb.org/docs/sql/statements/create_macro)

SQL, extensions and host registrations

| Role | Native forms and contract members |
|---|---|
| scope | attached catalog, schema |
| store | table, temporary table |
| field | column, generated column |
| type | enum, struct, list, map, union, array, named type |
| rule | primary key, unique, foreign key, check, not null |
| access | index |
| derived | view |
| call | scalar macro, table macro, registered UDF, table function |
| generator | sequence |
| binding | secret reference, extension |

Declaration → use

```text
CREATE MACRO twice(x) AS x+x
SELECT twice(3)
```

Capture expansion and binding context. File readers can be query dependencies without catalog tables. [Enum types](https://duckdb.org/docs/sql/data_types/enum).

<a id="db12"></a>

## 12. [H2](https://h2database.com/html/commands.html)

SQL and Java integration

| Role | Native forms and contract members |
|---|---|
| scope | database, schema |
| store | table, temporary table, linked table |
| field | column, generated column, identity |
| type | domain, inline enum |
| rule | primary key, foreign key, unique, check, not null |
| access | index, spatial index |
| derived | view, synonym |
| call | alias, aggregate, constant |
| generator | sequence |
| effect | trigger |
| policy | role, grant |

Declaration → use

```text
CREATE CONSTANT tax VALUE 0.2
SELECT tax
```

An alias can invoke Java. Keep external method references and compatibility mode distinct from SQL bodies.

<a id="db13"></a>

## 13. [Microsoft Access](https://learn.microsoft.com/en-us/office/client-developer/access/desktop-database-reference/data-definition-language)

Access SQL, DAO and saved queries

| Role | Native forms and contract members |
|---|---|
| scope | database |
| store | table, linked table |
| field | field, AutoNumber |
| rule | primary key, foreign key, unique, required, validation rule |
| access | index |
| derived | view, saved SELECT QueryDef, crosstab query |
| call | procedure, parameter query, action query, pass-through query |
| binding | linked source |

Declaration → use

```text
CREATE VIEW active AS SELECT id FROM orders
SELECT * FROM active
```

Record ACE/Jet interface and parameter order. A saved action query can mutate data. [CREATE VIEW](https://learn.microsoft.com/en-us/office/client-developer/access/desktop-database-reference/create-view-statement-microsoft-access-sql).

<a id="db14"></a>

## 14. [CockroachDB](https://www.cockroachlabs.com/docs/stable/sql-statements)

Distributed SQL

| Role | Native forms and contract members |
|---|---|
| scope | database, schema |
| store | table, regional table, global table, temporary table |
| field | column, computed column, column family |
| type | enum, composite |
| rule | primary key, foreign key, check, unique, not null |
| access | secondary index, inverted index, hash-sharded index, partial index, expression index, STORING columns |
| derived | view, materialized view |
| generator | sequence |
| call | function, procedure |
| effect | changefeed, trigger |
| policy | role, grant |

Declaration → use

```text
CREATE TYPE mood AS ENUM ('ok','great')
SELECT 'ok'::mood
```

Preserve locality, region enums and distributed key layout. Gate PostgreSQL-compatible syntax by server release.

<a id="db15"></a>

## 15. [Supabase](https://supabase.com/docs/guides/api)

PostgreSQL DDL plus PostgREST configuration

| Role | Native forms and contract members |
|---|---|
| scope | exposed schema |
| store | PostgreSQL table |
| derived | view, embedded relationship |
| call | RPC function |
| rule | foreign key relationship |
| policy | RLS policy, role, grant, exposed schema allowlist |
| binding | Data API route, extension |

Declaration → use

```text
CREATE VIEW public.items AS SELECT id FROM public.orders
GET /rest/v1/items?select=id
```

Inherit PostgreSQL inventory for the deployed version. Derive routes from exposure, privileges and relationships. A declared relation alone cannot establish anonymous visibility.

<a id="db16"></a>

## 16. [BigQuery](https://cloud.google.com/bigquery/docs/reference/standard-sql/data-definition-language)

GoogleSQL DDL and service API

| Role | Native forms and contract members |
|---|---|
| scope | project, dataset |
| store | table, partition, external table, snapshot, clone, object table |
| field | column, repeated field, STRUCT path, default expression |
| rule | required mode, primary key, foreign key |
| access | clustering fields, search index, vector index |
| derived | view, authorized view, materialized view |
| call | function, table function, remote function, procedure |
| policy | row access policy, policy tag, data masking policy |
| binding | connection, model |

Declaration → use

```text
CREATE TABLE shop.t(id INT64)
SELECT id FROM shop.t
```

Preserve partition filters and repeated paths. [Primary and foreign keys](https://cloud.google.com/bigquery/docs/primary-foreign-keys) are unenforced optimizer assumptions.

<a id="db17"></a>

## 17. [Snowflake](https://docs.snowflake.com/en/sql-reference/sql-ddl-summary)

SQL and Snowpark bindings

| Role | Native forms and contract members |
|---|---|
| scope | database, schema |
| store | table, transient table, temporary table, external table, Iceberg table, hybrid table, stage |
| field | column, virtual column, identity |
| rule | not null, check, primary key, unique, foreign key |
| access | clustering key, hybrid table index, search optimization |
| derived | view, secure view, materialized view, dynamic table, stream |
| call | UDF, UDTF, procedure, external function |
| generator | sequence |
| effect | task, pipe, alert |
| policy | masking policy, row access policy, aggregation policy, projection policy, tag, role, grant |
| binding | file format, integration, share, stage reference |

Declaration → use

```text
CREATE STREAM changes ON TABLE orders
SELECT METADATA$ACTION FROM changes
```

A stream exposes changes relative to an offset. Distinguish dynamic refresh and table class before inferring [constraint enforcement](https://docs.snowflake.com/en/sql-reference/sql/create-table-constraint).

<a id="db18"></a>

## 18. [Databricks SQL](https://docs.databricks.com/aws/en/sql/language-manual/)

SQL and Unity Catalog

| Role | Native forms and contract members |
|---|---|
| scope | catalog, schema |
| store | managed table, external table, foreign table, streaming table, volume |
| field | column, generated column, identity, nested field |
| rule | not null, check, primary key, foreign key |
| access | partition column, clustering key, bloom filter index |
| derived | view, temporary view, materialized view, metric view |
| call | scalar function, table function, procedure |
| policy | row filter, column mask, grant, tag |
| binding | connection, external location, storage credential reference, share |

Declaration → use

```text
CREATE TABLE orders(id BIGINT) USING DELTA
SELECT id FROM orders
```

Record runtime, format and pipeline ownership. A refreshable result and a streaming target have different maintenance semantics. [Tables and views](https://docs.databricks.com/aws/en/data-engineering/tables-views).

<a id="db19"></a>

## 19. [Amazon Redshift](https://docs.aws.amazon.com/redshift/latest/dg/c_SQL_commands.html)

SQL and Spectrum

| Role | Native forms and contract members |
|---|---|
| scope | database, schema, external schema |
| store | table, temporary table, external table |
| field | column, SUPER path, identity |
| rule | not null, primary key, foreign key, unique |
| access | sort key, distribution key, compression encoding |
| derived | view, late-binding view, materialized view |
| call | function, external function, procedure |
| policy | masking policy, RLS policy, role, grant |
| binding | datashare, model, external catalog |

Declaration → use

```text
CREATE TABLE t(id BIGINT) DISTKEY(id)
SELECT id FROM t
```

Do not infer uniqueness from distribution or informational keys. A late-binding view can defer resolution until use.

<a id="db20"></a>

## 20. [Valkey](https://valkey.io/commands/)

RESP commands and modules

| Role | Native forms and contract members |
|---|---|
| scope | logical database |
| store | key pattern, string, hash, list, set, sorted set, stream, bitmap, HyperLogLog, geospatial encoding |
| field | hash field, member, stream field |
| call | function library, function, cached script |
| effect | expiration, consumer group, channel pattern |
| policy | ACL user, key pattern permission |
| binding | module |

Declaration → use

```text
HSET order:1 state new
HGET order:1 state
```

Writes create instances. Keep key families external and negotiate module features independently from Redis.

<a id="db21"></a>

## 21. [Amazon DynamoDB](https://docs.aws.amazon.com/amazondynamodb/latest/APIReference/API_CreateTable.html)

CreateTable JSON, key conditions and expressions

| Role | Native forms and contract members |
|---|---|
| scope | account, region |
| store | table, global table replica |
| field | partition key, sort key, document path, non-key attribute |
| access | global secondary index, local secondary index, key schema, projection |
| effect | stream, TTL attribute |
| policy | resource policy |

Declaration → use

```text
CreateTable with KeySchema and AttributeDefinitions
Query with TableName and IndexName
```

Only index and table key attributes belong in AttributeDefinitions. Preserve projection, access key order and consistency limits for each [secondary index](https://docs.aws.amazon.com/amazondynamodb/latest/developerguide/SecondaryIndexes.html).

<a id="db22"></a>

## 22. [Cloud Firestore](https://firebase.google.com/docs/firestore/data-model)

Document API, rules and index configuration

| Role | Native forms and contract members |
|---|---|
| scope | project, database |
| store | collection path, document path, subcollection, collection group |
| field | field path, map, array, reference, vector |
| access | single-field index, composite index, vector index, exemption |
| policy | rules match path, allow predicate, TTL field |

Declaration → use

```text
collection("orders").doc("a").set({state:"new"})
collectionGroup("orders").where("state","==","new")
```

Instances create paths implicitly. Separate rules from application schemas and distinguish collection versus collection-group [index scope](https://firebase.google.com/docs/firestore/query-data/index-overview).

<a id="db23"></a>

## 23. [Firebase Realtime Database](https://firebase.google.com/docs/database/security/core-syntax)

JSON tree API and rules

| Role | Native forms and contract members |
|---|---|
| scope | database instance |
| store | path template, keyed child |
| field | child path, priority |
| rule | .validate |
| policy | .read, .write, wildcard binding |
| access | .indexOn |

Declaration → use

```text
{ "rules": { "orders": { ".indexOn": ["state"] } } }
ref("orders").orderByChild("state")
```

A null write deletes a node. Rules are path predicates. Preserve inherited access and [index declarations](https://firebase.google.com/docs/database/security/indexing-data).

<a id="db24"></a>

## 24. [Azure Cosmos DB for NoSQL](https://learn.microsoft.com/en-us/azure/cosmos-db/resource-model)

Resource API, SQL queries and JavaScript

| Role | Native forms and contract members |
|---|---|
| scope | account, database |
| store | container |
| field | item id, path, partition key path, hierarchical partition key |
| rule | unique key policy |
| access | indexing policy, included path, excluded path, composite index, spatial index, vector index |
| call | stored procedure, UDF |
| effect | pre-trigger, post-trigger, TTL, change feed |
| binding | conflict resolution policy |

Declaration → use

```text
CreateContainer with id and partitionKey
SELECT c.id FROM c WHERE c.state = "new"
```

Point identity combines partition key and id. Triggers must be requested. Other Cosmos APIs need separate profiles.

<a id="db25"></a>

## 25. [PocketBase](https://pocketbase.io/docs/collections/)

Collection configuration, rules and SQLite

| Role | Native forms and contract members |
|---|---|
| scope | application |
| store | base collection, auth collection |
| field | system field, typed field, relation, select, file, JSON |
| rule | required, field validation |
| access | SQLite index |
| derived | view collection |
| policy | list rule, view rule, create rule, update rule, delete rule, manage rule |

Declaration → use

```text
Collection of type view with viewQuery
GET /api/collections/orders/records
```

A view collection exposes a read-only projection. Preserve relation multiplicity, auth fields and the difference between locked and public rules.

<a id="db26"></a>

## 26. [Couchbase](https://docs.couchbase.com/server/current/n1ql/n1ql-language-reference/index.html)

SQL++ and management APIs

| Role | Native forms and contract members |
|---|---|
| scope | bucket, scope |
| store | collection |
| field | document key, path, extended attribute |
| access | primary index, secondary index, array index, partial index, covering index |
| search | full text index, vector index |
| call | user-defined function |
| effect | expiration, eventing function |

Declaration → use

```text
CREATE PRIMARY INDEX ON shop.sales.orders
SELECT META(o).id FROM shop.sales.orders AS o
```

Use the full [keyspace](https://docs.couchbase.com/server/current/learn/data/scopes-and-collections.html). Distinguish MISSING from NULL.

<a id="db27"></a>

## 27. [CouchDB](https://docs.couchdb.org/en/stable/ddocs/ddocs.html)

HTTP design documents and Mango

| Role | Native forms and contract members |
|---|---|
| scope | database |
| store | design document, application document family |
| field | _id, _rev, attachment, JSON path |
| derived | map view, reduce view |
| access | Mango index |
| call | filter function, update handler, show function, list function |
| rule | validate_doc_update |
| policy | security object |

Declaration → use

```text
PUT /orders/_design/by_state
GET /orders/_design/by_state/_view/counts
```

A view name is local to a design document. Preserve reducer and emitted key shape. Check release availability of deprecated handlers.

<a id="db28"></a>

## 28. [Apache Cassandra](https://cassandra.apache.org/doc/latest/cassandra/developing/cql/ddl.html)

CQL

| Role | Native forms and contract members |
|---|---|
| scope | keyspace |
| store | table |
| field | static column, regular column, partition key component, clustering column |
| type | UDT, frozen type, tuple, collection, vector |
| access | secondary index, storage-attached index, clustering order |
| derived | materialized view |
| call | function, aggregate |
| effect | trigger, default TTL |
| policy | role, grant |

Declaration → use

```text
CREATE TABLE t(a int,b int,c int,PRIMARY KEY ((a,b),c))
SELECT c FROM t WHERE a=1 AND b=2
```

Preserve nested key grouping and order. A [view](https://cassandra.apache.org/doc/latest/cassandra/developing/cql/mvs.html) can change the lookup key. [Types](https://cassandra.apache.org/doc/latest/cassandra/developing/cql/types.html) carry update restrictions.

<a id="db29"></a>

## 29. [Apache HBase](https://hbase.apache.org/book.html)

Shell and descriptors

| Role | Native forms and contract members |
|---|---|
| scope | namespace |
| store | table, column family |
| field | row key, qualifier pattern, cell timestamp |
| access | split key, Bloom filter, block encoding |
| effect | versions, family TTL, coprocessor |
| policy | ACL, visibility label |

Declaration → use

```text
create 'orders', 'info'
get 'orders', '1', 'info:state'
```

Families are declared. Qualifiers can appear dynamically. Preserve byte encoding, row-key ordering and version selection.

<a id="db30"></a>

## 30. [Neo4j](https://neo4j.com/docs/cypher-manual/current/schema/)

Cypher and plugin APIs

| Role | Native forms and contract members |
|---|---|
| scope | database, database alias |
| store | node label, relationship type |
| field | property key, relationship start role, relationship end role |
| rule | uniqueness, existence, key constraint, property type constraint |
| access | range index, point index, text index, lookup index, vector index, fulltext index |
| call | procedure, user-defined function, aggregation function |
| policy | role, privilege |

Declaration → use

```text
CREATE CONSTRAINT order_id FOR (n:Order) REQUIRE n.id IS UNIQUE
MATCH (n:Order {id:1}) RETURN n
```

A label can be implicit and nodes may have multiple labels. Uniqueness alone permits missing values. Gate existence and key constraints by edition.

<a id="db31"></a>

## 31. [Datomic](https://docs.datomic.com/schema/schema-reference.html)

EDN transaction maps and Datalog

| Role | Native forms and contract members |
|---|---|
| scope | database |
| store | entity pattern |
| field | attribute, reference, component reference, tuple |
| type | value type, enum ident |
| rule | cardinality, uniqueness by identity, uniqueness by value, attribute predicate, entity spec |
| access | AVET indexing option, fulltext option |
| call | transaction function |
| effect | noHistory option |

Declaration → use

```text
{:db/ident :order/id :db/valueType :db.type/string :db/cardinality :db.cardinality/one}
[:find ?e :where [?e :order/id "a"]]
```

Attributes have independent identities. A keyword namespace does not impose a closed entity shape. Preserve upsert semantics and deployment-specific options.

<a id="db32"></a>

## 32. [Elasticsearch](https://www.elastic.co/docs/api/doc/elasticsearch/operation/operation-indices-create)

REST mappings, settings and templates

| Role | Native forms and contract members |
|---|---|
| scope | cluster |
| store | index, data stream, backing index |
| field | mapping field, object, nested field, multi-field, field alias, runtime field, dense vector |
| derived | index alias, data stream alias |
| search | analyzer, normalizer, tokenizer, token filter, character filter, similarity |
| binding | component template, index template, dynamic template |
| effect | ingest pipeline, lifecycle policy, transform |
| call | stored script, search template |

Declaration → use

```text
PUT /orders with mappings and settings
GET /orders/_search
```

The index stores documents. Preserve nested correlation, [read-time fields](https://www.elastic.co/docs/manage-data/data-store/mapping/runtime-fields) and [alias](https://www.elastic.co/docs/manage-data/data-store/aliases) filters, routing and write target.

<a id="db33"></a>

## 33. [OpenSearch](https://docs.opensearch.org/latest/api-reference/index-apis/create-index/)

REST mappings and plugins

| Role | Native forms and contract members |
|---|---|
| scope | cluster |
| store | index, data stream, backing index |
| field | mapping field, nested field, multi-field, alias field, knn_vector |
| derived | index alias |
| search | analyzer, normalizer, tokenizer, filter, similarity, search pipeline |
| binding | index template, component template, dynamic template |
| effect | ingest pipeline, ISM policy |
| call | stored script, search template |

Declaration → use

```text
PUT /orders with mappings
GET /orders/_search
```

Preserve plugin version, vector engine, metric, pipeline and [alias](https://docs.opensearch.org/latest/im-plugin/index-alias/) write routing separately.

<a id="db34"></a>

## 34. [Qdrant](https://qdrant.tech/documentation/concepts/collections/)

REST or gRPC collection configuration

| Role | Native forms and contract members |
|---|---|
| scope | cluster |
| store | collection, shard key |
| field | point id, named dense vector, sparse vector, multivector, payload path |
| access | HNSW configuration, payload index, quantization |
| derived | collection alias |

Declaration → use

```text
PUT /collections/items with vectors.size and vectors.distance
POST /collections/items/points/query
```

Record vector name, metric, size and comparator. A [payload index](https://qdrant.tech/documentation/concepts/indexing/) supports filtering without requiring a field on every point.

<a id="db35"></a>

## 35. [Milvus](https://milvus.io/docs/schema.md)

SDK or REST collection schema

| Role | Native forms and contract members |
|---|---|
| scope | database |
| store | collection, partition |
| field | primary field, scalar field, dense vector, sparse vector, dynamic field, partition key, clustering key |
| rule | primary key, nullable flag, default |
| access | vector index, scalar index |
| derived | alias |
| call | schema function |

Declaration → use

```text
create_collection with schema and index_params
search with collection_name and anns_field
```

Separate AutoID from vector fields, function output and dynamic metadata. Preserve [collection](https://milvus.io/docs/manage-collections.md) consistency and index parameters.

<a id="db36"></a>

## 36. [InfluxDB 3 Core](https://docs.influxdata.com/influxdb3/core/admin/databases/)

Line protocol, SQL and administrative API

| Role | Native forms and contract members |
|---|---|
| scope | database |
| store | table or measurement |
| field | tag, field, timestamp |
| access | tag and time key, last value cache, distinct value cache |
| effect | retention period, processing engine trigger |

Declaration → use

```text
weather,city=Rome temp=21.5
SELECT time,temp FROM weather WHERE city='Rome'
```

Writes can establish [schema](https://docs.influxdata.com/influxdb3/core/write-data/best-practices/schema-design/). Preserve timestamp precision and tag versus field roles. Keep v2 bucket and Flux concepts separate.

<a id="db37"></a>

## 37. [TimescaleDB](https://docs.timescale.com/use-timescale/latest/hypertables/)

PostgreSQL extension SQL

| Role | Native forms and contract members |
|---|---|
| scope | PostgreSQL schema |
| store | hypertable, chunk |
| field | time dimension, space dimension |
| access | hypertable index, segmentby, orderby |
| derived | continuous aggregate |
| effect | retention policy, refresh policy, compression policy, background job |

Declaration → use

```text
SELECT create_hypertable('events', by_range('ts'))
SELECT time_bucket('1 hour',ts),count(*) FROM events GROUP BY 1
```

Inherit PostgreSQL. Pin extension syntax. Keep generated chunks distinct from logical tables and capture [continuous aggregate](https://www.tigerdata.com/docs/use-timescale/latest/continuous-aggregates/) refresh windows.

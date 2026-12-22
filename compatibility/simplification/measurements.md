# DBAPI 0.1 compact declarations

All 71 composed documents passed validation and expanded to identical declaration trees after compact serialization. Together they occupy 136,180 bytes expanded and 129,647 bytes compact, a difference of 6,533 bytes (4.8%). These figures compare two supported forms of the same declarations, including files already written in compact form.

| Set | Documents | Changed | Expanded bytes | Compact bytes | Saved | Substitutions |
|---|---:|---:|---:|---:|---:|---|
| Profiles | 37 | 32 | 68346 | 64900 | 5.0% | type × 203, index × 9, term × 10, materialization × 1, result × 2, items × 1, from × 1, to × 1, enum × 1, check × 4, rowSecurity × 2, argument × 2, returns × 1, address × 2 |
| Other examples | 16 | 16 | 32907 | 31636 | 3.9% | type × 32, result × 14, term × 3, address × 3, rowSecurity × 1 |
| Catalog snapshots | 12 | 12 | 26647 | 25389 | 4.7% | type × 59, term × 28, materialization × 4, enum × 6 |
| Writers | 6 | 6 | 8280 | 7722 | 6.7% | type × 2, result × 10 |

The profiles contain 39 tables, 12 collections, 18 views, 41 operations, 1 function, 1 materialized view. Snapshot versions are related, so their counts are shown separately.

## Method

Run `node compatibility/simplification/pilot.cjs` from the package root. The script validates and composes each input, expands it, applies the [production compactor](../../tools/compact.mjs), serializes the result and expands the parsed YAML again. It checks equality with the initial expanded tree and verifies that a second compaction is identical. Both forms use the same 100-column YAML serializer. The split example uses a temporary copy of its shared schema for external pointer validation.

A substitution counts one declaration replaced with a shorter form. Moving refresh and storage out of materialization counts once, plus any nested storage simplifications. Changed counts documents with at least one substitution. The calculation excludes comments, include directives, input formatting and aliases. It measures serialized size, independent of engine compatibility or runtime verification.

## Per-document results

| Input | Expanded bytes | Compact bytes | Saved bytes | Substitutions |
|---|---:|---:|---:|---|
| [examples/access/schema.dbapi.yaml](../../examples/access/schema.dbapi.yaml) | 2121 | 1963 | 158 | type × 10, index × 1 |
| [examples/bigquery/orders.dbapi.yaml](../../examples/bigquery/orders.dbapi.yaml) | 1903 | 1822 | 81 | type × 2, result × 1 |
| [examples/bigquery/schema.dbapi.yaml](../../examples/bigquery/schema.dbapi.yaml) | 1831 | 1663 | 168 | type × 11, term × 2 |
| [examples/cassandra/schema.dbapi.yaml](../../examples/cassandra/schema.dbapi.yaml) | 1244 | 1174 | 70 | type × 4, term × 2 |
| [examples/clickhouse/orders.dbapi.yaml](../../examples/clickhouse/orders.dbapi.yaml) | 2166 | 2099 | 67 | term × 2, result × 1 |
| [examples/clickhouse/schema.dbapi.yaml](../../examples/clickhouse/schema.dbapi.yaml) | 2533 | 2386 | 147 | type × 6, term × 4, materialization × 1 |
| [examples/cockroachdb/schema.dbapi.yaml](../../examples/cockroachdb/schema.dbapi.yaml) | 2230 | 2090 | 140 | type × 10 |
| [examples/cosmosdb/schema.dbapi.yaml](../../examples/cosmosdb/schema.dbapi.yaml) | 1157 | 1115 | 42 | type × 3 |
| [examples/couchbase/schema.dbapi.yaml](../../examples/couchbase/schema.dbapi.yaml) | 1032 | 990 | 42 | type × 3 |
| [examples/couchdb/schema.dbapi.yaml](../../examples/couchdb/schema.dbapi.yaml) | 1311 | 1283 | 28 | type × 2 |
| [examples/databricks/schema.dbapi.yaml](../../examples/databricks/schema.dbapi.yaml) | 1604 | 1450 | 154 | type × 11 |
| [examples/datomic/schema.dbapi.yaml](../../examples/datomic/schema.dbapi.yaml) | 1049 | 1049 | 0 |  |
| [examples/db2/schema.dbapi.yaml](../../examples/db2/schema.dbapi.yaml) | 2228 | 2070 | 158 | type × 10, index × 1 |
| [examples/duckdb/schema.dbapi.yaml](../../examples/duckdb/schema.dbapi.yaml) | 2318 | 2160 | 158 | type × 10, index × 1 |
| [examples/dynamodb/orders.dbapi.yaml](../../examples/dynamodb/orders.dbapi.yaml) | 2511 | 2451 | 60 | term × 1, result × 1 |
| [examples/dynamodb/schema.dbapi.yaml](../../examples/dynamodb/schema.dbapi.yaml) | 1463 | 1449 | 14 | type × 1 |
| [examples/elasticsearch/orders.dbapi.yaml](../../examples/elasticsearch/orders.dbapi.yaml) | 2227 | 2174 | 53 | result × 1 |
| [examples/elasticsearch/schema.dbapi.yaml](../../examples/elasticsearch/schema.dbapi.yaml) | 1436 | 1436 | 0 |  |
| [examples/firebase/schema.dbapi.yaml](../../examples/firebase/schema.dbapi.yaml) | 1479 | 1465 | 14 | type × 1 |
| [examples/firestore/schema.dbapi.yaml](../../examples/firestore/schema.dbapi.yaml) | 1225 | 1183 | 42 | type × 3 |
| [examples/h2/schema.dbapi.yaml](../../examples/h2/schema.dbapi.yaml) | 2286 | 2128 | 158 | type × 10, index × 1 |
| [examples/hbase/schema.dbapi.yaml](../../examples/hbase/schema.dbapi.yaml) | 1311 | 1230 | 81 | type × 2, result × 1 |
| [examples/influxdb/schema.dbapi.yaml](../../examples/influxdb/schema.dbapi.yaml) | 1244 | 1177 | 67 | type × 1, result × 1 |
| [examples/mariadb/orders.dbapi.yaml](../../examples/mariadb/orders.dbapi.yaml) | 1994 | 1899 | 95 | type × 3, result × 1 |
| [examples/mariadb/schema.dbapi.yaml](../../examples/mariadb/schema.dbapi.yaml) | 2316 | 2158 | 158 | type × 10, index × 1 |
| [examples/milvus/schema.dbapi.yaml](../../examples/milvus/schema.dbapi.yaml) | 1386 | 1386 | 0 |  |
| [examples/mongodb/orders.dbapi.yaml](../../examples/mongodb/orders.dbapi.yaml) | 2740 | 2687 | 53 | result × 1 |
| [examples/mongodb/schema.dbapi.yaml](../../examples/mongodb/schema.dbapi.yaml) | 2001 | 1957 | 44 | items × 1, type × 2 |
| [examples/mysql/orders.dbapi.yaml](../../examples/mysql/orders.dbapi.yaml) | 1989 | 1894 | 95 | type × 3, result × 1 |
| [examples/mysql/schema.dbapi.yaml](../../examples/mysql/schema.dbapi.yaml) | 2313 | 2155 | 158 | type × 10, index × 1 |
| [examples/neo4j/schema.dbapi.yaml](../../examples/neo4j/schema.dbapi.yaml) | 1365 | 1279 | 86 | type × 5, from × 1, to × 1 |
| [examples/opensearch/schema.dbapi.yaml](../../examples/opensearch/schema.dbapi.yaml) | 1430 | 1430 | 0 |  |
| [examples/oracle/orders.dbapi.yaml](../../examples/oracle/orders.dbapi.yaml) | 2114 | 2019 | 95 | type × 3, result × 1 |
| [examples/oracle/schema.dbapi.yaml](../../examples/oracle/schema.dbapi.yaml) | 2441 | 2283 | 158 | type × 10, index × 1 |
| [examples/pocketbase/schema.dbapi.yaml](../../examples/pocketbase/schema.dbapi.yaml) | 1171 | 1171 | 0 |  |
| [examples/postgresql/orders.dbapi.yaml](../../examples/postgresql/orders.dbapi.yaml) | 2620 | 2525 | 95 | type × 3, result × 1 |
| [examples/postgresql/schema.dbapi.yaml](../../examples/postgresql/schema.dbapi.yaml) | 5186 | 4947 | 239 | enum × 1, type × 6, check × 4, rowSecurity × 1, argument × 2, returns × 1 |
| [examples/qdrant/schema.dbapi.yaml](../../examples/qdrant/schema.dbapi.yaml) | 1130 | 1102 | 28 | type × 2 |
| [examples/redis/orders.dbapi.yaml](../../examples/redis/orders.dbapi.yaml) | 2459 | 2390 | 69 | address × 1, result × 1 |
| [examples/redis/schema.dbapi.yaml](../../examples/redis/schema.dbapi.yaml) | 1747 | 1731 | 16 | address × 1 |
| [examples/redis/search.dbapi.yaml](../../examples/redis/search.dbapi.yaml) | 839 | 779 | 60 | address × 2, type × 2 |
| [examples/redshift/schema.dbapi.yaml](../../examples/redshift/schema.dbapi.yaml) | 1891 | 1737 | 154 | type × 11 |
| [examples/snowflake/schema.dbapi.yaml](../../examples/snowflake/schema.dbapi.yaml) | 1902 | 1734 | 168 | type × 11, term × 2 |
| [examples/split/dbapi.yaml](../../examples/split/dbapi.yaml) | 1904 | 1809 | 95 | type × 3, result × 1 |
| [examples/sqlite/orders.dbapi.yaml](../../examples/sqlite/orders.dbapi.yaml) | 1918 | 1823 | 95 | type × 3, result × 1 |
| [examples/sqlite/schema.dbapi.yaml](../../examples/sqlite/schema.dbapi.yaml) | 2320 | 2162 | 158 | type × 10, index × 1 |
| [examples/sqlserver/orders.dbapi.yaml](../../examples/sqlserver/orders.dbapi.yaml) | 1980 | 1885 | 95 | type × 3, result × 1 |
| [examples/sqlserver/schema.dbapi.yaml](../../examples/sqlserver/schema.dbapi.yaml) | 2578 | 2396 | 182 | type × 13 |
| [examples/sqlserver/temporal.dbapi.yaml](../../examples/sqlserver/temporal.dbapi.yaml) | 880 | 824 | 56 | type × 4 |
| [examples/supabase/orders.dbapi.yaml](../../examples/supabase/orders.dbapi.yaml) | 2663 | 2556 | 107 | type × 3, rowSecurity × 1, result × 1 |
| [examples/supabase/schema.dbapi.yaml](../../examples/supabase/schema.dbapi.yaml) | 2622 | 2452 | 170 | type × 10, index × 1, rowSecurity × 1 |
| [examples/timescaledb/schema.dbapi.yaml](../../examples/timescaledb/schema.dbapi.yaml) | 1696 | 1626 | 70 | type × 5 |
| [examples/valkey/schema.dbapi.yaml](../../examples/valkey/schema.dbapi.yaml) | 1749 | 1733 | 16 | address × 1 |
| [poc/flyway/results/clickhouse/head.dbapi.yaml](../../poc/flyway/results/clickhouse/head.dbapi.yaml) | 2318 | 2122 | 196 | type × 9, term × 5, materialization × 1 |
| [poc/flyway/results/clickhouse/v1.dbapi.yaml](../../poc/flyway/results/clickhouse/v1.dbapi.yaml) | 1408 | 1310 | 98 | type × 5, term × 4 |
| [poc/flyway/results/postgresql/head.dbapi.yaml](../../poc/flyway/results/postgresql/head.dbapi.yaml) | 2852 | 2808 | 44 | enum × 1, type × 2 |
| [poc/flyway/results/postgresql/v1.dbapi.yaml](../../poc/flyway/results/postgresql/v1.dbapi.yaml) | 1879 | 1835 | 44 | enum × 1, type × 2 |
| [poc/liquibase/generated/clickhouse.dbapi.yaml](../../poc/liquibase/generated/clickhouse.dbapi.yaml) | 2431 | 2235 | 196 | type × 9, term × 5, materialization × 1 |
| [poc/liquibase/generated/postgresql.dbapi.yaml](../../poc/liquibase/generated/postgresql.dbapi.yaml) | 2514 | 2470 | 44 | enum × 1, type × 2 |
| [poc/liquibase/reverse/generated/clickhouse.reconstructed.yaml](../../poc/liquibase/reverse/generated/clickhouse.reconstructed.yaml) | 2431 | 2235 | 196 | type × 9, term × 5, materialization × 1 |
| [poc/liquibase/reverse/generated/postgresql.reconstructed.yaml](../../poc/liquibase/reverse/generated/postgresql.reconstructed.yaml) | 2514 | 2470 | 44 | enum × 1, type × 2 |
| [poc/liquibase/reverse/versions/clickhouse.v1.yaml](../../poc/liquibase/reverse/versions/clickhouse.v1.yaml) | 1505 | 1393 | 112 | type × 6, term × 4 |
| [poc/liquibase/reverse/versions/clickhouse.v2.yaml](../../poc/liquibase/reverse/versions/clickhouse.v2.yaml) | 2431 | 2235 | 196 | type × 9, term × 5, materialization × 1 |
| [poc/liquibase/reverse/versions/postgresql.v1.yaml](../../poc/liquibase/reverse/versions/postgresql.v1.yaml) | 1850 | 1806 | 44 | enum × 1, type × 2 |
| [poc/liquibase/reverse/versions/postgresql.v2.yaml](../../poc/liquibase/reverse/versions/postgresql.v2.yaml) | 2514 | 2470 | 44 | enum × 1, type × 2 |
| [poc/operations/examples/cassandra.dbapi.yaml](../../poc/operations/examples/cassandra.dbapi.yaml) | 2179 | 2006 | 173 | type × 1, result × 3 |
| [poc/operations/examples/cosmosdb.dbapi.yaml](../../poc/operations/examples/cosmosdb.dbapi.yaml) | 970 | 917 | 53 | result × 1 |
| [poc/operations/examples/dynamodb.dbapi.yaml](../../poc/operations/examples/dynamodb.dbapi.yaml) | 1284 | 1231 | 53 | result × 1 |
| [poc/operations/examples/hbase.dbapi.yaml](../../poc/operations/examples/hbase.dbapi.yaml) | 1969 | 1810 | 159 | result × 3 |
| [poc/operations/examples/influxdb3.dbapi.yaml](../../poc/operations/examples/influxdb3.dbapi.yaml) | 914 | 847 | 67 | type × 1, result × 1 |
| [poc/operations/examples/qdrant.dbapi.yaml](../../poc/operations/examples/qdrant.dbapi.yaml) | 964 | 911 | 53 | result × 1 |

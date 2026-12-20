# Workload and impact by provider

The denominator is the count of applicable scoring topics after grouping shared paths. Impact is the maximum contribution to the project shortfall in percentage points (pp), with current weights and denominators held fixed. No scores have been changed.

## Sources of missing facts

| Source | Rules | Pairs | Discovery pp | Generation pp | Evidence needed |
|---|---|---:|---:|---:|---|
| Release metadata | W01 | 74 | 2.1982 | 0.0000 | Exporter and reviewed release |
| Stable identity | W02 | 22 | 0.7763 | 0.0000 | Verified prior identity map |
| Operations and permissions | W04 W05 W06 W07 W08 | 261 | 7.6729 | 0.0000 | Operation definitions, action allowlist and bindings |
| Schema registry and encoding | W03 W09 W10 W11 | 132 | 4.4379 | 0.0000 | Published schemas, codecs and validation links |
| Implementation artifacts | W12 | 19 | 0.5231 | 0.0000 | Module, registration or service configuration |
| Key contracts | W13 W14 | 14 | 0.8629 | 0.0000 | Key conventions and expiry policy |
| Open properties | W15 | 14 | 0.1393 | 0.0000 | Declared subset and observed evidence |
| External enforcement | W16 | 6 | 0.0723 | 0.1355 | Validator and trusted write paths |
| Sparse values | W17 | 3 | 0.0233 | 0.0539 | Operation semantics and behavior tests |
| Runtime state | W18 | 6 | 0.8929 | 0.0000 | Exclude live instances from schema checks |

## Each provider

D and G give failed topics divided by applicable topics. Rule IDs link to the [repair plan](README.md#repair-plan). The last two columns measure each provider’s contribution to the respective project shortfall.

| Provider | Weight | D | G | Discovery rules | D pp | G pp |
|---|---:|---:|---:|---|---:|---:|
| PostgreSQL 17 | 60.000% | 17/137 | 0/113 | W01 W02 W03 W04 W05 W06 W07 W08 W09 W10 W11 W18 | 7.4453 | 0.0000 |
| ClickHouse | 0.500% | 15/83 | 0/61 | W01 W02 W03 W04 W05 W06 W07 W08 W09 W10 W11 | 0.0904 | 0.0000 |
| MongoDB | 2.679% | 12/53 | 0/34 | W01 W03 W04 W05 W06 W07 W08 | 0.6065 | 0.0000 |
| Redis | 3.981% | 19/38 | 0/14 | W01 W03 W04 W05 W06 W07 W08 W12 W13 W14 | 1.9906 | 0.0000 |
| SQLite | 5.928% | 18/74 | 0/52 | W01 W02 W03 W04 W05 W06 W07 W08 W09 W10 W11 W12 | 1.4418 | 0.0000 |
| MySQL 8.4 | 4.939% | 15/88 | 0/66 | W01 W02 W03 W04 W05 W06 W07 W08 W09 W10 W11 | 0.8418 | 0.0000 |
| MariaDB | 2.852% | 15/92 | 0/70 | W01 W02 W03 W04 W05 W06 W07 W08 W09 W10 W11 | 0.4651 | 0.0000 |
| Microsoft SQL Server | 3.813% | 17/107 | 0/84 | W01 W02 W03 W04 W05 W06 W07 W08 W09 W10 W11 W12 | 0.6059 | 0.0000 |
| Oracle Database 21c | 1.324% | 15/104 | 0/82 | W01 W02 W03 W04 W05 W06 W07 W08 W09 W10 W11 | 0.1909 | 0.0000 |
| IBM Db2 LUW | 0.314% | 15/98 | 0/76 | W01 W02 W03 W04 W05 W06 W07 W08 W09 W10 W11 | 0.0480 | 0.0000 |
| DuckDB | 0.805% | 17/80 | 0/57 | W01 W02 W03 W04 W05 W06 W07 W08 W09 W10 W11 W12 | 0.1710 | 0.0000 |
| H2 | 0.658% | 18/91 | 0/69 | W01 W02 W03 W04 W05 W06 W07 W08 W09 W10 W11 W12 | 0.1301 | 0.0000 |
| Microsoft Access | 0.563% | 14/65 | 0/45 | W01 W02 W03 W04 W05 W06 W07 W08 W09 W11 | 0.1213 | 0.0000 |
| CockroachDB | 0.136% | 15/106 | 0/84 | W01 W02 W03 W04 W05 W06 W07 W08 W09 W10 W11 | 0.0193 | 0.0000 |
| Supabase | 1.088% | 17/137 | 0/113 | W01 W02 W03 W04 W05 W06 W07 W08 W09 W10 W11 W18 | 0.1350 | 0.0000 |
| BigQuery | 0.943% | 14/81 | 0/59 | W01 W02 W03 W04 W05 W06 W07 W08 W09 W10 | 0.1631 | 0.0000 |
| Snowflake | 0.632% | 15/93 | 0/70 | W01 W02 W03 W04 W05 W06 W07 W08 W09 W10 W11 | 0.1019 | 0.0000 |
| Databricks SQL | 0.595% | 15/89 | 0/66 | W01 W02 W03 W04 W05 W06 W07 W08 W09 W10 W11 | 0.1002 | 0.0000 |
| Amazon Redshift | 0.313% | 14/80 | 0/58 | W01 W02 W03 W04 W05 W06 W07 W08 W09 W10 | 0.0547 | 0.0000 |
| Valkey | 0.703% | 19/38 | 0/14 | W01 W03 W04 W05 W06 W07 W08 W12 W13 W14 | 0.3516 | 0.0000 |
| Amazon DynamoDB | 1.301% | 18/51 | 2/27 | W01 W02 W03 W04 W05 W06 W07 W08 W09 W10 W15 W16 | 0.4593 | 0.0964 |
| Cloud Firestore | 0.679% | 14/39 | 0/17 | W01 W03 W04 W05 W06 W07 W08 W15 | 0.2436 | 0.0000 |
| Firebase Realtime Database | 0.588% | 10/23 | 0/7 | W01 W03 W05 W06 W07 W08 | 0.2555 | 0.0000 |
| Azure Cosmos DB for NoSQL | 0.598% | 15/50 | 1/28 | W01 W03 W04 W05 W06 W07 W08 W15 W16 | 0.1795 | 0.0214 |
| PocketBase | 0.150% | 11/36 | 0/19 | W01 W03 W04 W05 W06 W07 W08 | 0.0460 | 0.0000 |
| Couchbase | 0.075% | 14/46 | 0/24 | W01 W03 W04 W05 W06 W07 W08 W15 | 0.0227 | 0.0000 |
| CouchDB | 0.075% | 14/42 | 0/22 | W01 W03 W04 W05 W06 W07 W08 W15 | 0.0249 | 0.0000 |
| Apache Cassandra | 0.350% | 18/69 | 2/48 | W01 W02 W03 W04 W05 W06 W07 W08 W09 W10 W12 W16 W17 | 0.0913 | 0.0146 |
| Apache HBase | 0.075% | 17/38 | 2/16 | W01 W02 W03 W04 W05 W06 W07 W08 W09 W10 W15 W16 W17 | 0.0334 | 0.0093 |
| Neo4j | 0.387% | 13/38 | 0/22 | W01 W03 W05 W06 W07 W08 W12 | 0.1324 | 0.0000 |
| Datomic | 0.075% | 12/26 | 0/10 | W01 W03 W05 W06 W07 W08 W12 | 0.0344 | 0.0000 |
| Elasticsearch | 2.080% | 10/31 | 0/15 | W01 W03 W05 W06 W07 W08 | 0.6711 | 0.0000 |
| OpenSearch | 0.075% | 10/32 | 0/16 | W01 W03 W05 W06 W07 W08 | 0.0233 | 0.0000 |
| Qdrant | 0.075% | 15/33 | 1/13 | W01 W03 W04 W05 W06 W07 W08 W15 W16 | 0.0339 | 0.0057 |
| Milvus | 0.075% | 12/44 | 0/25 | W01 W03 W04 W05 W06 W07 W08 | 0.0204 | 0.0000 |
| InfluxDB 3 Core | 0.504% | 15/31 | 1/12 | W01 W02 W03 W04 W05 W06 W07 W08 W09 W15 W17 | 0.2438 | 0.0420 |
| TimescaleDB | 0.075% | 17/141 | 0/117 | W01 W02 W03 W04 W05 W06 W07 W08 W09 W10 W11 W18 | 0.0090 | 0.0000 |

## Each path

| Path | Rule | D gaps | G gaps | D pp | G pp |
|---|---|---:|---:|---:|---:|
| `aggregates` | W12 | 4 | 0 | 0.1332 | 0.0000 |
| `collections.*.actions` | W04 | 9 | 0 | 0.1170 | 0.0000 |
| `collections.*.constraints.*.validation` | W16 | 1 | 1 | 0.0255 | 0.0482 |
| `collections.*.document.validation` | W16 | 3 | 3 | 0.0397 | 0.0753 |
| `collections.*.id` | W02 | 1 | 0 | 0.0255 | 0.0000 |
| `collections.*.properties` | W15 | 6 | 0 | 0.0605 | 0.0000 |
| `collections.*.properties.*.document.schema` | W10 | 1 | 0 | 0.0255 | 0.0000 |
| `collections.*.properties.*.required` | W15 | 6 | 0 | 0.0605 | 0.0000 |
| `collections.*.properties.*.serialization` | W09 | 1 | 0 | 0.0255 | 0.0000 |
| `components [schema registry]` | W03 | 37 | 0 | 1.0991 | 0.0000 |
| `components.schemas` | W03 | 37 | 0 | 1.0991 | 0.0000 |
| `dbapi` | W01 | 37 | 0 | 1.0991 | 0.0000 |
| `extensions.channels.*` | W18 | 3 | 0 | 0.4464 | 0.0000 |
| `extensions.largeObjects.*` | W18 | 3 | 0 | 0.4464 | 0.0000 |
| `functions` | W12 | 8 | 0 | 0.2388 | 0.0000 |
| `functions.*.body` | W12 | 7 | 0 | 0.1512 | 0.0000 |
| `info` | W01 | 37 | 0 | 1.0991 | 0.0000 |
| `keyPatterns` | W13 | 2 | 0 | 0.1233 | 0.0000 |
| `keyPatterns.*.actions` | W04 | 2 | 0 | 0.1233 | 0.0000 |
| `keyPatterns.*.address.template` | W13 | 2 | 0 | 0.1233 | 0.0000 |
| `keyPatterns.*.lifecycle` | W14 | 2 | 0 | 0.1233 | 0.0000 |
| `keyPatterns.*.parameters` | W13 | 2 | 0 | 0.1233 | 0.0000 |
| `keyPatterns.*.properties` | W13 | 2 | 0 | 0.1233 | 0.0000 |
| `keyPatterns.*.storageType` | W13 | 2 | 0 | 0.1233 | 0.0000 |
| `keyPatterns.*.validation.mode` | W14 | 2 | 0 | 0.1233 | 0.0000 |
| `operations` | W05 | 37 | 0 | 1.0991 | 0.0000 |
| `operations.*.command` | W05 | 37 | 0 | 1.0991 | 0.0000 |
| `operations.*.command [search]` | W05 | 7 | 0 | 0.0873 | 0.0000 |
| `operations.*.command.parameters` | W06 | 37 | 0 | 1.0991 | 0.0000 |
| `operations.*.reads` | W08 | 37 | 0 | 1.0991 | 0.0000 |
| `operations.*.result` | W07 | 37 | 0 | 1.0991 | 0.0000 |
| `operations.*.writes` | W08 | 37 | 0 | 1.0991 | 0.0000 |
| `tables.*.actions` | W04 | 21 | 0 | 0.7508 | 0.0000 |
| `tables.*.id` | W02 | 21 | 0 | 0.7508 | 0.0000 |
| `tables.*.properties` | W15 | 2 | 0 | 0.0182 | 0.0000 |
| `tables.*.properties.*.document.schema` | W10 | 19 | 0 | 0.7259 | 0.0000 |
| `tables.*.properties.*.document.validation` | W16 | 2 | 2 | 0.0070 | 0.0120 |
| `tables.*.properties.*.document.validation.via` | W11 | 16 | 0 | 0.7120 | 0.0000 |
| `tables.*.properties.*.nullable` | W17 | 3 | 3 | 0.0233 | 0.0539 |
| `tables.*.properties.*.serialization` | W09 | 21 | 0 | 0.7508 | 0.0000 |

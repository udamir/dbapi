# DBAPI Option D • Redesign and popularity weights

[Weighted workbook](../../compatibility/DBAPI-D-weighted-redesign.xlsx) · [97 redesign rules](rules.json) · [Survey data and profile mapping](popularity.json) · [Existing format](../../SPEC.md)

## Decision

Keep a shared model where different databases can make the same testable promise. Put a detail entirely in the owning entity's `options` when its meaning requires the native provider. The provider and version select the validator. A vendor-specific declaration still has a shared identity, owner, dependencies and stable global URI. No provider collections are added at the document root.

A priority row is below 80% on **either** equal or project-weighted fit. At the default weights this covers 74 declaration rows, including the collection field type row flagged by weighting, plus five separate capability checks. The redesign also covers 18 declaration rows with smaller gaps. All 490 partial declaration cases have an example and a proposed destination in the workbook. The other 53 fully fitting declaration rows retain their current meaning.

| Scope | Shared rules | Vendor rules |
|---|---:|---:|
| Priority declaration rows | 39 | 35 |
| Other declaration rows with a gap | 18 | 0 |
| Additional capability checks | 5 | 0 |

## How to read the estimate

**74.34%** is the project-weighted fit, up from 73.98% under the previous 3× multiplier. PostgreSQL 17 receives a fixed 60% share in Weights!K2. The remaining 36 profiles divide 40% proportionally across 34,301 base units. This is a project preference and does not measure enterprise market share. The equal-database mean is 70.80%. The earlier 72.88% counted each applicable cell equally. All scenarios use the same evidence. There is no assumed improvement from the proposals.

For each path, sum the weights of databases rated fit and divide by the weights of fit, partial and not. NA is outside the denominator. The exposure column sums the global weights of providers with a gap, without renormalizing for applicability. This distinguishes a problem common to many popular engines from one affecting a single provider. A large weight measures exposure to a database, not the frequency of a specific feature or confidence in an adapter.

The survey covers 30 products in this inventory. The seven unlisted products receive a provisional weight of 64 units each, equal to the smallest listed count. This is an assumption and does not imply 64 responses for those products. Using only measured survey counts gives **73.73%**. This sensitivity check excludes the fixed share. Unlisted products can be set to zero with overrides. Versions and editions inherit their product score.

## First changes to implement

1. **Native options.** Require the owning declaration to select a versioned validator through the database profile. Group backend-specific settings such as storage and access method under the owner. Preserve unknown settings with an unresolved diagnostic. Reject unknown behavior in strict publishing. Do not compare raw options across providers as equivalent facts.
2. **Document validation.** Replace an unqualified list of evidence with rules that declare the checked schema members. An unchecked claim is unknown. A predicate on one JSON property gives no guarantee for unrelated members. In the [PostgreSQL candidate](postgresql.dbapi.yaml), the coverage link is generic and the GIN operator class belongs to the provider.
3. **Function signatures, aggregation and comparison.** Separate invocation scope, argument order, modes, dispatch and implementation. Track aggregate stages and collation behavior independently. Keep native implementation artifacts opaque until a provider can verify them.
4. **Operation contracts.** Keep named parameters and global references. Add an optional `command.validation.schema` for relationships between parameters. Validate the original argument object before applying omission defaults. [SQLite's lookup](sqlite.dbapi.yaml) requires exactly one selector. It binds the other slot to SQL NULL without accepting explicit null from the caller.
5. **Inference and resolver limits.** Use explicit effect declarations if write behavior cannot be inferred. For remote references, prefer a locked local artifact in the build tool. The current example resolver remains local only. Resolving a URI or accepting an option does not establish runtime support.

## Applying the rules

Each entry in rules.json gives the original matrix path, chosen route, proposed destination, relevant fields, review rule and a YAML fragment. Examples are illustrative fragments of their targets or parent objects. Registry entries describe the intended format and are not executable migrations. Only change the paths whose semantics match the provider. Keep existing declarations on import until the new mapping is verified. For a moved field, rewrite its inbound references and compare resolved snapshots. Keep conflicting evidence unresolved.

Run `node verify.cjs` with the dependencies in the [Option D guide](../../SPEC.md). The script parses 97 fragments, exercises the mutually exclusive selectors in SQLite, validates PostgreSQL's native index metadata and tests the JSONB check in PGlite. These checks cover two candidates. The other changes require provider validation before rescoring.

## Project weights with PostgreSQL at 60%

Source from Stack Exchange Inc. (2026). [Databases, Stack Overflow Developer Survey 2026](https://survey.stackoverflow.co/2026/technology/data/databases). Licensed under [ODbL 1.0](https://opendatacommons.org/licenses/odbl/1-0/). The data covers 12,061 respondents and allows multiple selections. Weight shares sum to 100% before rounding. The [survey methodology](https://survey.stackoverflow.co/2026/methodology) describes a developer survey. It does not measure enterprise application counts, deployed installations or market share.

| DBAPI profile | Reported respondents | Base units for proportional pool | Project share |
|---|---:|---:|---:|
| PostgreSQL 17 | 6984 | Fixed | 60.00% |
| SQLite | 5083 | 5083 | 5.93% |
| MySQL 8.4 | 4235 | 4235 | 4.94% |
| Redis | 3414 | 3414 | 3.98% |
| Microsoft SQL Server | 3270 | 3270 | 3.81% |
| MariaDB | 2446 | 2446 | 2.85% |
| MongoDB | 2297 | 2297 | 2.68% |
| Elasticsearch | 1784 | 1784 | 2.08% |
| Oracle Database 21c | 1135 | 1135 | 1.32% |
| Amazon DynamoDB | 1116 | 1116 | 1.30% |
| Supabase | 933 | 933 | 1.09% |
| BigQuery | 809 | 809 | 0.94% |
| DuckDB | 690 | 690 | 0.80% |
| Valkey | 603 | 603 | 0.70% |
| Cloud Firestore | 582 | 582 | 0.68% |
| H2 | 564 | 564 | 0.66% |
| Snowflake | 542 | 542 | 0.63% |
| Azure Cosmos DB for NoSQL | 513 | 513 | 0.60% |
| Databricks SQL | 510 | 510 | 0.59% |
| Firebase Realtime Database | 504 | 504 | 0.59% |
| Microsoft Access | 483 | 483 | 0.56% |
| InfluxDB 3 Core | 432 | 432 | 0.50% |
| ClickHouse | 429 | 429 | 0.50% |
| Neo4j | 332 | 332 | 0.39% |
| Apache Cassandra | 300 | 300 | 0.35% |
| IBM Db2 LUW | 269 | 269 | 0.31% |
| Amazon Redshift | 268 | 268 | 0.31% |
| PocketBase | 129 | 129 | 0.15% |
| CockroachDB | 117 | 117 | 0.14% |
| Datomic | 64 | 64 | 0.07% |
| Couchbase | Unlisted | 64 | 0.07% |
| CouchDB | Unlisted | 64 | 0.07% |
| Apache HBase | Unlisted | 64 | 0.07% |
| OpenSearch | Unlisted | 64 | 0.07% |
| Qdrant | Unlisted | 64 | 0.07% |
| Milvus | Unlisted | 64 | 0.07% |
| TimescaleDB | Unlisted | 64 | 0.07% |

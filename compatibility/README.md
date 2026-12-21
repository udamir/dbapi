# Compatibility and analysis index

The Combined sheet starts with catalog-only and database-only results. If the required approved inputs are supplied and independently verified, W01–11 reach a conditional 97.49% and W01–15 reach 99.01%. With W16–17 writer evidence, column K gives a discovery ceiling of 99.11%. The nine generated operation routes reach 100% modeled coverage only when application-level enforcement and command behavior satisfy the requested scope. Migration routes lists the examples. The underlying DDL result remains 99.81%.

[DBAPI home](../README.md) · [Current specification](../SPEC.md)

## Current assessment

| Workbook | What to use it for |
|---|---|
| [DBAPI 0.1.0 three measures](DBAPI-0.1.0-three-measures.xlsx) | Compare 478 sorted paths across 37 providers. Candidates lists 14 possible simplifications. Path review covers all 685 matrix and example paths. Inline DSL uses `extension`. Named vendor entities use root `extensions.<kind>.<key>`. Bracketed targets distinguish scoring contexts. Field examples covers 245 table and 132 collection paths. Applicability maps shared fields to owners. Rollup combines 13 shared topics with 183 individual requirements for scoring. PostgreSQL retains 60% weight. |
| [DBAPI 0.4.0 three measures](DBAPI-0.4.0-three-measures.xlsx) | Previous vendor-type assessment. Compare 198 requirements across 37 databases. The Crosswalk sheet maps earlier declarations and Method explains the type changes. |
| [DBAPI 0.3.0 three measures](DBAPI-0.3.0-three-measures.xlsx) | Compare representation, discovery and generation across 37 providers. The Gaps sheet explains missing evidence and generation limits. |
| [Earlier combined assessment](DBAPI-0.3.0-compatibility.xlsx) | Compare 200 declaration requirements across 37 providers. Cases explains each non-native rating. Matrix separates 12 additional checks. |
| [Earlier weighted compatibility and redesign](DBAPI-D-weighted-redesign.xlsx) | Start with Summary. Weights sets PostgreSQL to 60% in K2. Matrix compares all 37 profiles. Redesign and Cases explain the gaps. |
| [Option D compatibility](DBAPI-Option-D-compatibility.xlsx) | See 145 declaration paths, 12 separate capability checks and all 490 partial declaration cases. |
| [Migration reconstruction](DBAPI-migrations.xlsx) | Identify which sources can supply a declaration after replay. The paths use the earlier Option B vocabulary. |
| [Field semantics](DBAPI-required-nullable.xlsx) | Compare stored fields with create and update inputs for each database. |

Each measure has its own applicability rules. For versions 0.1.0, 0.4.0 and 0.3.0, Fit native, Fit via expression and Fit via extension contribute to potential coverage. Not fit earns no credit. NA is excluded. The earlier Option D scores used a stricter rule and are not directly comparable. The weighted headline is the weighted mean of each database's fit. The earlier unweighted workbook counts all applicable cells equally. See the [weight formula, survey and assumptions](../analytics/redesign/README.md) and [raw profile mapping](../analytics/redesign/popularity.json). The seven unlisted products use provisional weights.

## Version 0.1.0 results

| Measure | Weighted fit | Weighted fit without extensions | Raw applicable pairs |
|---|---:|---:|---:|
| Representation | 100.00% | 86.01% | 4,887 |
| Discovery | 82.40% | 54.84% | 4,887 |
| Generation | 99.81% | 77.76% | 3,263 |

The weighted measures use 196 scoring topics. Raw counts use the 478 paths before grouping. The Audit fixes tab documents additional paths outside that baseline. PostgreSQL-based profiles exclude security labels on collations. The [audit](../analytics/schema-gaps/v01/README.md) explains the remaining discovery and enforcement gaps.

## Version 0.4.0 results

| Measure | Total fit | Without extensions | Applicable pairs |
|---|---:|---:|---:|
| Representation | 100.00% | 88.97% | 2,536 |
| Discovery | 82.62% | 58.55% | 2,536 |
| Generation | 99.82% | 80.65% | 1,759 |

The [type change](../analytics/type-design/vendor-only.md) removes separate logical type checks for tables and collections. The matrix tests literal spelling, named pointers, numeric modifiers and nested element types. A native type literal uses the standard type field. Discovery or generation may still require a provider adapter. Only declared types count. For example, DynamoDB key attributes have types and ordinary non-key fields do not. This changes applicability, so small differences from 0.3.0 do not establish a change in database capabilities.

These figures use the 60% PostgreSQL allocation. The 12 runtime checks are outside the scores. The 551 rows on Gaps identify provider and requirement pairs with a discovery or generation failure. The [examples](../examples/README.md) cover 13 providers. The [live Flyway tests](../poc/flyway/README.md) cover two. The other ratings are design assessments.

## Supporting research

| Topic | Documents and data |
|---|---|
| Entity inventory | [37 profiles](../analytics/inventory.md) · [JSON](../analytics/inventory.json) |
| Existing declaration languages | [Comparison of 14 formats](../analytics/schema-formats.md) |
| Migration engines | [Reconstruction approach](../analytics/migrations/README.md) · [Provider routes](../analytics/migrations/providers.md) · [JSON](../analytics/migrations/providers.json) |
| Portability | [Assessment](../analytics/portability/README.md) · [Matrix](../analytics/portability/matrix.md) · [Probe results](../analytics/portability/results.json) |
| Flag semantics | [Required and nullable](../analytics/field-semantics/README.md) · [Cases](../analytics/field-semantics/matrix.json) |
| Change review and automation | [Report](../analytics/review.md) · [Workflow](../analytics/orders.arazzo.yaml) · [Evidence](../analytics/review-result.json) |
| PostgreSQL catalog | [JSONB study](../analytics/postgres.md) · [Full inventory mapping](../analytics/postgres.complete.md) · [0.1.0 YAML](../analytics/postgres.complete.dbapi.yaml) |
| Proposed changes | [Priorities](../analytics/redesign/README.md) · [Rules](../analytics/redesign/rules.json) · [PostgreSQL](../analytics/redesign/postgresql.dbapi.yaml) · [SQLite](../analytics/redesign/sqlite.dbapi.yaml) |
| Architecture context | [Specifications](../analytics/architecture/03-specifications.md) · [Migrations](../analytics/architecture/04-aspec-migrations.md) · [Workflows](../analytics/architecture/05-workflows-testing.md) |

## Earlier design comparisons

[Initial fit matrix](DBAPI-fit.xlsx) · [Option B](DBAPI-Option-B.xlsx) · [Format options](DBAPI-format-options.xlsx) · [Option B report and fixtures](../analytics/option-b/README.md) · [Original research overview](../analytics/README.md)

These retain the terminology, scope and formulas from each stage. Use the current assessment for project decisions.

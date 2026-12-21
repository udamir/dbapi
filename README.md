# DBAPI

[CLI and integration guide](docs/guide.md) · [Structural schema](dbapi.schema.json) · [Interactive portal](docs/index.md)

Use Node 24+ with `npm ci --legacy-peer-deps`, then `npm test` and `npm run docs:dev`. Run `node bin/dbapi.cjs --help` for conversion and validation commands. The CLI and live catalog profiles are release candidates. Review limitations and trust requirements in the guide.

[Compose approved declarations and generate operation migrations](poc/operations/README.md) · [Six provider examples](poc/operations/examples/) · [Generated JavaScript](poc/operations/generated/)

[Discovery and generation repair plan](analytics/schema-gaps/v05/discovery/README.md)

[Specification](SPEC.md) · [Examples for 13 databases](examples/README.md) · [Compatibility matrix](compatibility/DBAPI-0.5.0-three-measures.xlsx) · [Analysis index](compatibility/README.md)

DBAPI describes the database entities an application uses and the operations it can call. The specification and examples use **0.5.0**. See the [vendor-only type analysis](analytics/type-design/vendor-only.md). The 0.5.0 workbook scores **478 paths across 37 providers, grouped into 196 scoring topics**. Previous versions remain available in the compatibility index. The active Flyway and Liquibase snapshots use 0.5.0. Historical research and the legacy viewer gallery retain their source formats.

[Open the DBAPI 0.5.0 viewer](viewer/index.html) · [Build and compare snapshots](viewer/README.md)

## Start here

| Task | Open |
|---|---|
| Check current schema gaps | [0.5 reassessment](analytics/schema-gaps/v05/README.md) · [52 cases](analytics/schema-gaps/v05/cases.md) |
| Prioritize schema gaps | [Severity report](analytics/schema-gaps/remediation/README.md) · [Interactive register](analytics/schema-gaps/remediation/index.html) · [Proposed changes](analytics/schema-gaps/remediation/proposal.md) |
| Define vendor logic | [Inline expressions and root extensions](SPEC.md#native-definitions) · [Oracle synonym](examples/oracle/orders.dbapi.yaml) |
| Write a DBAPI document | [Format and binding rules](SPEC.md) and [PostgreSQL with JSONB](examples/postgresql/orders.dbapi.yaml) |
| Write single-property constraints | [Option D shorthand and canonical pointers](analytics/constraint-placement/README.md) · [Expansion command](tools/expand.cjs) |
| Review detailed schemas | [PostgreSQL orders and customers](examples/postgresql/schema.dbapi.yaml) and [ClickHouse events and totals](examples/clickhouse/schema.dbapi.yaml) |
| Split a document across files | [SQLite entry](examples/split/dbapi.yaml), [included operation](examples/split/operations/findOrder.yaml) and [shared schema](examples/split/shared.yaml) |
| Test a write and a read | [SQLite workflow](examples/sqlite/workflow.yaml) and [local checks](tools/verify.cjs) |
| Check schema fidelity | [Interactive report](analytics/schema-gaps/report.html) · [52 cases across 37 providers](analytics/schema-gaps/cases.md) · [Reproduction and priorities](analytics/schema-gaps/README.md) |
| Compare database coverage | [Project-weighted workbook](compatibility/DBAPI-0.5.0-three-measures.xlsx) and [previous weighted assessment](compatibility/DBAPI-D-weighted-redesign.xlsx) |
| Review the proposed improvements | [97 redesign rules](analytics/redesign/rules.json) and [two candidate documents](analytics/redesign/README.md) |
| Evaluate full Liquibase compatibility | [Proposal, feature matrix and acceptance criteria](poc/liquibase/proposal/README.md) |
| Generate Liquibase from DBAPI changes | [Reverse conversion, drift checks and data gaps](poc/liquibase/reverse/README.md) |
| Round-trip Flyway SQL | [PostgreSQL and ClickHouse with DBAPI 0.5.0](poc/flyway/README.md) |
| Convert Liquibase migrations | [PostgreSQL and ClickHouse PoC](poc/liquibase/README.md) and [conversion gaps](poc/liquibase/GAPS.md) |
| Reconstruct declarations from migrations | [Replay guide](analytics/migrations/README.md) and [37 provider profiles](analytics/migrations/providers.md) |
| Explore the research | [Entity inventory](analytics/inventory.md), [schema format comparison](analytics/schema-formats.md) and [change review](analytics/review.md) |

## Scope

The selected specification is in **SPEC.md**. The thirteen current provider directories and split-file example are in **examples/**. Files in **analytics/** preserve the versions used for the original experiments. In particular, the comprehensive PostgreSQL catalog and its JSON Schema use 0.1.0, Option B is a comparison baseline, and the redesign candidates are proposals. None of those replace the selected specification.

The compatibility model gives PostgreSQL **60%** of total weight and distributes 40% across the remaining 36 profiles. The workbook scores representation, discovery and generation independently. Each measure shows coverage with and without extensions. These are design estimates.

## Run locally

Use Node.js 24 or later. From the directory containing this file, run

```sh
npm install --ignore-scripts --no-audit --no-fund
npm test
```

The current checks validate all 13 example bundles, compare the two detailed schemas with the specification and execute the SQLite, split SQLite, PostgreSQL and Supabase SQL workflows in disposable local databases. Supabase uses embedded PostgreSQL. No hosted service or external database is contacted during the checks.

Run `npm run test:analytics` for the older research checks and redesign candidates. The portability experiment also requires the `sqlite3` executable. The migration replay rewrites its generated evidence and reconstructed document. Run `npm run build:examples` only to regenerate the current examples from the preserved Option B fixtures.

The fixture verifier covers the included cases. It is not a general production validator or migration engine.

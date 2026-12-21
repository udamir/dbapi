# DBAPI schema coverage decisions

> Historical 0.4.0 design analysis. The [adopted 0.1.0 syntax](../../../SPEC.md#native-definitions) uses a single language/value pair and extensions grouped by kind. Earlier alternatives below are retained for comparison.

[Compare native and extension structures A–E](native-options.md) · [Recommended field inventory](native-options.md#b--complete-field-inventory)

[Filter the register](index.html) · [All fixes and acceptance tests](register.md) · [Proposed syntax](proposal.md) · [Machine-readable decisions](register.json) · [Original audit](../README.md)

**Recommendation.** Keep one declaration model. A new common field needs matching semantics and tests on at least two vendors. Preserve vendor logic in the owning entity’s DSL expression (22 cases) or in an extension containing the vendor’s DSL (11 cases). Use the vendor’s actual grammar, including native API documents. Avoid vendor switches in options and custom payload formats. Only two audited cases justify adding a shared semantic field. Both concern system versioning.

This is a proposal against [DBAPI 0.4.0](../../../SPEC.md). It does not declare any fixes implemented or change the prior workbook scores. The goal is complete, reviewable schema state for a specified provider, version and scope. No finite inventory proves coverage of every future feature.

## Severity and placement

Severity assesses the consequence **if a conversion gets this case wrong**. It does not estimate probability or claim a production incident. A deliberately blocked conversion is safer than a silent one. The primary remedy describes where to fix the shortfall. Secondary work such as testing an adapter is still necessary.

| Severity | Common change | Existing fields or tooling | Vendor DSL expression | DSL extension | Outside schema | Cases |
|---|---:|---:|---:|---:|---:|---:|
| Critical | 0 | 0 | 2 | 4 | 0 | 6 |
| High | 2 | 5 | 18 | 5 | 1 | 31 |
| Moderate | 0 | 5 | 2 | 2 | 0 | 9 |
| Low | 0 | 0 | 0 | 0 | 0 | 0 |
| **Total** | **2** | **10** | **22** | **11** | **1** | **46** |

- **Critical** means possible unauthorized access, wrong-target mutation or destructive data change. Block affected generation or deployment until verified.
- **High** means silent material drift in behavior, integrity, binding or a schema promise. Block an equivalence claim. Require explicit evidence before automated application.
- **Moderate** means a visible unsupported input, incomplete discovery or a contained physical difference. Permit a marked partial export. Block generation of the affected object when required facts are missing.
- **Low** means descriptive information or runtime data outside persistent DDL. Keep the distinction visible without blocking an unrelated schema export.
- **Control** means a tested or documented mapping already exists. C03, C16, C18, C28, C44 and C50 remain regression checks, excluded from gap totals.

All 37 providers have an entry. Some only have a positive control in the original sample. No provider gets an automatic pass. The [full register](register.md) links sources, examples and acceptance tests. C numbers identify the original audit, X numbers identify shared design issues and W numbers classify workbook requirements. These populations overlap and must never be summed.

## Release blockers

| ID | Provider | What could go wrong | Required fix and acceptance gate |
|---|---|---|---|
| C10 | [Db2](https://www.ibm.com/docs/en/db2/11.5.x?topic=security-row-column-access-control-rcac) | Data is unmasked after recreation. | Preserve mask identity and table activation. Check the same protected value under two roles. |
| C15 | [Supabase](https://supabase.com/docs/guides/api/using-custom-schemas) | An unintended endpoint becomes reachable when grants permit it. | Capture service exposure and grants independently. Verify allowed and denied calls. |
| C23 | [Firebase Realtime Database](https://firebase.google.com/docs/database/security/core-syntax) | Flattening ancestor rules broadens reads. | Preserve the rules tree as one resource. Verify the ancestor and descendant with the same principal. |
| C25 | [PocketBase](https://pocketbase.io/docs/api-rules-and-filters/) | A locked rule becomes public. | Round-trip absent, JSON null and empty text without coercion. Exercise anonymous access. |
| C33 | [OpenSearch](https://docs.opensearch.org/latest/api-reference/alias/create-alias/) | Writes reach the wrong physical index. | Preserve one alias, all targets, filters and routing. Confirm the receiving index with a disposable write. |
| C42 | [PostgreSQL](https://www.postgresql.org/docs/17/sql-createtable.html) | A delete clears the wrong FK fields or fails. | Preserve the exact PostgreSQL ON DELETE action with its column list or reject. Verify that only customer_id becomes null. |

C42 is reproduced by [G8](../results.json). The generated statement failed with SQLSTATE 23502. The intended statement retained tenant 2. Clearing unrelated nullable data is a plausible consequence in a different schema. The other five critical findings are design risks derived from the documented semantics, not reproduced incidents.

Two additional critical risks cut across providers. **X01** prevents a restricted export from triggering destructive drops. **X03** prevents a guessed rename from authorizing a replacement. **X02** covers multiple native clauses, **X04** covers late and external targets, and **X05** separates historical population from materialization semantics. The latter three are high severity.

## How similarity drives the design

| Decision | Semantic test | Cases |
|---|---|---|
| Reuse existing structure or tooling | Keep common contracts, resolve uncertainty during inspection and validate native syntax in the adapter. | C21, C29, C36, C38–C41, C43, C45–C46 |
| Add one common field | MariaDB and SQL Server preserve prior row versions after updates. Share temporal.mode. Keep period and history clauses in SQL. | C07, C08 |
| Use an expression | Preserve the local vendor clause or document. Use complete native definitions when splitting would change meaning. | C01–C02, C05–C06, C13–C14, C19, C22, C24–C26, C30–C32, C34–C35, C37, C42, C48–C49, C51–C52 |
| Use a DSL extension | Independent identity, shared ownership, service API, separate deployment boundary or execution runtime requires a dedicated handler. Preserve its native definition. | C04, C09–C12, C15, C17, C20, C23, C27, C33 |
| Keep outside schema | Identical effective definitions can coexist with different data histories. | C47/X05 |

### What changed after applying the reuse rule

The previous proposal placed eight cases in the common model. C01, C02, C05, C19 and C49 now retain vendor SQL. C43 uses inspection diagnostics for unknown view nullability. C42 moves from an emitter fix to a PostgreSQL expression with a legacy import check. W17 uses vendor commands and behavior tests. X04 reports binding status from parsed vendor definitions. Shared comparison scope and fragment ordering remain cross-provider infrastructure. Severity and baseline scores are unchanged.

## All workbook gaps

The read-only [source check](source.py) matches the saved Gaps sheet against **all 21,978 scored cells** of the [three measures](../../../compatibility/DBAPI-0.4.0-three-measures.xlsx) by path and provider. It excludes the separate runtime checks. All 551 distinct rows have a discovery failure. Of these, 520 have generation NA, 20 use extensions for generation, two are rated native for generation, and nine also fail generation. The 18 W rules assign each pair one fix, one severity and a test. Row numbers in the interactive register point to the original Gaps sheet.

| Workbook groups | Pairs | Decision |
|---|---:|---|
| W01–W11 | 489 | Author format metadata, stable identities, contracts, wire bindings and validator links explicitly. Do not recover intent by guessing from DDL. |
| W12 | 19 | Resolve routines and aggregates from stored implementations or pinned implementation bindings. |
| W13–W15 | 28 | Preserve key contracts and dynamic fields separately from observations. |
| W16 | 6 | External validators require verified enforcement on every writer. |
| W17 | 3 | Define missing, delete and null behavior without inventing lost state. |
| W18 | 6 | Keep runtime values and session state outside schema reconstruction. |

The W-rule defaults yield 235 high, 236 moderate and 80 low pairs. They rate missing source evidence under the workbook's discovery assumptions. Concrete destructive or access-sensitive cases override these defaults. Workbook rows cannot be treated as counts of independent format defects.

**Nine generation failures need explicit decisions.** Gaps rows 15–18 and 511–512 involve external validation for DynamoDB, Cosmos DB, Qdrant, Cassandra and HBase. DynamoDB has two paths. Preserve the external rule as a linked validator. If the requirement is enforcement by database DDL alone, keep Not fit unless the engine can actually do it. Rows 529–531 involve Cassandra, HBase and InfluxDB. Describe what each operation does to a missing, cleared or null value. A collapsed prior state is unknowable without additional evidence. Keep that discovery limitation visible.

Two further rating issues deserve review. Rows 199–200 rate Redis and Valkey application actions as native generation. If generation means physical DDL, the appropriate scope is NA. The MongoDB fixture also uses a native collection constraint while the matrix counts the collection-constraint row only for DynamoDB. Reconcile placement with the document-validation row before revising scores.

## Definition of done

1. **Contain losses.** Reuse current fields. Add unsupported-field diagnostics at the canonical pointer. Block unknown dialects, unverifiable projections and automatic drops from incomplete scope. Turn the [characterization probes](../probe.cjs) into positive regression tests as fixes ship.
2. **Implement shared semantics.** Adopt the [proposed rules](proposal.md) only after checking both a positive fixture and a counterexample. Verify that expanded and nested constraints give the same physical definition.
3. **Implement local handlers.** Each adapter declares supported provider versions, clauses, resource kinds and read/write limits. Unknown definitions must survive round-trip as opaque data. Never claim that preservation alone validates a resource.
4. **Verify independently.** For each in-scope entity, compare provider inventory, declaration, recreated catalog and representative behavior. Require a negative test for controls involving permissions, routing, null handling or destructive effects. Count unsupported, unknown and opaque-only items separately.
5. **Keep the three measurements.** Record representation, discovery and generation independently. Mark whether evidence comes from documentation, static checks, replay or behavior. Publish full coverage only for a named scope with no unknown or unrepresented persistent object. Publish verified reproduction only when all required behaviors also pass.

## Rebuild

From this directory run `python3 source.py` and `node build.cjs`. These read the preserved workbook, source inventory and existing audit, then regenerate the local data, Markdown and HTML. The original workbook and DBAPI specification remain unchanged. The recommendations reuse the original audit’s vendor evidence. They are not a fresh live test of all providers.

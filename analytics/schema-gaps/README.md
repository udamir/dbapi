# DBAPI 0.4.0 schema fidelity audit

[Severity and proposed fixes](remediation/README.md) · [Filter findings](remediation/index.html) · [Interactive report](report.html) · [All 52 cases with sources](cases.md) · [Evidence](results.json) · [Current specification](../../SPEC.md) · [Compatibility workbook](../../compatibility/DBAPI-0.4.0-three-measures.xlsx)

**The structured format cannot describe every valid schema faithfully.** The strongest counterexample is a nullable primary key in SQLite. Several other cases need a provider-specific definition or information outside the database. The most urgent engineering risk is silent SQL generation loss. A valid DBAPI document can produce valid SQL with different behavior.

The audit covers all 37 entries in the [inventory](../inventory.json). It examines 52 deliberately difficult cases. Each has a provider source, a concrete example, a likely failure, the safest current encoding and an acceptance test. The [16 DBAPI excerpts](examples.yaml) show alternative encodings, including opaque fallbacks. They are partial examples. Names of native clauses depend on the adapter. Six are positive controls to show where an apparent gap already has a solution. Counts describe the sample. They are unsuitable for computing a percentage of supported databases.

## What the workbook measures

The workbook gives 100% weighted representation credit when known intent can be carried directly, in a vendor expression or through a provider extension. This is potential coverage of the selected rows. It cannot establish that *combinations* of those rows are valid, that the reader understands their meaning or that replay works. SQLite passes separate checks for primary keys and nullability while their combination below conflicts with the specification.

| Finding | Cases | How to interpret it |
|---|---:|---|
| Conflict | 1 | A valid provider rule contradicts an explicit DBAPI invariant. A complete opaque definition can still preserve it. |
| Ambiguous | 5 | The common projection cannot independently settle provenance, evidence or scope. |
| Native | 27 | The format has a carrier. Correctness requires a vendor clause, ordered payload, service resource or a provider-aware interpreter. |
| External | 6 | Discovery or behavioral equivalence needs configuration, runtime dependencies, application knowledge or data history. |
| Tool | 7 | The current reader or generator rejects, accepts or emits something incorrectly or incompletely. |
| Control | 6 | Existing fields suffice if used as specified. |

No reviewed case proves that exact bytes cannot be archived. A byte-preserving file is weaker than a schema that lets reviewers address members, identify dependencies and generate equivalent DDL. Each case is assigned its primary failure layer. A native fallback does not repair broken structured links.

## 1. SQLite can violate the primary-key invariant

[SQLite CREATE TABLE](https://sqlite.org/lang_createtable.html) permits nullable primary keys in ordinary rowid tables under specific conditions. The [DBAPI constraint rule](../../SPEC.md#constraints) requires non-null key fields. S1 ran the following statements against SQLite 3.54.1.

```sql
CREATE TABLE t(k TEXT PRIMARY KEY);
INSERT INTO t VALUES (NULL), (NULL);
SELECT count(*) FROM t WHERE k IS NULL;
-- 2
```

This faithful-looking authoring form fails the current normalizer.

```yaml
tables:
  t:
    properties:
      k:
        type: TEXT
        nullable: true
        constraints:
          pk: {kind: primaryKey}
```

The same normative restriction applies to the expanded owner form. Removing nullable changes legal writes. Replacing the PK with UNIQUE loses identity. For now, keep the full native definition, omit the contradictory structured rule and report the missing projection.

```yaml
tables:
  t:
    shape: closed
    properties:
      k: {type: TEXT, nullable: true}
    propertyOrder: ["#/tables/t/properties/k"]
    native:
      mode: complete
      origin: source
      language: sql
      text: CREATE TABLE t(k TEXT PRIMARY KEY)
```

This preserves the DDL for a capable adapter. A caller cannot resolve a structured pk declaration from this fallback. The reform should permit provider-verified exceptions for ordinary SQLite tables while keeping strict validation for other cases. Do not blanket-enable nullable primary keys.

## 2. A correct declaration can produce incorrect PostgreSQL DDL

The [PostgreSQL 17 foreign key syntax](https://www.postgresql.org/docs/17/sql-createtable.html) permits a subset of columns on a delete action. G8 modified a copy of the bundled Flyway head, regenerated SQL and executed both versions using embedded PostgreSQL 17.5. The tenant is mandatory and customer_id is nullable.

```yaml
customer_fk:
  kind: foreignKey
  fields: ["#/tables/orders/properties/tenant", "#/tables/orders/properties/customer_id"]
  references:
    table: "#/tables/customers"
    fields: ["#/tables/customers/properties/tenant", "#/tables/customers/properties/id"]
  onDelete: SET NULL
  deleteFields: ["#/tables/orders/properties/customer_id"]
```

| Observed DDL | Delete of customer 7 in tenant 2 |
|---|---|
| Generated ON DELETE SET NULL | Failed with SQLSTATE 23502 because tenant would be cleared |
| Intended ON DELETE SET NULL (customer_id) | Succeeded. The order retained tenant 2 and customer_id became null |

G1, G2 and G7 expose another silent change. With declaration key orders_pkey, physical name new_pk and included column total, the generated catalog contained `orders_pkey PRIMARY KEY (id)`. The requested catalog contained `new_pk PRIMARY KEY (id) INCLUDE (total)`. Both DDL variants executed. Comparing only the key fields would have missed both defects.

The [bounded generator](../../poc/flyway/generate.cjs) also emitted an ordinary check for a pending state and reused a ClickHouse settings fragment after its language was changed to an unsupported identifier. These are negative-input tests. A generator should block an unverified declaration, even if the resulting SQL would parse. The original eight-file replay remains useful for its narrower fixtures.

## 3. Option D needs a dependency check

```yaml
properties:
  a:
    type: integer
    constraints:
      valid: {kind: check, expression: "a < b"}
  b: {type: integer}
```

O1 observed one inferred field from [shorthand expansion](../../tools/constraints.cjs) and two column numbers in PostgreSQL's constraint catalog. The shorthand is invalid under the current specification, yet the helper accepts it. The expression survives. A dependency-based review that trusts fields alone may miss a change to b.

Use an owner-level check with both global pointers. For an opaque check, keep it at the owner until a parser or provider catalog has verified its participants. Expansion is structural and cannot prove a native expression is local.

## 4. Absence, provenance and order

- **PostgreSQL domains, P1.** With a [non-null domain](https://www.postgresql.org/docs/17/sql-createdomain.html), a column inheriting the rule and a second column with an explicit NOT NULL both reject null. Their catalog flags differ. The query also demonstrated a null from an unmatched outer join. A single boolean cannot convey local DDL, effective writes and uncertain result nullability simultaneously. Keep separate descriptors for view results and retain native provenance where required.
- **Unknown result, S3.** Omission and explicit false become identical after compaction. Preserve the false default for complete contracts. Add an explicit discovery diagnostic for unknown facts. Never manufacture a non-null promise from unavailable metadata.
- **Untyped SQLite, S2.** An ordinary column with no declared type stored integer, real and null. The strict table-type helper rejects omission. Do not fallback to TEXT. Distinguish an intentionally untyped column from a failed lookup.
- **BSON order, S4.** A generic map equality test cannot distinguish index key permutations. Use ordered index keys or exact text or bytes as appropriate. [MongoDB compound ordering](https://www.mongodb.com/docs/manual/core/indexes/index-types/index-compound/sort-order/) makes this observable. This was an object-equality test, not a live MongoDB run.
- **ClickHouse wrappers, C1.** ClickHouse local 26.3.81.11 accepted a null cast to `LowCardinality(Nullable(String))`. The current PoC expects an outer Nullable wrapper and rejects the valid declaration with nullable true. Keep the vendor type intact and parse its nesting.

## 5. Cross-cutting issues to test next

| Distinguishing pair | Risk in 0.4.0 | Safe handling now |
|---|---|---|
| Table omitted because an export lacked privileges vs table dropped | [Comparison rule 6](../../SPEC.md#comparison-and-preservation) requires equal scope. The header has no common machine-readable coverage declaration. | Require scope evidence outside the snapshot. Block destructive inferences when absent. |
| One changed native clause vs two independent opaque clauses on the same member | A member has one native descriptor. Arbitrary concatenation loses clause boundaries and placement. | Use the complete definition when no smaller owning members exist. Revalidate it against structured edits. |
| Rename versus drop and recreate with an identical shape | A unique structural match is evidence for an inference, not proof of data continuity. | Preserve stable IDs. Show inferred matches separately and require review for destructive consequences. |
| One target external to the dump vs an unresolved local reference | A missing pointer fails resolution even when late binding is intentional. | Keep literal target syntax in the native clause. Distinguish unresolved, external and intentionally late-bound in diagnostics. |
| Materialized definition versus its historical contents | Current rows and prior backfills are outside the format. | Keep data assertions separate. The [earlier ClickHouse run](../../poc/flyway/results/clickhouse/report.json) measured 20 for original and upgrade, 30 for fresh. |

These are specification review findings outside the 52 provider cases. They do not require a transition document.

## Recommended sequence

1. **Stop silent generator losses first.** Enforce nested field allowlists and profile checks. Reject unsupported physical names, include lists, selective actions, enforcement states and fragment languages with the exact member pointer. Test actual writes and catalog behavior alongside byte comparisons.
2. **Make structured declarations honest.** Qualify the primary-key nullability invariant by provider. Preserve native type spelling. Treat unverifiable single-property checks as unresolved. Retain the current canonical global pointers.
3. **Record evidence without changing boolean defaults.** Provide a common way to distinguish unknown, inherited, explicitly absent and intentionally opaque facts. Define scope for comparisons. Unknown scope must block automatic drops.
4. **Separate preservation from understanding in the next matrix.** Keep representation, discovery and generation as distinct measures. Add evidence labels within each cell for documentation, static checks, replay and behavioral verification. Test combinations such as PK × nullability and FK action × composite key. Report opaque-only coverage separately.

## Reproduction and limits

Source review used the existing inventory plus the linked provider documentation. The versioned DBAPI files are the baseline. Unversioned vendor links describe the referenced feature and do not certify every older edition. Case examples include DDL fragments, API configurations and comparisons. Only the probes identified in [results.json](results.json) ran here. Other acceptance checks are proposed tests. No production service was queried.

Run from the dbapi directory with the dependencies in package.json available.

```sh
node analytics/schema-gaps/probe.cjs
CLICKHOUSE=/absolute/path/to/clickhouse node analytics/schema-gaps/probe.cjs --record
node analytics/schema-gaps/build.cjs
```

The first command runs local SQLite, PGlite and helper tests. The optional CLI path enables the ClickHouse cast test. Only --record rewrites the saved observations. The characterization assertions intentionally fail if behavior changes. Review those differences after fixes. No migrations or specification files are modified by these tests.

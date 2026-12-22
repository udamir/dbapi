# DBAPI 0.1 discovery and generation rules

All 21 in-scope recommendations are adopted. [Browse the worked examples](architecture-c-options.md#jump-to-a-worked-example) and [compare the three assessment scopes](scopes.md). The tables below preserve the original baseline categories and counts.

**Selected architecture — C, compose and verify.** [Browse the alternatives and tests](architecture-c-options.html) or [read the detailed design](architecture-c-options.md). The baseline below retains G19 for historical comparability. Caller-only conditions are outside the implementation scope.

[Current matrix](DBAPI-0.1.0-compatibility.xlsx) · [Current assessment](README.md) · [Vendor examples and failed paths](gap-examples.md#4-complete-failed-cell-crosswalk)

## What would count as 100%?

Keep the same 37 providers, applicability, weights and pass criteria for the baseline. The workbook measures design fit. It contains 628 distinct failed provider–requirement pairs across 22 findings. Every failed pair includes discovery, 13 also include generation and 37 also include representation. A row is a test of a particular requirement. Two rows can cover the same physical feature.

| Scope | Discovery | Generation | Condition for a full pass |
|---|---:|---:|---|
| Schema | 3,702 / 3,784 | 3,091 / 3,094 | Recover physical definitions and the required write intent, then demonstrate equivalent behavior |
| Schema and application contract | 3,725 / 4,353 | 3,120 / 3,133 | Also recover the approved caller contract and verify every requested enforcement boundary |

Counts above are unweighted. The corresponding weighted percentages are 97.73% and 99.96% for schema, 88.90% and 99.84% overall. The 60% PostgreSQL allocation can mask failures elsewhere. Require zero failing applicable cells for 100%, even if a rounded percentage displays 100%.

### Options

| Option | Sources and outputs | Advantage | Limit |
|---|---|---|---|
| A. Database only | Read catalogs and DDL. Generate physical DDL. | Works without application access | Cannot recover undeclared intent, original write history or enforcement outside the database |
| B. Compose approved inputs | Add original migrations, previous DBAPI declarations, released schemas and provider registrations. Generate DDL and declared commands. | Recovers many missing facts with existing syntax | A declaration alone cannot prove deployment or prevent a bypass |
| C. Compose and verify | Use B and verify the actual command, runtime and enforcement paths in an isolated target | Tests the requested behavior directly | Requires reproducible deployment inputs and writer control. Some targets cannot satisfy database-wide guarantees |

**Use architecture C** for releases and keep A as a repeatable assessment of what the database exposes independently. Use the existing DBAPI document for all declarations. Source files, previous revisions, application bindings and test results are inputs or diagnostics. No new DBAPI document kind, coverage block or historical transition format is needed.

## Schema findings

| Finding and example | Discovery | Generation | Adopted rule | Acceptance test |
|---|---:|---:|---|---|
| [G05](gap-examples.md#g05) Constraint name origin | 15 | 0 | Preserve observed physical names. Read original DDL or a reviewed baseline for explicit versus generated names. Record unknown origin in diagnostics. | Compare two histories with the same final name. Claim authorship only with source evidence. |
| [G09](gap-examples.md#g09) Missing parent | 4 | 0 | Compose all sources, then resolve implicit references against the ordered primary key. Fetch missing parents within authorized scope. | Resolve a parent declared later with physical order b,a and PK a,b. Reject an absent parent or unequal arity. |
| [G10](gap-examples.md#g10) Derived key collisions | 15 | 0 | Reserve known names. Group by derived spelling, sort by exact tuple of local keys and normalized options, then assign suffixes. Preserve duplicate occurrences. | Shuffle input and catalog order. Require identical derived keys and unchanged SQL names. |
| [W12](gap-examples.md#w12) External functions and aggregates | 19 | 0 | Read stored bodies when available. Resolve external bindings against released module versions, signatures, hashes and registration commands using existing vendor expressions. | Register in a clean runtime and compare signatures and outputs. A missing artifact must fail. |
| [W13](gap-examples.md#w13) Key patterns | 10 | 0 | Read approved key builders, typed arguments, escaping rules and storage types into keyPatterns. | Round-trip keys with separators, empty segments and escaping. Samples alone cannot prove a template. |
| [W14](gap-examples.md#w14) Expiry | 2 | 0 | Import the expiry rule from writer configuration and commands. Preserve fixed versus refreshed expiry. | Test creation and a later update with a controlled clock. A [Redis TTL](https://redis.io/docs/latest/commands/ttl/) reading only gives remaining time. |
| [W15](gap-examples.md#w15) Dynamic fields | 14 | 0 | Set `additionalProperties: true` for confirmed open records. Report unknown closure in diagnostics. Use provider validators or approved schemas for required fields. | Introduce an unseen property and omit a commonly observed one. Do not claim a complete closed schema from samples. |
| [W17](gap-examples.md#w17) Write intent | 3 | 3 | Preserve native commands and independently verify the distinction for each provider below. Recover historical intent only from sufficiently complete original events. | Compare two histories leading to the same stored state. With only a snapshot, report the history as unresolved. |

### W17 — Three independent generation tests

Use existing operations. Keep vendor behavior inside the actual provider command. These fixed-value test fragments illustrate separate writes. Authorize a production operation only through a reviewed declaration.

```yaml
# Cassandra CQL. Clearing note and leaving it untouched are different operations.
operations:
  clearNote:
    writes: ["#/tables/orders"]
    command:
      language: cql
      statement: UPDATE sales.orders SET note = null WHERE id = 42
  changeQuantity:
    writes: ["#/tables/orders"]
    command:
      language: cql
      statement: UPDATE sales.orders SET qty = 1 WHERE id = 42
```

Seed a non-null note before each independent test. Verify that only clearNote removes the note. For JSON writes, preserve [Cassandra DEFAULT UNSET and DEFAULT NULL](https://cassandra.apache.org/doc/stable/cassandra/developing/cql/json.html) explicitly where applicable.

```yaml
# HBase shell. Remove all versions of this qualifier.
operations:
  clearNote:
    writes: ["#/tables/orders"]
    command:
      language: hbase-shell
      statement: "deleteall 'orders', '42', 'info:note'"
```

Seed two versions and a sibling qualifier. Verify both versions are hidden and the sibling survives. Preserve version-specific operations separately. The [HBase Delete API](https://hbase.apache.org/apidocs/org/apache/hadoop/hbase/client/Delete.html) distinguishes version scopes.

```yaml
# InfluxDB 3 Core. One complete point when the producer owns both fields.
operations:
  writeReading:
    writes: ["#/tables/sensors"]
    command:
      language: line-protocol
      statement: sensors,site=ny temp=20.0,humidity=40.0 1735689600000000000
```

For a new producer, prefer one complete point when atomic delivery of those fields is intended. For an existing two-write contract preserve both commands, timestamp precision, tag set and delivery boundaries. Never silently replace them with one write. Check the original [two-command example](gap-examples.md#w17) and test overlapping field values separately. [InfluxDB 3 Core](https://docs.influxdata.com/influxdb3/core/reference/line-protocol/) warns that conflicting duplicates flushed together can retain different values. A deterministic winner requires a verified ordering or deduplication mechanism, or a separately approved producer change. If the requirement cannot be reproduced, retain the failure.

## Application contract findings

| Finding and example | Discovery | Generation | Adopted rule | Acceptance test |
|---|---:|---:|---|---|
| [W01](gap-examples.md#w01) Format and metadata | 74 | 0 | Separate 37 exporter-controlled dbapi version cells from 37 release info cells. Emit the selected format version. Load optional info only from an approved release. | Verify dbapi on every export and verify absent info stays absent. Review the version scoring separately from recovery of an original version. |
| [W02](gap-examples.md#w02) Stable IDs | 22 | 0 | Retain IDs from the approved revision. Reconcile moves explicitly. A newly assigned ID has no past identity. | Rename and move an entity. Reject ambiguous identity matches. |
| [W03](gap-examples.md#w03) Schemas | 74 | 0 | Compose the approved schema registry into components.schemas using existing global references. | Resolve exact versions, validate examples and reject dangling references. |
| [W04](gap-examples.md#w04) Enabled actions | 32 | 0 | Import the approved allowlist. Do not equate grants with application intent. | Extra database grants must never enable new actions. |
| [W05](gap-examples.md#w05) Operations | 81 | 0 | Import approved query templates and application commands with their original language. | Replay representative approved commands. Exclude observed but unapproved queries. |
| [W06](gap-examples.md#w06) Inputs | 37 | 0 | Parse driver identifiers and native types. Obtain defaults, optionality, nullability and wire contracts from bindings. | Test omitted, null, defaulted and repeated arguments separately. |
| [W07](gap-examples.md#w07) Results | 37 | 0 | Combine observed result types with declared cardinality, decoder and schema. | Run zero, one and multiple-row fixtures. Verify the caller receives the expected type or error. |
| [W08](gap-examples.md#w08) Dependencies | 74 | 0 | Union verified parsed references with explicit reads and writes for dynamic paths. | Cover conditional writes. Flag unresolved dynamic targets instead of treating them as empty. |
| [W09](gap-examples.md#w09) Serialization | 22 | 0 | Read actual producer and consumer codec settings. | Round-trip large integers, exact decimals and timestamps through the caller. |
| [W10](gap-examples.md#w10) Document schemas | 20 | 0 | Bind versioned application schemas separately from storage checks. | Verify nested optional, null and unknown properties against the contract. |
| [W11](gap-examples.md#w11) Validation links | 20 | 0 | Resolve via pointers to the exact validator. Check effective mode and deployment. | Reject a stale link or a rule that enforces only a subset. |
| [W16](gap-examples.md#w16) External validator | 11 | 5 | Capture the actual validator expression, release and target. Verify its execution against every required write path. | Compare the six implementation discovery cells and five enforcement cells separately. |
| [G17](gap-examples.md#g17) Enforcement scope | 5 | 5 | Preserve the requested scope. Require native or unavoidable enforcement for database-wide validation. | Attempt invalid direct, application, bulk and patch writes. Any permitted bypass fails. |
| [G19](gap-examples.md#g19) Caller-only condition | 37 | 0 | Outside DBAPI scope. Keep any application precondition in the caller. | Verify that equal or reversed bounds yield an empty result without changing SQL or bindings. |

The historical baseline includes G19 for 37 providers. Preserve those measurements for comparison. Exclude this caller-only requirement from future DBAPI acceptance criteria and disclose the changed denominator. No new operation syntax is needed.

### G17 and W16 — Ten generation cells on five providers

Amazon DynamoDB, Apache Cassandra, Apache HBase, Azure Cosmos DB for NoSQL and Qdrant each have two checks. A declaration and a deployed enforcement mechanism are separate requirements. Keep the existing validation.scope, via and root validators. See the [database scope example](gap-examples.md#g17) and [operation scope example](gap-examples.md#w16).

1. Use native enforcement when the target supports the exact rule across every writer. Verify the deployed rule and failure behavior.
2. Otherwise, verify whether an existing mandatory validation path covers direct writes. Never install a new validator or change permissions as part of conversion. Inventory all permitted writers, including imports and background jobs. Validate the final state of partial writes with concurrency protection. Confirm invalid writes cannot commit through any route. Recheck after changes to permissions or deployment.
3. If bypass remains possible, database scope fails. Operation scope is a different contract that requires explicit approval. It cannot turn the original failing cell green. If the deliverable is strictly database DDL, an external service is outside that generator's capabilities.

## Implementation and scoring order

1. **Start with deterministic cases.** Test G10 against randomized catalog order. Audit W01 against the actual exporter. The 15 G10 cases test discovery. Check the 37 W01 format cases as exporter behavior separately. Recovering a previous author's version still requires evidence.
2. **Add composition and diagnostics.** Collect dependencies before validation. Check G09, G05 and W12–W15. Bind an approved revision for W01–W11. Use physical evidence for database facts, approved declarations for application intent and source DDL for authorship. Surface conflicts with the DBAPI path and required evidence. Never let a partial inventory authorize deletion.
3. **Test the generation blockers first on disposable targets.** Run the three W17 cases, then the ten G17/W16 checks. Verify both successful writes and expected rejections. Compare generated artifacts and resulting behavior against independent fixtures.
4. **Rerun the same matrix twice.** Retain database-only scores. Publish separate evidence-assisted results for the same provider, path and stage cells. Record which inputs were supplied and remove each required input in a negative test. Supplying the expected output as its own discovery oracle does not count. Keep unsupported cases and missing evidence visible. Do not convert a diagnostic, an untested condition or a narrowed scope into a pass.

Full coverage is conditional on complete independent evidence and a target that can implement every requested guarantee. A snapshot of arbitrary databases cannot meet those conditions in general. No matrix cells have been rescored by adopting these rules.

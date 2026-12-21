# DBAPI 0.1.0 discovery and generation gaps

**Implementation update.** [The combined discovery and operation generator](../../../../poc/operations/README.md) now supports explicit validation scope. The original measurements below remain the database-only baseline. The workbook adds Combined and Migration routes to expose conditional coverage. The 99.01% discovery scenario requires 536 supplied and verified inputs across providers. With nine additional independently verified writer facts, the ceiling is 99.11% across 545 inputs. The 100% generation scenario requires accepting operation-level behavior on all nine paths.

[Provider and path breakdown](impact.md) · [551 decisions and acceptance tests](analysis.json) · [Controlled experiment](experiment.json) · [External validation example](validator.yaml) · [Specification](../../../../SPEC.md) · [Matrix](../../../../compatibility/DBAPI-0.1.0-three-measures.xlsx)

**Recommendation.** Keep one DBAPI schema. Build the final document from a database inventory and explicitly approved declarations. Spend the first implementation effort on matching and validating those sources. The two remaining generation problems require separate treatment for external validation and sparse writes. Adding another generic type, a presence flag or a vendor family would leave both problems unsolved.

## What the numbers mean

The current workbook has 551 discovery failures across 40 paths and 37 providers. Nine of those pairs also fail generation. The other 542 have 522 generation NA ratings and 20 extension routes. No pair fails representation. Opaque DSL can retain supplied facts even when the database cannot return them. These are design assessments, not live conformance results.

| Measure | Raw applicable pairs | Applicable topics after grouping | Failing topics | Weighted fit |
|---|---:|---:|---:|---:|
| Discovery | 4,887 | 2,504 | 551 | 82.40% |
| Generation | 3,263 | 1,725 | 9 | 99.81% |

Every failed path in this baseline is individually scored. Other paths share topics. For each provider, divide failures by applicable topics, multiply by that provider’s project weight and sum. PostgreSQL has 60% weight. Raw pair counts and weighted percentages answer different questions. One operation can trigger several failures, and two registry rows can describe one missing dependency. Avoid treating the pair count as an estimate of engineering effort.

**PostgreSQL 17** contributes 7.445 percentage points of discovery shortfall. Its 17 gaps include 15 authoring or contract items and two runtime topics. **ClickHouse** has 15, all in the authoring or contract group. Neither has a scored generation failure. The [migration tests](../README.md#migration-evidence) establish compatibility for bounded sales fixtures. Unmodeled SQL and historical backfills remain outside that guarantee.

## Options and impact

| Approach | What it recovers | Main risk | Decision |
|---|---|---|---|
| A. Database catalog and migration replay alone | Persisted objects, types, declarations and actual constraints visible to the reader | Loses author decisions, runtime registrations and API contracts | Keep as the physical baseline |
| B. Compose with approved DBAPI and application artifacts | Identity, operations, schemas, keys, bindings and validation links where supported by evidence | Stale contracts can be attached to a changed entity | **Implement first** with conflict checks |
| C. Add provider adapters and independent behavior tests to B | External implementations, write policies, sparse semantics and historical checks | Requires provider access and separate writer tests | Add for the affected providers |
| D. Copy an opaque snapshot of everything into vendor DSL | Can retain original supplied definitions | Cannot infer missing intent or prove enforcement. Makes review noisy. | Reserve for an actual vendor definition |

**Sensitivity, not a rescore.** Keeping the original weights and denominators, if every W01–W08 failure could be supplied and verified, 431 pairs would be covered and a combined-input measure would reach 95.25%. Including W09–W11 brings that ceiling to 489 pairs and 97.49%. That is 15.09 percentage points of the current 17.60-point shortfall. These estimates assume complete inputs and successful verification. They do not improve the 82.40% catalog-only score. No baseline fit cells were changed.

## Repair plan

The first 11 rules account for 489 pairs. The remaining 62 concern implementations, key contracts, dynamic properties, external checks, sparse values and runtime state. Each row below has a corresponding per-pair test in [analysis.json](analysis.json).

| Rule | Gaps | Source and implementation | Reject or withhold when |
|---|---:|---|---|
| W01 | 74 | Have the exporter set `dbapi` for 37 profiles. Supply `info` from release metadata for the other 37. | The API revision is absent. Never use the server version as the API version. |
| W02 | 22 | Reuse an ID only through a proven mapping to the reviewed prior revision. | Several objects match, or drop and recreate could explain a rename. |
| W03 | 74 | Import the versioned schema registry through composition or external global pointers. Resolve component identities once. | Two definitions claim the same component, or the pinned file differs. |
| W04 | 32 | Preserve only approved `actions`. Treat grants as availability checks. | A database role can write but the public API has no enabled write action. |
| W05 | 81 | Bring in operation declarations from reviewed query files or application manifests. Include search commands. | Only a query log or an observed statement exists. |
| W06 | 37 | Retain names, schemas, required flags and slots under `command.parameters`. | Bound argument count, path or order differs from the native statement. |
| W07 | 37 | Import the decoder, result schema and cardinality from the client contract. | Empty, single and multi-row tests disagree with declared decoding. |
| W08 | 74 | Infer reads and writes from parsed commands and resolved catalog dependencies. Reconcile with explicit global references. | Dynamic SQL, external calls or an unresolved target leave impact unknown. |
| W09 | 22 | Bind application codecs to physical types and verify exact round trips. | Precision, bytes, timestamps or null handling are lossy. |
| W10 | 20 | Reference the canonical document schema. Preserve physical checks independently. | A JSON object check is the only evidence for a nested contract. |
| W11 | 16 | Resolve `validation.via` to an actual check or validator. Verify the covered assertions. | A target exists but enforces a weaker predicate. |
| W12 | 19 | Collect versioned module bodies, service registrations or library artifacts. Use root extensions for independent resources and preserve vendor grammar. | Only signatures are available, or a required binary or registered implementation cannot be verified in a clean environment. |
| W13 | 10 | Import approved Redis and Valkey key patterns, templates, parameters and storage type. | Sampling is the only source of the pattern. Test a valid unseen key. |
| W14 | 4 | Obtain expiration and validation rules from writer configuration. Exercise every write path. | One observed remaining TTL is the only evidence for a durable default. |
| W15 | 14 | Use `shape: open`. Declare only known fields with explicit evidence. Separate observed values from required properties. | A sample is being used to close an open schema. Test an unseen property. |
| W16 | 6 | Reference an external validator and inventory each route that can mutate data. | A required writer bypasses the policy or no deployed validator is available. |
| W17 | 3 | Model mutation semantics in provider commands and read semantics in result contracts. | A write, omission or deletion cannot be replayed with equivalent observable behavior. |
| W18 | 6 | Separate live channel listeners and large-object contents from persistent declarations. Keep durable dependencies in DBAPI. | The only difference is runtime state. Produce no DDL for it. |

### How to compose safely

1. Replay trusted migrations in an isolated database. Record provider version, permissions, inventory scope and incomplete catalog reads. Retain the native physical state, including explicitly declared and inherited settings.
2. Select a reviewed DBAPI revision and pinned client artifacts for the same deployment. Match stable identity, then unchanged keys in matched owners. A unique identical match may propose a rename. Do not silently restore actions or issue destructive SQL from that inference.
3. Expand property constraints and resolve global pointers before comparing. Keep physical types, native constraints and actual storage settings from the database. Keep API authorizations, codecs, operation bindings and client schemas from the approved artifact. Reconcile facts shared by both. For example, changing a column from numeric to text invalidates the old numeric decoder until verified.
4. Record conflicts and unavailable evidence in the audit output keyed by global pointer. Never infer false from an unreadable catalog attribute. Apply false defaults only to known declarations. Withhold an incomplete property or mark the inventory partial and block dependent generation. Avoid inventing an unknown boolean.
5. For migrations, allow unrelated verified changes only after checking dependencies. Require comparable complete scope and reviewed destructive intent for removals. For automated tests, bind arguments once, run positive and negative cases, and compare the resulting physical catalog independently.

**Concrete PostgreSQL example.** The [Orders example](../../../../examples/postgresql/orders.dbapi.yaml) includes a parameter bound to SQL slot `$1`, a named schema reference and a zero-or-one result. A unique index can help verify cardinality. It cannot establish that the caller exposes `findOrder`, chooses that parameter name or authorizes `saveOrder`. A migration removing a projected field must invalidate the result contract until its mapping is reviewed.

## All nine generation failures

**W16 covers six cases.** The target is a required validation guarantee. A portable declaration can name that guarantee, but a generated storage schema alone cannot install an application validator. Treat each proposed alternative as conditional on the target scope and verification. The nine rows affect six distinct providers.

| Provider and path | Proposed implementation | Acceptance test |
|---|---|---|
| DynamoDB · `collections.*.constraints.*.validation` | Bind each rule to a write service. A [conditional Put](https://docs.aws.amazon.com/amazondynamodb/latest/APIReference/API_Put.html) can guard a particular operation. Check the incoming item separately from conditions on existing state. | Try invalid new and replacement items, including an alternate writer. Verify rejection with no partial write. |
| DynamoDB · `collections.*.document.validation` | Validate the decoded item before marshalling. Preserve [attribute types](https://docs.aws.amazon.com/amazondynamodb/latest/developerguide/HowItWorks.NamingRulesDataTypes.html). | Test missing, explicit NULL, wrong type and negative totals across put, update and batch paths. |
| Cosmos DB for NoSQL · `collections.*.document.validation` | On the [flexible JSON model](https://learn.microsoft.com/en-us/cosmos-db/query/overview), validate final item state on create, replace and patch. Protect against concurrent changes. | Patch just one nested field to an invalid value. Test alternate clients and a stale version. |
| Qdrant · `collections.*.document.validation` | Apply payload schema checks before upsert and payload mutation. [Payload indexes](https://qdrant.tech/documentation/manage-data/payload/) provide filtering metadata, insufficient for a whole-document contract. | Test a valid vector with a malformed nested payload through both upsert and payload update. |
| Cassandra · `tables.*.properties.*.document.validation` | Decode the specific text or blob property with the pinned codec, validate it, and serialize it in the writer. | Reject valid CQL values containing malformed or contract-invalid JSON and check direct CQL access. |
| HBase · `tables.*.properties.*.document.validation` | Bind the validator to a family, qualifier and codec. Verify the [stored byte representation](https://hbase.apache.org/book.html) separately. | Try malformed bytes, an invalid document, an alternate qualifier and a bulk load. |

**W17 covers three cases.** Preserve `nullable` and `required` for their specified purposes. A single column flag cannot specify the effect of writes or distinguish values that collapse to the same read result.

| Provider · `tables.*.properties.*.nullable` | Provider-specific repair | Acceptance test |
|---|---|---|
| Cassandra | For [CQL JSON writes](https://cassandra.apache.org/doc/stable/cassandra/developing/cql/json.html), distinguish `DEFAULT UNSET` from `DEFAULT NULL` in the operation. | Seed a value, omit it under both modes, then send explicit null. Verify retained versus cleared values. |
| HBase | Preserve [Put and Delete](https://hbase.apache.org/book.html) operations and the read policy for qualifier versions. | Compare missing cells, zero-length bytes, omitted qualifiers and deletion of one versus all versions. |
| InfluxDB 3 Core | Preserve [line protocol](https://docs.influxdata.com/influxdb3/core/reference/line-protocol/) and the point identity. A field omitted in a duplicate-point write can retain its previous value. | Compare an omitted field on a fresh point with omission at the same table, tags and timestamp. Distinguish an absent field from a zero. |

**Rating policy.** Keep Not fit when the requirement is database-wide enforcement that cannot be emitted. If only API validation is required, generation may qualify for Fit via extension after a deployed validator and all writers have been checked. If the requirement concerns mutation behavior alone, assess the existing command DSL separately. Mark a DDL clause NA only if that specific requirement truly does not apply. Do not change a failed requirement to NA to increase the score.

## Minimal specification and tooling changes

- **Use existing syntax first.** Keep `extension` on a declaration for local DSL and `extensions.<kind>.<key>` at the root for named entities. Reuse `coverage`, `dependsOn`, `document.schema`, `validation.mode`, `via`, `actions`, `reads` and `writes`. No new root collection is needed.
- **Clarify one reusable distinction.** Define the validation guarantee per API or per database. DBAPI 0.1.0 now provides optional `validation.scope: operation | database`. Without explicit scope, never infer universal enforcement from an external validator. Require a global `via` pointer and verify target type, placement, version and deployment. The existing structural checks alone cannot prove these guarantees.
- **Strengthen tooling.** Add separate diagnostics for missing evidence, unsupported semantics and actual contradictions. The current [reader](../../../../tools/native.cjs) checks the extension envelope and certain targets. Add a check that a validator referenced through `via` is attached to the expected owner. A validator shared by several owners can remain independent with explicit references. For partial facts, issue a pointer-level report even if the global coverage status is partial.
- **Keep three measurements.** Within discovery, label every source as catalog, supplied or unknown. Within generation, record the target as DDL, service configuration or operation. Report combined-input scenarios separately from catalog-only results and retain the original denominator for comparisons.

## Reproducible checks and limits

[Experiment code](experiment.cjs) removed selected metadata, operation and contract fields from 13 normalized Orders examples. Reattaching the approved fields reproduced 13 documents exactly and restored 26 operations. The test checked 110 reference occurrences, mapping runtime parameter uses to their declarations. Removing one property from each inventory blocked all 13 merges. Removing saveOrder from each approved contract left every simulated physical projection identical. This demonstrates that more than one API can describe the same inventory. It is a synthetic split with a strict equality guard. It does not test live introspection, identity reconciliation across revisions or provider authorization.

The [DynamoDB example](validator.yaml) is a partial DBAPI declaration. Its root validator targets the collection and is referenced through `via`. Ajv accepted one valid input and rejected missing, null and negative totals. It tested the decoded JSON contract only. No DynamoDB deployment or direct-write restriction was exercised.

From this directory, run `python3 analyze.py` and `node experiment.cjs` with the DBAPI dependencies installed. The analysis checks provider weights, all 37 denominators per measure, failure sets, workbook totals and the prior pair register. [Machine-readable results](analysis.json) include the workbook digest, provider contributions and a test for every pair. The calculation reads the database-only sheets.

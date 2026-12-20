# Change review and workflow replay

[Report](README.md) · [Baseline](postgres.dbapi.yaml) · [Candidate patch](candidate.patch.json) · [Recorded result](review-result.json)

## Review finding

**Breaking for existing writers.** The proposed patch adds memo to OrderPayload.required and backs it with a new PostgreSQL CHECK on key presence. The type still allows JSON null. An older client can submit a previously valid order that now fails. The receipts projection is unchanged.

| Existing client payload | Baseline | Candidate | Evidence |
|---|---|---|---|
| Omits memo | Passed | Failed at write | Required-property error at /payload. Direct SQL replay failed with SQLSTATE 23514 on memo_present |
| Sends JSON null | Passed | Passed | Insert and read-back assertions passed |
| Sends a string | Passed | Passed | Insert and read-back assertions passed |

**Recommendation** — keep memo optional until writers supply the key and existing rows have been checked. Decide whether unknown and omitted have the same business meaning before backfilling. On a populated system, estimate affected rows separately using `SELECT count(*) FROM sales.orders WHERE NOT (payload ? 'memo')`. The test uses an empty isolated database and makes no claim about production data.

## 1. Review changes

Compare the baseline and proposed contract before running tests. A reviewer needs the stable entity ID, changed member, before/after semantics, consumer direction, evidence, uncertainty and affected tests. Review projected output separately from permitted input. Treat reordering required properties as immaterial while preserving ordered enum labels, positional arguments and composite keys.

Follow this example from declaration to failing client.

```text
OrderPayload.required adds memo
  → Orders.payload.document references OrderPayload
  → createOrder writes Orders.payload and validates the same component
  → persistAndRead.write calls createOrder
  → existing-writers / omitted memo fails before SQL
  → direct SQL confirms native rejection
```

The proposed reads and writes lists on operations are authored dependencies. They use JSON Pointers such as `#/tables/Orders/properties/payload`. The new CHECK lives at `#/tables/Orders/constraints/MemoPresent`. Keep catalog and parser evidence separate. Unknown dependencies require review. A passing fixture cannot establish universal compatibility.

| Change | Review focus | Test selection |
|---|---|---|
| Narrow accepted input | Old writer rejected | Replay old valid inputs, nulls and boundary values |
| Widen possible output | Old reader rejects new values | Verify candidate data against baseline result schemas |
| Modify JSON extraction | Silent missing or coerced results | Assert exact values and returned identity |
| Change a role or policy | Visibility expands or contracts | Repeat with role-specific fixtures |
| Replace an access path | Latency or uniqueness changes | Check duplicate semantics and representative query plans |

## 2. Automate the affected workflow

The [workflow](orders.arazzo.yaml) uses the repository's [experimental Testurio profile](architecture/05-workflows-testing.md). This DB-only sketch uses extension steps and local expression syntax. It is not a standalone standard Arazzo document. The [test suite](orders.test.yaml) owns examples and expectations. The [DBAPI document](postgres.dbapi.yaml) owns SQL, parameter binding, result cardinality and schemas.

The runner passes the inserted buyer ID into byBuyer, checks exactly one row, compares its order ID with the generated ID and checks buyer, currency and initial state. Each case rolls back, even on failure. Sequence numbers can advance, so assertions use returned IDs. No retries occur for writes.

Run the dependency installation from [the PostgreSQL study](postgres.md#reproduce) first, then use the same shell.

```sh
NODE_PATH="$deps/node_modules" node review.cjs
NODE_PATH="$deps/node_modules" node review.cjs --gate
```

The first command verifies the known regression and prints the review JSON. The second exits 1 for the demonstrated breaking change. Unexpected fixture or execution errors exit 2. Both modes were checked.

**Scope.** [review.cjs](review.cjs) is a trusted local fixture harness for this specific patch. It handles the illustrated add operations, a top-level required-field comparison, direct write dependencies, sequential SQL steps and equality checks. It asserts the expected regression as a self-test. A general CI implementation still needs arbitrary revision inputs, transitive dependency resolution, safe execution isolation, role-specific cases and configurable approval rules. Do not execute untrusted pull request commands with production credentials.

## Remaining decisions for the first release

- Which changes should block merging automatically, and who can approve an exception?
- Which consumers and test suites must remain compatible across releases?
- Should a proposed change be compared with the target branch, the last published contract, or both?
- Which test environments and roles should be available for database-backed workflow replay?

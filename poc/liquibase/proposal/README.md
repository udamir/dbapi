# A lossless Liquibase profile for DBAPI

**Proposal for discussion.** Keep [DBAPI Option D](../../../SPEC.md) as the current-state contract. Introduce a companion transition document for changes between versions and an optional source bundle for exact Liquibase reproduction. This proposal leaves the current wire format and both PoCs unchanged.

[Worked transition](clickhouse.transition.yaml) · [Source bundle manifest](source.yaml) · [Forward findings](../GAPS.md) · [Round-trip evidence](../reverse/README.md)

## What 100% can mean

| Goal | Acceptance test | Boundary |
|---|---|---|
| Lossless interchange | Import and re-export the complete supplied source tree. Every original relative path and byte digest must match. Compare effective changeset identities and Liquibase checksums with the pinned runner. | Achievable for complete, immutable bundles. Preserving an opaque extension earns preservation credit only. |
| Migration generation | For each supported version pair, generate a fresh changelog, run it from the exact baseline and compare all expected effects with an independent reference. | Requires explicit transition intent for effects absent from the snapshots. |
| Deployment equivalence | Compare selected, skipped, marked, repeated and failed changesets, catalog, data invariants, external effects and the specified recovery outcome on each pinned target. | Requires reproducible inputs, permissions and observable effects. A missing oracle prevents certification. |
| Exact original changelog from DBAPI snapshots alone | Recover original files, grouping, conditions, rollback, authors and data operations from two states. | Impossible in general. An empty migration and an update to existing rows can have identical before and after schemas. |

**Recommendation.** Target 100% preservation of supplied Liquibase projects and 100% tested equivalence for a published compatibility profile. Report portable generation coverage separately. No global compatibility percentage is justified by nine successful fixture changesets.

## Architecture options

| Approach | Original files | New migration from a diff | Common database model | Main cost |
|---|---|---|---|---|
| A. Encode Liquibase syntax in DBAPI entities | Partial unless originals are also retained | Good for modeled DDL | Couples entities to one runner | Every extension or runner change affects the common format |
| **B. Common state + transitions + source bundle** | **Exact when complete** | **Structured where possible, explicit native effects otherwise** | **Retained** | Requires a planner, artifact store and certification suite |
| C. Preserve only source files | Exact when complete | No inference for a new desired state | Retained | Users must author every change manually |

Choose B. A transition belongs to a pair of revisions. A single target version can be reached from multiple baselines with different data transformations. Storing one backfill inside the target table would lose that distinction.

## Proposed format

| Artifact | Owner and meaning | Required contents |
|---|---|---|
| DBAPI document | Desired durable state | Existing common entity collections, global pointers, stable IDs where needed, validation, dependencies and API operations. Keep database-specific settings inside each declaration's options. |
| Transition document | Author's intended change | Immutable from/to references, named steps, dependency edges, data selection, checks, retry and recovery. Each step may use common commands or an explicitly native implementation. |
| Source bundle | Original migration project | Root and complete resource tree, relative and logical paths, exact bytes, file digests, include ordering, classpath resources, extensions, driver and runner lock. Bind secrets by external reference. |
| Run evidence | Environment-specific observations | Baseline digest, runner and server versions, resolved context and label selections, property fingerprints, effective identity, checksum, selection outcome, actual execution order, catalog/data checks and recovery results. Keep evidence separate from authored declarations. |

The last three are companion files. Introduce no top-level Liquibase, PostgreSQL or ClickHouse collection in DBAPI. A runner adapter can maintain its own mapping between step pointers and effective changeset identities. Allow many-to-many mappings because one changeset can alter multiple objects and one step may need several deployment phases.

### Minimal changes to the common specification

1. **Identity.** Keep declaration keys by default. Allow stable IDs on every nested declaration. Resolve by ID, then scoped key, then unique identical shape. Keep inferred renames visible for review. Reject ambiguous and conflicting matches. A transition can explicitly pair old and new global pointers.
2. **Physical semantics.** Standardize ordered index terms, predicates, included fields, generated values, default expressions, key purpose, validation state and dependency edges. Distinguish queryable materialized views from the storage they own. Preserve native clauses in entity options. Do not equate ClickHouse layout with uniqueness.
3. **Known versus unknown.** Keep omitted boolean flags false. Store unresolved observations and unsupported paths in diagnostics. Reject certification when relevant information is missing. Preserve native Liquibase defaults and explicit values in their source documents.
4. **Canonical comparison.** Normalize common flags and map ordering. Preserve ordered key terms, enum order, SQL text, literal data and meaningful provider settings. Record the canonicalizer version. Report raw differences before applying narrowly documented exclusions such as an internal generated UUID.
5. **Explicit scope.** Record the expected entity inventory independently of the extractor. Every in-scope object needs a mapped declaration, a derived owner or an unresolved diagnostic. Comparing two incomplete exports can hide the same omission on both sides.

### Transition semantics

The [ClickHouse example](clickhouse.transition.yaml) extends the five existing schema changes with a historical backfill and a verification step. It is an illustrative draft. The current generator does not read it. Executing its SQL separately in chDB against the fixture returned one mismatched customer before backfill and zero afterward. Its historical filter applies only to the fixture with a single known old row. The proposed flow pauses writes until verification, whereas the [original probe](../reverse/rows.py) repairs a known missing row after another insert.

- Resolve document pointers against the transition file. Use global URI fragments for every cross-reference. Pin the source and target by digest in the release manifest. Validate that source and target pointers belong to the intended phase.
- Plan common changes from the diff. Explicit steps consume matching diff entries exactly once. Add data-only and verification steps even for an empty structural diff. Reject duplicated ownership, unhandled changes and dependency cycles.
- Order by `after` edges plus inferred dependencies. A prerequisite such as `writesPaused` needs evidence supplied by the deployment controller. Missing evidence blocks execution. A named requirement alone grants no permission.
- Use an explicit recovery mode for each mutating step. A reviewed inverse, restore from snapshot, manual reconciliation and irreversible loss are different outcomes. Missing recovery information blocks release. This example omits routine inverses and approvals to demonstrate an unapproved draft.
- Use a native fallback only when it has a pinned implementation, declared effects and independent checks. Mark unknown custom code opaque and block automatic regeneration. Preserve the original resource for exact export.
- Separate **restore original** from **generate new delta**. Restore returns the original files unchanged. Generation emits new immutable changesets on the declared baseline. Never append a regenerated copy of changes already applied.

## Liquibase feature matrix

| Feature | Current evidence | Proposed profile behavior |
|---|---|---|
| YAML and formatted SQL, includes, DBMS and prod context | Tested in the forward fixture | Add XML, JSON, includeAll ordering, nested resources, encodings and property substitution. Preserve every file verbatim. |
| Changeset identity and execution | Reverse PoC creates new deterministic IDs | Preserve author, ID and effective path, including logical paths. Verify with [Liquibase identity rules](https://docs.liquibase.com/oss/user-guide-4-33/what-is-a-changeset?entryId=3Fd2XSlezWaxl2vQo7gdEw). Keep bundle SHA-256 separate from Liquibase checksums. |
| Preconditions, labels, contexts and parameters | Partial selection coverage | Exercise pass, failure and error paths. A [MARK_RAN result](https://docs.liquibase.com/oss/user-guide-4-33/what-are-preconditions?entryId=6XsCn6xgjyAnmwxL0833hP) does not prove that the DDL ran. |
| Repeatability and deployed baseline | Fresh offline plans only | Test first apply, unchanged second apply and edited repeatable changes. Capture [runAlways](https://docs.liquibase.com/oss/reference-guide-4-33/changelog-attributes/runalways), runOnChange and history before and after each run. [DATABASECHANGELOG](https://docs.liquibase.com/oss/user-guide-4-33/what-is-the-databasechangelog-table) alone is insufficient to reconstruct every historical execution. |
| DDL, rename, constraints, indexes and views | Nine generated changesets across two providers | Expand by change type and database version. Test dependencies, compound keys, partitions, foreign keys, policies, grants, routines and unsupported features. Verify against independent native catalogs. |
| DML, loadData, transformations and backfills | One controlled historical repair | Capture source data files and digests, mappings, checkpoint strategy, retry rules, concurrent-write boundary and per-key invariants. |
| SQL files, delimiters, modifySql and native executors | Rendered SQL subset | Retain exact input, executor configuration, transaction settings and rendered output. Exercise errors and transaction boundaries with the real runner. |
| Java extensions and external effects | Untested | Pin classpath and implementation digests. [Custom changes](https://docs.liquibase.com/pro/reference-guide-4-33/change-types/customchange) can execute Java tasks. Require an isolated integration test and effect oracle. |
| Rollback, tags and restore | No generated recovery suite | Distinguish [automatic rollback](https://docs.liquibase.com/oss/user-guide-4-33/what-automatic-rollbacks-does-liquibase-support), custom rollback and backup restore. Compare recovered data as well as schema. Test partial failure and retry. |
| Server operations | PGlite and chDB only | Run real Liquibase updates through JDBC on disposable servers. Include ClickHouse replica convergence, materialization and mutation completion where applicable. |

## Certification and rollout

1. **Preservation first.** Package the full project and dependency closure. Restore into an empty directory, compare file sets and bytes, then have the pinned Liquibase runner resolve and validate both trees. The sample manifest covers the supplied input files and dependency lock only.
2. **Independent equivalence.** On identical seeded databases, apply the original change and generated change separately. Compare the native catalog, DBAPI tree, relevant row sets and side effects. Include fault injection, a second update, interruption, recovery and reapplication. The current fixture already detects a deleted PG index and a missing CH view.
3. **Release gate.** Publish a versioned test manifest for each engine, adapter, edition and Liquibase version. For each category report passed cases divided by all applicable cases. Count untested, blocked and opaque cases as unpassed for behavioral equivalence. Document exclusions before running tests. An empty denominator is unassessed. Do not average across categories or use popularity weights for conformance.
4. **Separate safety from fidelity.** The original and generated ClickHouse migrations both produced a total of 20 against 30 in source rows. They agree with each other and fail the business check. Exact reproduction and readiness for deployment require separate verdicts. A corrected backfill is a new migration with a new expected outcome.

# Part IV. ASpec — specification lifecycle management

## 14. ASpec target architecture

ASpec manages specification evolution through explicit, reproducible migrations. It is not a mandatory dependency of other projects. Its existing design identifies layout, revision, graph, assembly, comparison, migration, Git workflow and rebase modules; verify the extraction boundaries against actual source code.

```mermaid
flowchart TD
  CLI[CLI / SDK / MCP] --> CORE[ASpec Core]
  CORE --> W[Workspace: discovery and configuration]
  CORE --> M[Migration: capture, patch, replay, preconditions]
  CORE --> V[Versioning and history]
  CORE --> G[Dependency graph and propagation]
  CORE --> R[Git merge, rebase and conflicts]
  CORE --> P[Publishing, bundles and reports]
  CORE --> F[Lifecycle providers]
  F --> O[OpenAPI] & A[AsyncAPI] & PR[ProtoAPI] & GR[GraphAPI] & D[DBAPI] & AR[Arazzo]
  CORE -. optional .-> RT[Runtime migration integrations]
```

## 15. Two ASpec adoption modes

Do not force users to reorganize existing repositories into managed trees.

| Capability | Native mode | Managed mode |
|---|---|---|
| Repository structure | Preserved | ASpec-managed |
| Validation and linting | Yes | Yes |
| Semantic diff | Yes | Yes |
| Reference resolution | Yes | Yes |
| Migration capture | Optional | Mandatory |
| Per-element versioning | No | Policy-driven |
| Dependency version propagation | Analysis only | Managed |
| Semantic Git merge | Optional | Yes |
| Generated specification tree | No | Yes |
| Check unrecorded changes | Optional | Mandatory |

Both modes publish compatible semantic change reports and addresses. Native mode extends standalone linting; managed mode generalizes the existing contract-tree design.

## 16. Workspace organization

```text
trading-service/
  aspec.yaml
  contracts/
    rest/openapi.yaml
    rpc/execution.protoapi.yaml
    events/asyncapi.yaml
    database/dbapi.yaml
  migrations/
    INIT.yaml
    TR-101.yaml
    TR-102.yaml
  workflows/order-lifecycle.arazzo.yaml
  tests/
    order-lifecycle.test.yaml
    fixtures/
  architecture/architecture.mmdx
  dist/
    contracts/
    diagrams/
    manifest.json
```

Proposed ASpec workspace configuration, not a new domain specification:

```yaml
contracts:
  orders:
    format: openapi
    entry: contracts/rest/openapi.yaml
    lifecycle: managed
  execution:
    format: protoapi
    entry: contracts/rpc/execution.protoapi.yaml
    lifecycle: managed
  events:
    format: asyncapi
    entry: contracts/events/asyncapi.yaml
    lifecycle: native
  storage:
    format: dbapi
    entry: contracts/database/dbapi.yaml
    lifecycle: managed
migrations:
  directory: migrations
lint:
  rulesets:
    - ./rules.yaml
```

Preserve existing configuration compatibility and tree layout via the OpenAPI provider. One logical workspace may include independent contracts; DBAPI itself does not contain project orchestration.

## 17. Universal migration format

Retain the existing ASpec migration syntax and four fundamental operations (add, remove, update, rename). One business change can affect several specifications in one migration.

```yaml
migration: TR-102
tag: TR-102
title: Add execution identifier
changes:
  - file: contracts/rest/schemas/Order.yaml
    add:
      - path: /properties/executionId
        value:
          type: string
          format: uuid
  - file: contracts/database/resources/orders.yaml
    add:
      - path: /properties/execution_id
        value:
          type: uuid
          nullable: true
```

The exact paths depend on the managed-tree layout. Derive updated source tree, versions, reference updates, semantic changes, impact, history and bundles from explicit intent. Keep structural patch semantics distinct from semantic classifications.

### 17.1 Migration identities

| Attribute | Purpose |
|---|---|
| Migration ID | Unique logical identity |
| Tag | External task reference |
| Base revision | Contract state at authoring |
| Content digest | Immutable migration identity after merge |
| Dependencies | Ordering constraints when required |
| File changes | Explicit change intent |

Retain existing tag/base mechanisms; add only necessary fields. Git commit hash alone is insufficient because rebasing can change it without changing intent.

### 17.2 Replay invariants

```text
apply(base, migration, policy) = target
capture(base, target) -> migration
apply(base, migration) -> equivalent target

apply(apply(base, A), rebased B)
  = apply(apply(base, B), rebased A)
```

The last equality applies only to genuinely commuting changes under equivalent policies. Report conflicts instead of silently choosing outcomes. Replay must pin relevant policy and tool versions.

### 17.3 Identity selectors

Keep ASpec extended JSON Pointer, e.g. `/parameters/[in=query,name=limit]`. Format providers define identity rules.

| Format | Identity |
|---|---|
| OpenAPI parameter | in + name |
| Protobuf field | Field number within message |
| GraphAPI argument | Argument name |
| DBAPI index | Namespace and index identity |
| Arazzo step | stepId |

Identity does not imply unordered semantics. Arazzo step order and other order-sensitive arrays must be preserved.

## 18. Versioning and compatibility policies

```ts
interface VersionPolicy {
  classify(changes: ComparisonResult, context: VersionContext): VersionDecision;
  propagate(change: VersionDecision, dependencies: SemanticIndex): VersionPropagation[];
  validate(proposed: VersionDecision): Diagnostic[];
}
```

| Policy | Usage |
|---|---|
| aspec-openapi | Preserve existing endpoint/model policy |
| semver | Contract-level versioning |
| revision | Increment on each accepted change |
| database | Ordered evolution with compatibility findings |
| manual | Explicitly assigned version with validation |

The existing rule against breaking published REST endpoints is a policy, not a universal constraint. Database changes may be intentionally breaking when coordinated with application upgrades.

Dependency propagation: recompute affected references; evaluate usage contexts; apply policy; iterate to a stable state; produce impact report. Treat cycles explicitly (e.g. strongly connected components); do not allow unbounded revision cascades.

## 19. Specification migrations vs runtime migrations

```mermaid
flowchart TD
  M[ASpec migration: immutable intent] --> A[Document apply: pure and deterministic]
  A --> C[Updated contracts]
  M --> R[Runtime planner: environment-aware]
  R --> P[Approved execution plan]
  P --> D[Updated deployed resources]
```

`aspec migration apply` must retain document-only behavior. Runtime execution uses separate commands and authorization. A semantic diff is not an executable plan: plan the complete transition, including resource dependencies, temporary structures and data transformations, not one change at a time.

## 20. Runtime migration extension

Keep environment-independent exceptional instructions in a companion file or optional extension to an ASpec migration. PoC-10 compares both approaches.

```yaml
migration: TR-102
runtime:
  provider: postgresql
  instructions:
    - id: backfill
      phase: beforeConstraints
      script: ./scripts/backfill-execution-id.sql
    - id: verify
      phase: after
      workflow:
        source: ../workflows/verification.arazzo.yaml
        workflowId: verifyExecutionIdentifiers
```

Phases are provisional. Production planning must place instructions at explicit dependency points, rather than solely global before/after hooks. Do not duplicate ordinary schema changes in a second hand-written DSL.

```ts
interface RuntimeMigrationProvider {
  readonly id: string;
  inspect(target: RuntimeTarget): Promise<ObservedState>;
  plan(transition: ContractTransition, observed: ObservedState, context: PlanningContext): Promise<MigrationPlan>;
  executeStep(step: MigrationStep, context: ExecutionContext, signal: AbortSignal): Promise<StepOutcome>;
  verify(expected: ContractSnapshot, context: ExecutionContext): Promise<VerificationResult>;
}
```

A transition contains previous/desired snapshots, the applied ASpec migration, semantic changes and explicit transformation instructions.

### 20.1 Generated plan

```ts
interface MigrationPlan {
  id: string;
  migrationId: string;
  sourceDigest: string;
  targetDigest: string;
  migrationDigest: string;
  provider: string;
  providerVersion: string;
  targetFingerprint: string;
  steps: MigrationStep[];
  risks: MigrationRisk[];
  preconditions: Precondition[];
}
```

An approved plan is immutable. Reject stale plans if live state no longer satisfies required preconditions. Include native commands, script digests, execution order, policy, verification and risk evidence; resolve secrets only at runtime.

### 20.2 Runtime lifecycle

```mermaid
flowchart TD
  A[Committed ASpec migration] --> B[Reconstruct source and target]
  B --> C[Inspect actual runtime]
  C --> D{Unexpected drift?}
  D -->|Yes| E[Block or reconcile explicitly]
  D -->|No| F[Generate execution plan]
  F --> G[Risk assessment and approval]
  G --> H[Execute with checkpoints]
  H --> I{Verification passed?}
  I -->|Yes| J[Record verified migration]
  I -->|No| K[Failed or partially applied]
  K --> L[Resume, compensate or roll forward]
```

### 20.3 Execution history

Git inventory is authoritative for specification history; runtime history is target-specific.

```ts
interface RuntimeMigrationRecord {
  migrationId: string;
  migrationDigest: string;
  planDigest: string;
  targetId: string;
  providerVersion: string;
  status: "running" | "applied" | "verified" | "failed" | "partiallyApplied";
  steps: StepExecutionRecord[];
  startedAt: string;
  completedAt?: string;
}
```

| Provider | Ledger location |
|---|---|
| PostgreSQL | Dedicated migration table |
| ClickHouse | Supported durable metadata storage |
| MongoDB | Metadata collection |
| Redis | External durable ledger or explicitly configured storage |
| Generic deployments | File or external database |

Do not claim exactly-once execution for arbitrary external operations. Where effects and ledger updates are not atomic, recover via idempotency, postconditions and explicit uncertain outcomes. Maintain ordered pending migrations per target; do not skip required intermediate transformations.

### 20.4 Migration safety

| Risk | Required behavior |
|---|---|
| Destructive change | Deny unless explicitly approved |
| Unsupported change | Block planning |
| Unexpected drift | Block or reconcile explicitly |
| Concurrent migration | Provider-supported locking |
| Failed non-transactional operation | Preserve partial execution state |
| Unknown outcome | Inspect before retry |
| Ambiguous data transformation | Require explicit strategy |
| Rollback | Distinguish structural reversal from data recovery |

Reverse schema diff cannot recover deleted data. Support transaction rollback, compensation, resume, backup recovery and roll-forward according to provider capabilities. Do not automatically generate rollback for every migration.

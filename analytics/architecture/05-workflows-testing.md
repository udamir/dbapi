# Part V. Arazzo and Testurio

## 21. Workflow architecture

Implement standard Arazzo before introducing an explicitly versioned Testurio profile for additional protocols. [Arazzo 1.1](https://spec.openapis.org/arazzo/latest) includes OpenAPI/AsyncAPI descriptions, synchronous and asynchronous interactions, correlation, dependencies, expressions and workflow composition. Validate exact grammar and behavior against the normative specification.

```mermaid
flowchart TD
  A[Standard Arazzo: OpenAPI and AsyncAPI] & E[Testurio profile: ProtoAPI, GraphAPI, DBAPI] --> C[Workflow compiler]
  C --> P[Workflow execution model]
  P --> T[Testurio runtime]
  T --> H[HTTP / gRPC / GraphQL / WebSocket / TCP]
  T --> M[Kafka / RabbitMQ]
  T --> D[PostgreSQL / ClickHouse / MongoDB / Redis]
```

### 21.1 Extension strategy

```yaml
arazzo: 1.1.0
info:
  title: Order Lifecycle
  version: 1.0.0
sourceDescriptions:
  - name: orders
    type: openapi
    url: ./orders.openapi.yaml
x-testurio-profile: '0.1'
x-testurio-sources:
  - name: storage
    type: dbapi
    url: ./storage.dbapi.yaml
workflows:
  - workflowId: executeOrder
    steps:
      - stepId: createOrder
        operationId: $sourceDescriptions.orders.createOrder
        successCriteria:
          - condition: $statusCode == 201
        outputs:
          orderId: $response.body#/id
      - stepId: verifyStorage
        x-testurio-operation:
          source: storage
          operationId: getOrder
          input:
            orderId: $steps.createOrder.outputs.orderId
        x-testurio-criteria:
          - path: /data/status
            equals: FILLED
```

Provisional profile syntax. Standard Arazzo validators may reject an extended step lacking a standard operation/workflow target. Use an explicit profile validator; do not call extended documents universally compliant. PoC-15 compares namespaced extensions with a companion overlay while preserving unmodified standard documents.

## 22. Common operation descriptors

```ts
interface OperationDescriptor {
  ref: ElementRef;
  id: string;
  kind: string;
  input?: SchemaDescriptor;
  output?: SchemaDescriptor;
  interaction: "request-response" | "send" | "receive" | "stream" | "query" | "command";
  details: unknown;
}
```

`details` is typed by the provider. Preserve native semantics.

| Specification | Operation-specific details |
|---|---|
| OpenAPI | Method, path, parameters, media types |
| AsyncAPI | Channel, message, action, bindings |
| ProtoAPI | Service, RPC method, streaming flags, message types |
| GraphAPI | Operation kind, selection set, variables, result type |
| DBAPI | Native command, binding parameters, result cardinality |

GraphQL field identity is insufficient without a valid selection set; Protobuf encoding needs correct descriptors and field semantics. Do not synthesize OpenAPI for non-REST protocols.

## 23. Testurio workflow compiler

| Stage | Responsibility |
|---|---|
| Load | Resolve workflow and source descriptions |
| Validate | Standard/profile validation |
| Resolve | Link steps to callable operations |
| Bind | Match workflow parameters to operation inputs |
| Compile | Parse expressions into safe AST |
| Analyze | Validate dependencies and output references |
| Prepare | Determine components and subscriptions |
| Emit | Produce an execution plan |

Validate as much as possible offline.

```ts
interface WorkflowPlan {
  workflowId: string;
  inputs?: SchemaDescriptor;
  steps: CompiledStep[];
  outputs: OutputBinding[];
  dependencies: WorkflowDependency[];
  sourceDigests: string[];
}
interface CompiledStep {
  id: string;
  operation?: OperationDescriptor;
  inputBindings: InputBinding[];
  dependencies: string[];
  successCriteria: CompiledCriterion[];
  outputBindings: OutputBinding[];
  timeoutMs?: number;
  onSuccess?: ControlAction[];
  onFailure?: ControlAction[];
}
```

Conditional jumps, nested workflows and repeated execution require a runtime state machine, not just a DAG.

## 24. Workflow runtime

Keep existing Testurio TypeScript DSL and protocol components compatible. Initially reuse execution primitives without replacing the existing static scenario executor.

```mermaid
flowchart LR
  A[TypeScript DSL] --> B[Existing scenario executor]
  C[Arazzo] & E[Testurio test specification] --> D[Workflow runtime]
  B & D --> F[Shared execution primitives]
  F --> G[Protocol and database adapters]
  F --> H[Execution events and reporters]
```

Step states: `PENDING -> READY -> RUNNING -> PASSED | FAILED | CANCELLED`, with `SKIPPED` for unselected steps. Each attempt has its own identity and deadline. Expose outputs only according to workflow semantics. Support sequential execution, asynchronous coordination, nested workflows, conditional actions, bounded retries, cancellation and guaranteed cleanup. Consolidate executors only after PoC evidence.

### 24.1 Asynchronous event handling

```mermaid
sequenceDiagram
  participant T as Testurio
  participant A as REST API
  participant K as Kafka
  T->>K: Establish subscription
  T->>A: Submit order
  A->>K: Publish execution event
  A-->>T: Return order identifier
  T->>T: Match buffered event with order ID
```

A receive subscription created after a triggering request may miss a fast event. Prepare subscriptions in advance where needed, correlate and buffer events, isolate ownership between tests, define duplicate/unmatched-message behavior, bound buffers and retention, fail explicitly on overflow, and clean up hooks belonging to unselected branches. Implement `dependsOn` according to actual Arazzo semantics, not blanket parallelism.

### 24.2 Runtime expressions

Use a dedicated parser and evaluator, never JavaScript `eval()`. Implement standard expressions/selectors first; namespace provider-specific extensions. Distinguish missing, null, invalid paths and empty results. Preserve numeric precision.

### 24.3 Operation execution

```ts
interface OperationExecutor {
  readonly provider: string;
  supports(operation: OperationDescriptor): boolean;
  prepare(operation: OperationDescriptor, context: RuntimeContext): Promise<PreparedOperation>;
  execute(operation: PreparedOperation, input: unknown, context: RuntimeContext, signal: AbortSignal): Promise<OperationResult>;
}
```

| Protocol | Native result data |
|---|---|
| HTTP | Status, headers, body |
| gRPC | Status, metadata, trailers, response |
| GraphQL | Data, errors, extensions |
| Messaging | Payload, headers, correlation metadata |
| Database | Rows, affected count, native result metadata |

Common envelope exposes shared execution state without imposing HTTP status on every protocol. Streaming sessions, half-close, terminal status, polling and cancellation must preserve native behavior. Correlation determines event ownership; assertions determine correctness. Do not ignore a correlated but incorrect event in the hope of finding a passing one.

## 25. Testurio test specification

Arazzo describes reusable workflows; Testurio describes test circumstances. Keep separate documents.

```yaml
testurio: 0.1.0
info:
  title: Order Execution Tests
sources:
  lifecycle: ./order-lifecycle.arazzo.yaml
tests:
  - id: valid-order
    workflow: lifecycle.executeOrder
    cases:
      - name: Minimum volume
        inputs:
          symbol: EURUSD
          volume: '1000'
      - name: Standard volume
        inputs:
          symbol: EURUSD
          volume: '100000'
    expect:
      status: passed
  - id: invalid-order
    workflow: lifecycle.executeOrder
    inputs:
      symbol: INVALID
      volume: '1000'
    expect:
      status: failed
      step: createOrder
      criteria:
        - statusCode: 400
```

Negative-test criteria are provisional. An expected business rejection must not pass on unrelated timeouts or infrastructure failures.

| Capability | Testurio specification |
|---|---|
| Suites and cases | Yes |
| Parameterized inputs and external datasets | Yes |
| Fixtures and lifecycle hooks | Yes |
| Mocks and service virtualization | Yes |
| Proxying and fault simulation | Yes |
| Expected failures | Yes |
| Parallel isolation | Yes |
| Negative event assertions | Yes |
| Reporting configuration | Yes |

Do not duplicate Arazzo control flow. Always attempt cleanup; report cleanup failures separately. Poll only read-only or explicitly idempotent operations unless a safe retry strategy is declared.

## 26. Execution environments

Keep environment endpoints and credentials outside specifications and workflows.

```yaml
environment: integration
bindings:
  orders:
    baseUrl: http://orders:8080
  execution:
    address: execution:50051
  events:
    brokers:
      - kafka:9092
  storage:
    driver: postgresql
    connection:
      host: postgres
      database: trading
      username: $env.DB_USER
      password: $secret.DB_PASSWORD
```

Proposed shared binding format. Resolve secrets only at runtime; never embed them in plans, reports, documentation bundles or source maps. Scope credentials and provider permissions to the intended operation.

## 27. Testurio migration integration

```mermaid
flowchart TD
  A[ASpec migration runtime] & T[Testurio] --> C[Shared database connectivity primitives]
  C --> P[PostgreSQL] & H[ClickHouse] & M[MongoDB] & R[Redis]
```

Share connection, query, native type and cancellation primitives where feasible, not the full execution engines. Introspection and DDL planning do not belong in Testurio core. PoC-16 validates whether existing adapters can be reused or extracted without cycles or API breaks.

# DBAPI operation migrations

The input is an ordinary DBAPI 0.1.0 revision. The output is executable CommonJS for an application writer. A second DBAPI revision can be supplied for an upgrade. No transition document, sidecar manifest or additional declaration format is required.

## Run locally

From the dbapi directory with the package dependencies installed, run

```sh
npm run test:operations
node tools/migrate-operations.cjs poc/operations/examples/dynamodb.dbapi.yaml writer.cjs
```

The generated module requires Node.js and Ajv 8. Use a host-owned Map to hold the active routes. The host supplies a trusted dispatch function that authenticates, encodes the validated final record, and performs the exact requested write. Keep the registry and dispatch function private. Never let a caller provide an arbitrary route or alternate transport.

```js
const routes = new Map()
const installed = require('./writer.cjs')(routes)
const preview = installed.execute('save', {
  document: {pk: 'ord-1', total: 7}
}, request => request)
console.log(preview)
```

Install an upgrade with `require('./poc/operations/generated/dynamodb-v2.cjs')(routes)`. It compares the prior compiled plan, installs all handlers together, invalidates the old handles and permits a retry of the same version. The demonstration upgrade raises the minimum total to two. Installations affect one in-memory registry and must be applied on every writer at startup or rollout. The host controls deployment, traffic, persistence and rollback. Changes to undeclared physical DDL are outside this compiler.

## Nine bounded generation routes

| Provider example | Operation coverage | What the test checks |
|---|---|---|
| [DynamoDB](examples/dynamodb.dbapi.yaml) | Two independent document validators | Reject an absent key and invalid totals independently before a PutItem dispatch. |
| [Cosmos DB](examples/cosmosdb.dbapi.yaml) | Document validation | Validate the decoded final item before CreateItem. |
| [Qdrant](examples/qdrant.dbapi.yaml) | Document validation | Validate the payload before the host binds point metadata and vector. |
| [Cassandra](examples/cassandra.dbapi.yaml) | Property validation and sparse writes | Validate decoded payloads. In the separate samples table, bind a JSON value with DEFAULT UNSET. Omission preserves old fields. Clear sends an explicit null only for value. |
| [HBase](examples/hbase.dbapi.yaml) | Property validation and sparse writes | Validate decoded payloads. Build separate Java client requests for empty cells and deletion of the qualifier across versions. |
| [InfluxDB 3 Core](examples/influxdb3.dbapi.yaml) | Sparse writes | Produce integer line protocol with seconds precision. An omitted field stays absent on the wire and zero is emitted explicitly. A duplicate point can retain an earlier field. |

The five final-document cases use a single required decoded document argument. Two independent DynamoDB validation paths bring that total to six. The caller must pass the final image. Partial patches, bypass paths, server-side merges and direct writes are outside this guarantee. The three sparse examples implement the specific command shapes shown. An omitted field and an explicit clear may be indistinguishable after reading. The generator cannot reconstruct past write intent.

The tests run generated code against an inspection callback. They exercise argument and validator checks, the resulting dispatch instructions, installation, upgrade and rejection paths. They do not connect to these six services. The registry does not implement a vendor driver. Do not claim database-wide enforcement from these routes. The PostgreSQL and ClickHouse SQL migration tests are independent.

## Discovery

Run `node tools/discovery.cjs inventory.yaml approved.yaml combined.yaml`. The output is another DBAPI document. Files are created exclusively. Existing files are never replaced. Pin all external references and place files together when using relative references.

1. Supply catalog exports produced by the [Flyway](../flyway/README.md) or [Liquibase](../liquibase/README.md) tools, or an equivalent normalized provider export. Supply the reviewed revision corresponding to that physical inventory.
2. The importer omits known false flags. It checks database identity. Verify compatible visibility before composition. The live inventory retains ownership of physical facts. Approved release metadata, missing IDs, operations, serialization and schemas may fill gaps. Empty action lists remain explicit denials. Missing operation dependencies, invalid argument slots and conflicting facts block composition.
3. For an independently checked resource outside normal catalog discovery, append each verified pointer as a quoted CLI argument. Allowed examples include `'#/keyPatterns/Orders'`, `'#/extensions/searchIndexes/billing'`, `'#/functions/One/$body'` and `'#/collections/orders/properties/buyer'` on an open collection. A pointer selects the declaration from the approved DBAPI file. The tool cannot verify a remote binary, key convention or writer policy merely from a pointer.
4. Review the printed evidence list. Recovered native validation links require matching physical constraints and independent semantic checks. A conflicting snapshot blocks publication. Reconcile confirmed changes in a reviewed revision and retry.

The PoC accepts unchanged declaration keys and requires compatible physical projections. PostgreSQL and Supabase SQL statement checks use a parser for the demonstrated relations and parameter forms. Other providers rely on explicit dependencies and adapter verification. Ambiguous renames, arbitrary SQL dependencies and proof of complete external enforcement remain outside automatic recovery.

Run `npm run build:operations` to rebuild only the six isolated examples and their eleven executable installation and upgrade fixtures. The versioned DBAPI inputs are the source of truth.

## Supplying the last nine writer facts

On a partial inventory, verified application read semantics may supply an absent nullable flag for a sparse property with an explicit Cassandra, HBase or InfluxDB writer. The operator must select the exact global path, for example `'#/tables/samples/properties/value/nullable'`. This never overrides an explicit false value. The evidence must establish that an absent observation really is unknown and that the approved read contract allows null. Do not select this option for a known non-null contract. DynamoDB exposes two independent rules through `document.validation.via` and `extensions.validators`. Each validator uses `$definition` with an inherited or explicit JSON language. These rules apply only to the reviewed writer.

The six writer fixtures exercise reconstruction with these facts removed, followed by recompilation to identical JavaScript. They test explicit selection of reviewed facts, not retrieval of remote deployment evidence. Independently validate the writer configuration and test bypasses before release.

The suite also removes operations and schemas from all 37 profile fixtures and recomposes them using the reviewed documents. It checks stale SQL bindings, missing runtime arguments, noncontiguous positional keys and conflicting projections. This is a local round trip over known fixtures. Live discovery requires a separately verified catalog export.

## Bindings

A command parameter uses the driver's key directly. For example, the Cassandra patch binds its single `?` from `{"1":{"id":3}}`. The generated writers accept only required, non-nullable schema bindings because each demonstrated request has a fixed set of dispatch inputs. The general discovery path also understands native type shorthand and expanded bindings with defaults. The dispatch adapter must implement those defaults before exposing such a writer.

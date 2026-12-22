# DBAPI 0.1 · Architecture C

All 21 decisions are adopted in the [specification](../SPEC.md#discovery-from-approved-declarations). Review the [assessment by scope](scopes.md) or [filter the 23 worked examples](architecture-c-options.html). W17 has three provider examples. The measurement baseline remains unchanged pending independent verification.

### Four rules for discovery and generation

| Decision | Cases | Adopted default | What would go wrong otherwise |
|---|---|---|---|
| What can a snapshot prove? | G05, G09, W02, W12 | Preserve physical facts, resolve dependencies, and use matching history for identity or implementation. | A guessed rename can cause data loss. A copied database can lack a host function. |
| What belongs in a plain SQL import? | W01, W03–W05, W07–W09 | Emit known facts only. Compose existing approved metadata and commands when supplied. | A grant becomes an invented API or a number loses precision. |
| Which shapes and policies are authoritative? | W10, W11, W13–W15 | Keep declared constraints separate from observations. Use existing contracts only when verified. | A sample or countdown can become an unintended production rule. |
| What should generation guarantee? | G17, W16, W17 | Test existing enforcement and exact writes independently of DDL. Keep caller-only logic out of the database. | Copying a declaration can appear to guarantee behavior that direct writers bypass. |

**Worked examples** — The cases below begin with the ambiguity, show a concrete counterexample, then compare the available declarations and two implementation choices. SQL and command examples are for isolated fixtures. The local probes reproduce G05, G09, W06, W07, W09 (database precision), W11 and W12. Other counterexamples are illustrative. No API or database changes are proposed without evidence.

### Jump to a worked example

- [G05 · Should a database-generated name become permanent in regenerated SQL?](#g05)
- [G09 · What happens when the migration only contains the child table?](#g09)
- [G17 · Can an invalid document ever reach storage?](#g17)
- [W01 · Where should the API version come from?](#w01)
- [W02 · How can a diff distinguish a rename from a replacement?](#w02)
- [W03 · Does a bigint column define an application schema?](#w03)
- [W04 · Does GRANT INSERT mean the API should expose create?](#w04)
- [W05 · Which query should be generated from an orders table?](#w05)
- [W07 · Does LIMIT 1 tell us what an empty result means?](#w07)
- [W08 · When can the converter discover reads and writes reliably?](#w08)
- [W09 · How should one exact database value travel through a client?](#w09)
- [W10 · Does a JSONB column require a buyer?](#w10)
- [W11 · Which part of the JSON schema does an existing CHECK enforce?](#w11)
- [W12 · Why can a function disappear when the database file is copied?](#w12)
- [W13 · What pattern does cart:42 represent?](#w13)
- [W14 · Can a TTL of 2,174 seconds recover the original expiry policy?](#w14)
- [W15 · Is every property observed in one item mandatory?](#w15)
- [W16 · Does each approved operation actually invoke the validator?](#w16)
- [W17a · Does a missing value mean untouched or cleared?](#w17a)
- [W17b · How many versions and which cells should a delete affect?](#w17b)
- [W17c · Did one point come from one write or several?](#w17c)

- [G10 · Deterministic constraint identity](#g10)
- [W06 · Native bindings and approved schemas](#w06)

## Baseline and scope

**Compose existing declarations and verify the resulting behavior.** The 21 findings below cover 591 discovery failures and 13 overlapping generation failures. W17 has three vendor examples. G19 stays outside the implementation scope because caller-only preconditions belong in the calling application or workflow.

| Workstream | Findings | Discovery | Generation | First deliverable |
|---|---|---:|---:|---|
| Constraint identity and references | G05, G09, G10 | 34 | 0 | Deterministic importer with deferred reference resolution |
| External code, key templates, expiry and dynamic fields | W12–W15 | 45 | 0 | Provider-specific evidence readers |
| Write semantics | W17 | 3 | 3 | Three isolated write tests |
| Release metadata, identities, public schemas and actions | W01–W04 | 202 | 0 | Composition with a reviewed revision |
| Operations and dependencies | W05–W08 | 229 | 0 | Import approved commands and verify bindings |
| Serialization, documents and validation links | W09–W11 | 62 | 0 | Codec and validation conformance tests |
| Enforcement | W16, G17 | 16 | 10 | Operation and direct-writer verification |
| **Total** | **21** | **591** | **13** | **No new DBAPI document type or mandatory field** |

## How composition works

1. **Collect.** Read the authorized catalog, source DDL or migrations at a defined revision. Accept a previous reviewed DBAPI revision and existing deployment inputs where available. Treat examples and logs only as leads.
2. **Reconcile.** For live inventory, trust the catalog for current physical facts and DDL for author intent. For historical replay use the matching source revision. Keep caller contracts only when explicitly supplied. Flag conflicts by path, source and revision in converter diagnostics. Never overwrite a physical mismatch with an older declaration.
3. **Resolve.** Expand includes, reserve physical names, resolve all pointers and match stable IDs. Revalidate each inherited declaration against the new schema. Leave optional unknowns absent. Missing evidence cannot justify a removal, an enabled operation or a claimed guarantee.
4. **Generate.** Emit the supported physical DDL and only the explicitly requested native command artifacts. Never execute application writes as part of a schema migration. Keep application rules and test assertions outside the database. Existing validator references describe declared scope and do not install new logic.
5. **Verify.** Recreate on an isolated target, rediscover without feeding expected values back to the reader, and compare normalized declarations. Verify operations with independent fixtures. Keep separate results for physical discovery, preserved approved input and verified behavior. Removing an evidence source must expose any unresolved dependency.

### Example of conflicting evidence

The catalog reports `purchases.id bigint`. The previous declaration has `orders.id integer`, a stable table ID and a read operation. A migration confirms the rename and widening. Retain the ID, use the actual bigint type, and check the old operation and wire codec at bigint boundaries. If the operation still queries orders, report the stale command at its pointer. Do not silently rewrite SQL or mark the contract verified.

## How to read the cases

The declarations use DBAPI 0.1. Counts refer to the historical evidence audit. Compact property types, addresses and schema pointers expand before reference resolution.

Options A and B below are choices within architecture C. Examples are independent fragments using existing DBAPI syntax. The left fragment shows what the available source can support, or a competing allocation. The right shows one result when the stated evidence exists. Shared targets and surrounding declarations may be omitted. An example can describe a requested guarantee without proving it.

The original workbook counts 628 discovery failures. Removing the 37 G19 cases from the implementation scope changes scope only. It fixes zero cells. All 13 generation failures are also discovery failures. The 10 enforcement cells represent two checks per provider across five providers. MongoDB contributes only to discovery in W16. The original matrix and scores are unchanged.

## Options by finding

<a id="g05"></a>

### G05 — Should a database-generated name become permanent in regenerated SQL?

Two independent databases can both show t_a_b_key. One author provided that name and the other left it to PostgreSQL. The catalog spelling cannot tell you which happened.

```text
-- Query the two databases separately
SELECT conname FROM pg_constraint
WHERE conrelid = 't'::regclass AND contype = 'u';
-- Both report t_a_b_key
-- Replay an anonymous source: UNIQUE (a,b)
-- Recreate an observed name: CONSTRAINT t_a_b_key UNIQUE (a,b)
```

**Impact** — A source-faithful export keeps an anonymous rule anonymous. A deployment snapshot preserves the real name so a later DROP CONSTRAINT can find it. Never turn a name-origin guess into a rename.

**Adopted rule** — Use the source mode automatically. Compare a live constraint to the anonymous source by owner, fields and options. When that match is ambiguous, ask for reconciliation before generating a drop.

Schema · 15 discovery · 0 generation · [Source case](gap-examples.md#g05)

**Affected profiles** — Amazon Redshift, CockroachDB, DuckDB, H2, IBM Db2 LUW, MariaDB, Microsoft Access, Microsoft SQL Server, MySQL 8.4, Oracle Database 21c, PostgreSQL 17, Snowflake, SQLite, Supabase, TimescaleDB

**PostgreSQL source**

```yaml
# -- Alternative histories in separate empty schemas
# CREATE TABLE t(a int, b int, UNIQUE(a,b));
# CREATE TABLE t(a int, b int, CONSTRAINT t_a_b_key UNIQUE(a,b));
```

**Current or limited evidence**

```yaml
# With the original anonymous DDL, the key is derived.
tables:
  t:
    constraints:
      unique:
        a_b: [a, b]
# The final catalog alone cannot establish this origin.
```

**A. Original DDL** — Keep the anonymous form when the migration omitted CONSTRAINT. This preserves authorship but requires complete source history.

**B. Catalog snapshot** — Keep the physical name for exact references to a deployed object. Generated and explicit names can be identical.

**Implementation** — Use A for source replay and B for live inventory. If both are available, match the ordered tuple and options, then preserve the observed name for deployed diffs. Keep name origin in diagnostics.

**Example with the stated evidence**

```yaml
tables:
  t:
    constraints:
      unique:
        t_a_b_key: [a, b]
```

**Acceptance test** — Replay both histories separately. Both can yield t_a_b_key. A catalog-only import must never label that spelling user-authored.

<a id="g09"></a>

### G09 — What happens when the migration only contains the child table?

The database refers to the primary key implicitly. Without the parent, the converter cannot know which target columns correspond to x and y. Even a list of the parent’s columns can be misleading.

```text
-- The child SQL is identical in both cases.
FOREIGN KEY (x,y) REFERENCES parent
-- Parent A: PRIMARY KEY (a,b)  => x → a, y → b
-- Parent B: PRIMARY KEY (b,a)  => x → b, y → a
-- Parent C: PRIMARY KEY (a)    => invalid arity
```

**Impact** — A draft can preserve the original reference even with no parent. Guessing by column order can produce valid SQL with the wrong relationship.

**Adopted rule** — Keep the implicit pointer, load the parent from the same revision and expose the resolved pairs in diagnostics or the viewer. Block exact generation if resolution fails. This is already specified.

Schema · 4 discovery · 0 generation · [Source case](gap-examples.md#g09)

**Affected profiles** — PostgreSQL 17, SQLite, Supabase, TimescaleDB

**PostgreSQL source**

```yaml
# -- The child fragment alone omits the parent columns
# CREATE TABLE child(x int, y int, FOREIGN KEY(x,y) REFERENCES parent);
# -- Read the parent from the complete schema before conversion
# -- CREATE TABLE parent(b int, a int, PRIMARY KEY(a,b));
```

**Current or limited evidence**

```yaml
tables:
  child:
    properties:
      x:
        type: int
        nullable: true
        foreignKeys:
          parent:
            fields: [x, y]
            references: "#/tables/parent"
      y:
        type: int
        nullable: true
```

**A. Compose first** — Keep the child pointer pending. Load the parent from the same migration set, even if it is declared later. No live access is needed.

**B. Read the dependency** — Fetch the parent primary key and its ordinals from the authorized catalog at the same revision. Avoid mixing a historic child with today’s parent.

**Implementation** — Prefer A for migrations, B for snapshots. Keep the entity pointer and resolve the effective mapping in memory. Report an unresolved dependency if neither source is available.

**Example with the stated evidence**

```yaml
tables:
  parent:
    propertyOrder: [b, a]
    properties:
      b: int
      a: int
    constraints:
      primaryKey: [a, b]
  child:
    properties:
      x:
        type: int
        nullable: true
        foreignKeys:
          parent:
            fields: [x, y]
            references: "#/tables/parent"
      y:
        type: int
        nullable: true
```

**Acceptance test** — The parent layout is b,a but the primary key is a,b. Verify x maps to a and y to b. Remove the parent and require a diagnostic, never a guessed mapping.

<a id="g10"></a>

### G10 — Two unnamed tuples produce the same key

Schema · 15 discovery · 0 generation · [Source case](gap-examples.md#g10)

**Affected profiles** — Amazon Redshift, CockroachDB, DuckDB, H2, IBM Db2 LUW, MariaDB, Microsoft Access, Microsoft SQL Server, MySQL 8.4, Oracle Database 21c, PostgreSQL 17, Snowflake, SQLite, Supabase, TimescaleDB

**PostgreSQL source**

```yaml
# CREATE TABLE tuples(
#   a_b int, c int, a int, b_c int,
#   UNIQUE(a_b,c), UNIQUE(a,b_c)
# );
```

**Current or limited evidence**

```yaml
# Valid allocation in source order. Another order swaps the keys.
tables:
  tuples:
    constraints:
      unique:
        a_b_c: [a_b, c]
        a_b_c~2: [a, b_c]
```

**A. Use source order** — Assign the first tuple the base key. Easy to implement, but reordering equivalent declarations can produce a false rename.

**B. Canonical allocation** — Reserve all physical names. Compare ordered property lists element by element using Unicode code points, then normalized options. Allocate the base and successive free suffixes.

**Implementation** — Use B on first import. Preserve prior reviewed assignments for unchanged tuples on subsequent imports where no reserved name conflicts. Keep genuinely identical duplicates as separate occurrences.

**Example with the stated evidence**

```yaml
tables:
  tuples:
    constraints:
      unique:
        a_b_c: [a, b_c]
        a_b_c~2: [a_b, c]
```

**Acceptance test** — Reverse the source declarations and get identical keys. Add a physical name a_b_c and verify it stays reserved. Resolve a_b_c~2 through the pointer token a_b_c~02.

<a id="g17"></a>

### G17 — Can an invalid document ever reach storage?

A service may reject negative amounts while another client writes straight to the database. A successful service test says nothing about the second client. This check is stricter than W16.

```text
Same decoded document: {"id":"o1","amount":-1}
Application write      rejected
Direct bulk importer   accepted
Operation guarantee    possible for the tested operation
Database guarantee     failed
```

**Impact** — A database-wide guarantee fails if one authorized writer can bypass it. A narrower scope is a different promise. Changing the label does not fix a bypass.

**Adopted rule** — Verify the existing deployment only when this guarantee was explicitly requested. Do not generate external business rules or change permissions. If the goal is physical schema conversion, report this separately as a deployment check.

Deployment · 5 discovery · 5 generation · [Source case](gap-examples.md#g17)

**Affected profiles** — Amazon DynamoDB, Apache Cassandra, Apache HBase, Azure Cosmos DB for NoSQL, Qdrant

**DynamoDB source**

```yaml
# aws dynamodb put-item --table-name Orders --item '{"id":{"S":"o1"},"amount":{"N":"-1"}}'
```

**Current or limited evidence**

```yaml
# A write request establishes no validation guarantee.
collections:
  Orders:
    additionalProperties: true
    # No evidence of a validator on all write paths.
```

**A. Native enforcement** — Use an equivalent built-in validation rule only if that provider and version can enforce it for every write path. Retain the actual rule in its native language.

**B. Verify the existing write boundary** — If the deployed system already routes all writes through a verified validator, inspect effective access and deployed versions. This requires evidence outside DDL.

**Implementation** — Prefer A when equivalent. Otherwise verify B independently. A schema-only export must leave the guarantee unproved when any direct writer can bypass validation. Never generate a new application rule.

**Example with the stated evidence**

```yaml
# Requested scope only. Block a database-wide claim until verified.
collections:
  Orders:
    # Existing validator reference only. No rule generated.
    document:
      validation:
        mode: external
        scope: database
        via: ["#/extensions/validators/Amount"]
```

**Acceptance test** — In a disposable environment, try an invalid document by direct API, batch, patch and normal application paths. One successful invalid write fails database scope. Verify a valid write succeeds too.

<a id="w01"></a>

### W01 — Where should the API version come from?

Three versions can change independently. The exporter chooses the DBAPI format. The server provides a database version. Only a release source can provide the application version.

```text
One unchanged database
Format selected by exporter     0.1.0
PostgreSQL server               17.5
Orders API release Monday       2.1.0
Orders API release Friday       2.2.0
Database change between releases  none
```

**Impact** — Using the server version for info.version creates a false application release on an engine upgrade. A SQL-only import cannot distinguish these releases.

**Adopted rule** — Always emit the selected format. Preserve info only if explicitly supplied. Treat an absent optional info block as valid. Review the two 37-cell tests independently.

Metadata · 74 discovery · 0 generation · [Source case](gap-examples.md#w01)

**Affected profiles** — All 37 profiles

**PostgreSQL source**

```yaml
# SELECT current_database(), current_setting('server_version');
```

**Current or limited evidence**

```yaml
# Plain SQL import when only the provider is known.
dbapi: 0.1.0
database: postgresql
# No application release metadata is available.
```

**A. Plain export** — Emit the selected format version. Omit unknown database details and info. This is sufficient for a standalone SQL import.

**B. Release composition** — Use the same exporter version and compose the title and API revision from the approved release. This depends on release evidence.

**Implementation** — Use A by default and B for a versioned API release. Audit the 37 format-version cells separately from the 37 info cells. The exporter can choose the output version but cannot infer a historical one.

**Example with the stated evidence**

```yaml
# Only if the database name and release metadata are supplied.
dbapi: 0.1.0
database:
  type: postgresql
  name: trading
info:
  title: Sales
  version: "2.1.0"
```

**Acceptance test** — Change only the release version. The physical schema must compare equal. Remove release metadata and check that no synthetic title or version appears.

<a id="w02"></a>

### W02 — How can a diff distinguish a rename from a replacement?

A final snapshot containing purchases cannot reveal whether orders was renamed or dropped and replaced. A mistaken identity match can turn a data-preserving rename into destructive SQL.

```text
-- Two possible histories, each starting with orders(id bigint)
-- History A
ALTER TABLE orders RENAME TO purchases;
-- History B
DROP TABLE orders;
CREATE TABLE purchases(id bigint);
```

**Impact** — History A can retain the original stable ID. History B must not silently inherit it. Both final tables have the same visible shape.

**Adopted rule** — Prefer an explicit migration or matching stable ID. Otherwise apply the existing unique identical-match heuristic and identify the inference in the review. Do not equate heuristic matching with verified history.

API · 22 discovery · 0 generation · [Source case](gap-examples.md#w02)

**Affected profiles** — Amazon DynamoDB, Amazon Redshift, Apache Cassandra, Apache HBase, BigQuery, ClickHouse, CockroachDB, Databricks SQL, DuckDB, H2, IBM Db2 LUW, InfluxDB 3 Core, MariaDB, Microsoft Access, Microsoft SQL Server, MySQL 8.4, Oracle Database 21c, PostgreSQL 17, Snowflake, SQLite, Supabase, TimescaleDB

**PostgreSQL source**

```yaml
# ALTER TABLE orders RENAME TO purchases;
```

**Current or limited evidence**

```yaml
# The final catalog gives the physical name only.
tables:
  purchases: {}
```

**A. Current snapshot** — Use the declaration key for a newly observed table. A final name alone cannot prove continuity across a rename.

**B. Verified identity** — Carry the prior stable ID through a confirmed rename or a reviewed match. Keep the existing unique identical-definition heuristic for rename suggestions.

**Implementation** — Use B when prior identity and continuity are established. Use A for new inventory. A newly generated ID cannot establish that two past objects were the same.

**Example with the stated evidence**

```yaml
# Prior revision assigned sales-orders to the renamed table.
tables:
  purchases:
    id: sales-orders
```

**Acceptance test** — Rename orders to purchases. Check the original ID survives. Create two otherwise identical candidates and require resolution before a destructive migration.

<a id="w03"></a>

### W03 — Does a bigint column define an application schema?

Two clients can read the same id differently. Neither the public name OrderId nor its JSON representation is present in CREATE TABLE.

```text
Same stored value       9007199254740993\nClient A JSON payload   {"id":9007199254740993}\nClient B JSON payload   {"id":"9007199254740993"}\nPossible type choices   integer or decimal text
```

**Impact** — Choosing the wrong contract changes validation for the client and can lose precision in readers limited to binary64 numbers.

**Adopted rule** — Keep bigint for SQL discovery. Compose an existing components.schemas entry only if an approved operation needs it. Never synthesize one public component per SQL column.

API · 74 discovery · 0 generation · [Source case](gap-examples.md#w03)

**Affected profiles** — All 37 profiles

**PostgreSQL source**

```yaml
# CREATE TABLE orders(id bigint PRIMARY KEY);
```

**Current or limited evidence**

```yaml
tables:
  orders:
    properties:
      id: {type: bigint, primaryKey: true}
# The public schema name and wire encoding are unknown.
```

**A. Native types only** — Preserve bigint in storage and parameter positions. No dependency on an application registry, but no public wire schema is recovered.

**B. Compose approved schemas** — Import an existing schema or reference a pinned external file. A decimal string on the wire can legitimately represent a numeric database ID.

**Implementation** — Use A for physical discovery and B only when there is a registered public contract. Resolve all references against the approved revision.

**Example with the stated evidence**

```yaml
components:
  schemas:
    OrderId:
      type: string
      pattern: "^[0-9]+$"
```

**Acceptance test** — Round-trip a large ID through the intended client. Remove the target schema and fail contract validation while preserving the database type.

<a id="w04"></a>

### W04 — Does GRANT INSERT mean the API should expose create?

A role may have extra privileges because it is shared with a batch process. The reviewed public API may expose only read access.

```text
Database role permits     SELECT, INSERT
Approved actions          [read]
Generated read operation  yes
Generated create          no
After SELECT is revoked   read still declared, execution check fails
```

**Impact** — Deriving the API from grants can publish unauthorized behavior. Deriving grants from actions could also change access unexpectedly.

**Adopted rule** — Keep grants and operation enablement separate. Missing actions enable nothing. Report a mismatch between approved operations and tested privileges without modifying either.

API · 32 discovery · 0 generation · [Source case](gap-examples.md#w04)

**Affected profiles** — Amazon DynamoDB, Amazon Redshift, Apache Cassandra, Apache HBase, Azure Cosmos DB for NoSQL, BigQuery, ClickHouse, Cloud Firestore, CockroachDB, Couchbase, CouchDB, Databricks SQL, DuckDB, H2, IBM Db2 LUW, InfluxDB 3 Core, MariaDB, Microsoft Access, Microsoft SQL Server, Milvus, MongoDB, MySQL 8.4, Oracle Database 21c, PocketBase, PostgreSQL 17, Qdrant, Redis, Snowflake, SQLite, Supabase, TimescaleDB, Valkey

**PostgreSQL source**

```yaml
# GRANT SELECT, INSERT ON orders TO app_reader;
```

**Current or limited evidence**

```yaml
grants:
  orders_read_insert:
    grantee: {principal: app_reader}
    target: "#/tables/orders"
    privileges: [SELECT, INSERT]
# No application actions are authorized by this import.
```

**A. Explicit operations only** — Import grants as grants and enable no generated actions by default. Callers need an approved operation for each supported action.

**B. Approved action list** — Recover only actions explicitly enabled by an approved API revision. This supports generated CRUD without duplicating declarations.

**Implementation** — Use B when available, A otherwise. Never generate extra operations because a database principal has more privileges.

**Example with the stated evidence**

```yaml
grants:
  orders_read_insert:
    grantee: {principal: app_reader}
    target: "#/tables/orders"
    privileges: [SELECT, INSERT]
tables:
  orders:
    actions: [read]
```

**Acceptance test** — Grant INSERT to the principal while enabling only read. Verify no create operation appears. Revoke SELECT and report execution failure separately from the declared action.

<a id="w05"></a>

### W05 — Which query should be generated from an orders table?

The same schema supports both counting and searching. A table does not identify which queries have been reviewed or how they should be named.

```text
-- Both queries are valid. Only countOrders was approved.
SELECT count(*) FROM orders;
SELECT id FROM orders ORDER BY id LIMIT 100;
-- A query log could contain both and an ad hoc DBA query.
```

**Impact** — Automatically exporting every observed statement can register administrative or temporary commands. A plain migration should not create operations by implication.

**Adopted rule** — Import explicitly supplied query definitions. Retain prior operations only after resolving their dependencies. If orders is renamed, flag stale SQL instead of silently publishing a rewritten query.

API · 81 discovery · 0 generation · [Source case](gap-examples.md#w05)

**Affected profiles** — All 37 profiles

**PostgreSQL source**

```yaml
# CREATE TABLE orders(id bigint PRIMARY KEY);
# -- Reviewed query from the application
# SELECT count(*) FROM orders;
```

**Current or limited evidence**

```yaml
tables:
  orders:
    properties:
      id: {type: bigint, primaryKey: true}
# No operations can be inferred from this table alone.
```

**A. Reuse a reviewed operation** — Load the previous operation by its key or stable ID and validate it against the new schema. This works only if a reviewed revision exists.

**B. Import a reviewed command** — Parse an approved SQL or native command from application sources. This covers new operations but requires an explicit operation key and approval.

**Implementation** — Combine both sources. Treat query logs as candidates only. A table alone never enables countOrders.

**Example with the stated evidence**

```yaml
operations:
  countOrders:
    reads: ["#/tables/orders"]
    command:
      language: sql
      statement: SELECT count(*) FROM orders
```

**Acceptance test** — Import the table alone and obtain zero operations. Add the approved count query, execute on an empty and populated fixture, and detect invalidation if orders disappears.

<a id="w06"></a>

### W06 — Binding key and caller contract

API · 37 discovery · 0 generation · [Source case](gap-examples.md#w06)

**Affected profiles** — All 37 profiles

**PostgreSQL source**

```yaml
# PREPARE find_order(bigint) AS SELECT id FROM orders WHERE id = $1;
```

**Current or limited evidence**

```yaml
# Command fragment only. The driver slot is visible.
command:
  language: sql
  statement: SELECT id FROM orders WHERE id = $1
  parameters:
    $1: bigint
```

**A. Driver-native shorthand** — Use the placeholder as key with its declared database type. This is compact and works for a known fixed SQL binding.

**B. Schema reference** — Retain the same placeholder and attach an approved schema when the caller uses a stricter wire contract. The schema must be independently available.

**Implementation** — Prefer A until B is justified. Use an expanded object only for extra metadata. Fixed bindings require values unless a declared default supplies them. Nullability is independent.

**Example with the stated evidence**

```yaml
components:
  schemas:
    OrderId: {type: integer, minimum: 1}
operations:
  findOrder:
    reads: ["#/tables/orders"]
    command:
      language: sql
      statement: SELECT id FROM orders WHERE id = $1
      parameters:
        "$1": "#/components/schemas/OrderId"
```

**Acceptance test** — Test missing, null, out-of-range and valid arguments. A repeated $1 binds once. Preserve one-based anonymous bindings even after sorting the map.

<a id="w07"></a>

### W07 — Does LIMIT 1 tell us what an empty result means?

An SQL reader can prove the query returns at most one row. The same empty result may be a valid absence for one caller and an error for another.

```text
Input table     SQL result    Optional lookup     Required lookup
empty           []            no object           missing-result error
id = 7          [{id:7}]      object 7            object 7
two rows        one row       one object          one object
```

**Impact** — The last row shows why LIMIT 1 is only an upper bound. Calling the result exactly one can make an otherwise valid empty database fail a test.

**Adopted rule** — Infer the upper bound as a check. Use a reviewed result declaration for cardinality and decoding. Do not add a caller-specific error rule to database SQL.

API · 37 discovery · 0 generation · [Source case](gap-examples.md#w07)

**Affected profiles** — All 37 profiles

**PostgreSQL source**

```yaml
# SELECT id FROM orders ORDER BY id LIMIT 1;
```

**Current or limited evidence**

```yaml
# The query bounds the row count. The wire contract is unknown.
command:
  language: sql
  statement: SELECT id FROM orders ORDER BY id LIMIT 1
```

**A. Infer a bound** — A parsed LIMIT 1 bounds the returned rows. Preserve that observation in diagnostics until the caller contract is known. It does not choose a decoder.

**B. Use the result contract** — Load the reviewed cardinality, schema and decoding mode and verify them against the query. A missing row may be acceptable or a contract error.

**Implementation** — Use A as a consistency check for B. Avoid inventing a required result or a public schema from a single sample.

**Example with the stated evidence**

```yaml
components:
  schemas:
    Order:
      type: object
      required: [id]
      properties:
        id: {type: integer}
operations:
  firstOrder:
    reads: ["#/tables/orders"]
    command:
      language: sql
      statement: SELECT id FROM orders ORDER BY id LIMIT 1
    result:
      cardinality: zeroOrOne
      decode: rows
      schema: "#/components/schemas/Order"
```

**Acceptance test** — Verify the empty and one-row cases. Feed a two-row fixture to the result decoder and require rejection for zeroOrOne.

<a id="w08"></a>

### W08 — When can the converter discover reads and writes reliably?

A static statement names its source and target. A runtime-selected archive table can change with each execution. Simply recognizing the keyword INSERT misses the read dependency.

```text
-- Static
INSERT INTO archive(id) SELECT id FROM orders;
-- Expected reads: orders. Expected writes: archive.
-- Dynamic PL/pgSQL fragment
EXECUTE format('INSERT INTO %I(id) SELECT id FROM orders', dst);
-- dst could be archive_2025 or archive_2026.
```

**Impact** — An incomplete list can hide the impact of dropping a referenced table. A dynamic destination with no proven allowed set must remain unresolved.

**Adopted rule** — Infer static dependencies from a parsed statement. Accept extra reviewed global pointers for a known finite target set. Report unknown dynamic targets rather than emitting an empty writes list.

API · 74 discovery · 0 generation · [Source case](gap-examples.md#w08)

**Affected profiles** — All 37 profiles

**PostgreSQL source**

```yaml
# INSERT INTO archive(id) SELECT id FROM orders;
```

**Current or limited evidence**

```yaml
# The DDL establishes two objects, without a callable data flow.
tables:
  orders: {}
  archive: {}
```

**A. Infer from parsed commands** — For the shown INSERT SELECT derive reads from orders and writes to archive. This is low-maintenance for supported static SQL.

**B. Explicit dependency lists** — Use reviewed global pointers for dynamic targets and provider commands. These declarations can become stale as commands change.

**Implementation** — Union proven dependencies with reviewed additions and deduplicate by resolved target. Flag unexplained conflicts and unknown dynamic targets. Do not execute arbitrary SQL during discovery.

**Example with the stated evidence**

```yaml
operations:
  copyOrders:
    reads: ["#/tables/orders"]
    writes: ["#/tables/archive"]
    command:
      language: sql
      statement: INSERT INTO archive(id) SELECT id FROM orders
```

**Acceptance test** — Reverse the query direction and confirm the read/write sets change. Add an opaque dynamic branch and require a declared target or unresolved diagnostic.

<a id="w09"></a>

### W09 — How should one exact database value travel through a client?

W03 defines which wire values a schema accepts. W09 concerns the actual encoder and decoder. A correct schema alone cannot force a driver to keep every digit.

```text
Stored numeric(30,8)     1234567890123456789012.12345678
Decimal text on wire    "1234567890123456789012.12345678"
Binary64 conversion     loses low-order digits
Second fixture          1.23000000 versus 1.23
```

**Impact** — A rounded value can pass a numeric validation rule and still be wrong. Some clients also distinguish formatting scale even when numbers compare equal.

**Adopted rule** — Preserve the vendor type. Use serialization only for an explicitly supplied codec. Round-trip extreme values and trailing zeros through the actual client.

API · 22 discovery · 0 generation · [Source case](gap-examples.md#w09)

**Affected profiles** — Amazon DynamoDB, Amazon Redshift, Apache Cassandra, Apache HBase, BigQuery, ClickHouse, CockroachDB, Databricks SQL, DuckDB, H2, IBM Db2 LUW, InfluxDB 3 Core, MariaDB, Microsoft Access, Microsoft SQL Server, MySQL 8.4, Oracle Database 21c, PostgreSQL 17, Snowflake, SQLite, Supabase, TimescaleDB

**PostgreSQL source**

```yaml
# CREATE TABLE ledger(balance numeric(30,8) NOT NULL);
```

**Current or limited evidence**

```yaml
tables:
  ledger:
    properties:
      balance:
        type: numeric(30,8)
        # No application codec is recorded in DDL.
```

**A. Storage-only numeric** — Keep the native precision and scale. The wire encoding remains unknown.

**B. Verified serialization** — Use the actual driver or application codec. For a decimal string, retain the decimal digits and the contract’s scale policy.

**Implementation** — Use B for API exports when both producer and consumer agree. Do not force decimal strings on an existing numeric contract.

**Example with the stated evidence**

```yaml
tables:
  ledger:
    properties:
      balance:
        type: numeric(30,8)
        serialization: {encoding: utf8, format: decimal-string}
```

**Acceptance test** — Round-trip 1234567890123456789012.12345678 and 1.23000000. Check precision and trailing zeros according to the agreed codec.

<a id="w10"></a>

### W10 — Does a JSONB column require a buyer?

The database definition says that the SQL value cannot be null. It gives no requirement that the JSON document contain buyer. A few rows containing that key do not establish a rule.

```text
Input              jsonb NOT NULL     Approved schema requiring string buyer
{"buyer":"42"}     accepted           accepted
{}                 accepted           rejected
{"buyer":null}     accepted           rejected
[]                 accepted           rejected
SQL NULL           rejected           outside the JSON document
```

**Impact** — Inferring a closed schema from samples could reject existing records. Treating the application schema as native enforcement could create an unintended CHECK during generation.

**Adopted rule** — Preserve plain jsonb when that is all the DDL states. Keep an existing schema pointer when supplied. Never generate a new database constraint from that pointer alone.

API · 20 discovery · 0 generation · [Source case](gap-examples.md#w10)

**Affected profiles** — Amazon DynamoDB, Amazon Redshift, Apache Cassandra, Apache HBase, BigQuery, ClickHouse, CockroachDB, Databricks SQL, DuckDB, H2, IBM Db2 LUW, MariaDB, Microsoft SQL Server, MySQL 8.4, Oracle Database 21c, PostgreSQL 17, Snowflake, SQLite, Supabase, TimescaleDB

**PostgreSQL source**

```yaml
# CREATE TABLE orders(payload jsonb NOT NULL);
```

**Current or limited evidence**

```yaml
tables:
  orders:
    properties:
      payload: jsonb
# The database permits any non-null JSONB value.
```

**A. Storage shape** — Preserve jsonb and observed database constraints. A sample containing buyer cannot establish that every document needs it.

**B. Reviewed JSON Schema** — Attach the approved document schema by global pointer. It can describe requirements stronger than those enforced by the database.

**Implementation** — Use B when a schema exists and retain native checks separately. Keep plain jsonb when no public schema is available.

**Example with the stated evidence**

```yaml
tables:
  orders:
    properties:
      payload:
        type: jsonb
        document: "#/components/schemas/Payload"
components:
  schemas:
    Payload:
      type: object
      required: [buyer]
      properties:
        buyer: {type: string}
```

**Acceptance test** — Test {}, an object with a string buyer, a missing buyer and an array. Distinguish the caller’s accepted values from those the database accepts.

<a id="w11"></a>

### W11 — Which part of the JSON schema does an existing CHECK enforce?

A PostgreSQL object check rules out arrays but says nothing about required keys. A via pointer identifies a rule. It cannot certify more than that rule actually checks.

```text
-- Existing predicate
CHECK (jsonb_typeof(payload) = 'object')
-- Probe values
'{}'::jsonb               passes, but has no buyer
'{"buyer":42}'::jsonb     passes, but buyer is numeric
'[]'::jsonb               fails the object check
```

**Impact** — The link can support an object-only schema. It does not prove a stronger schema requiring a string buyer. W10 asks for the contract. W11 asks whether the DB enforces it.

**Adopted rule** — Link native validation only for the proven condition and effective scope. If equivalence is unknown, retain the original CHECK and record the unmatched contract in diagnostics.

API · 20 discovery · 0 generation · [Source case](gap-examples.md#w11)

**Affected profiles** — Amazon DynamoDB, Azure Cosmos DB for NoSQL, ClickHouse, CockroachDB, Databricks SQL, DuckDB, H2, IBM Db2 LUW, MariaDB, Microsoft Access, Microsoft SQL Server, MongoDB, MySQL 8.4, Oracle Database 21c, PostgreSQL 17, Qdrant, Snowflake, SQLite, Supabase, TimescaleDB

**PostgreSQL source**

```yaml
# CREATE TABLE orders(
#   payload jsonb NOT NULL,
#   CONSTRAINT payload_object CHECK (jsonb_typeof(payload) = 'object')
# );
```

**Current or limited evidence**

```yaml
tables:
  orders:
    properties:
      payload: jsonb
    constraints:
      checks:
        payload_object:
          $check: "jsonb_typeof(payload) = 'object'"
```

**A. Keep the check only** — Preserve the exact predicate under the named constraint. Avoid an unsupported claim about a broader document schema.

**B. Link a proven rule** — Use validation.via for the specific document schema whose condition is established. Verify null handling, existing data and future writes separately.

**Implementation** — Use B for the object-only schema shown. Keep A when the schema also requires a buyer and that requirement is not enforced.

**Example with the stated evidence**

```yaml
tables:
  orders:
    properties:
      payload:
        type: jsonb
        document:
          schema: "#/components/schemas/Object"
          validation:
            mode: native
            via: ["#/tables/orders/constraints/checks/payload_object"]
    constraints:
      checks:
        payload_object:
          $check: "jsonb_typeof(payload) = 'object'"
components:
  schemas:
    Object: {type: object}
```

**Acceptance test** — Insert {} and an array in an isolated table. An object check permits {}. It cannot establish the presence of buyer. Verify stale links fail resolution.

<a id="w12"></a>

### W12 — Why can a function disappear when the database file is copied?

For a connection-local SQLite function, the host registers code when it opens a connection. Copying the file does not install that code into a new process.

```text
Connection A registers normalize_v1 and calls normalize(' Ab ')
Connection B opens the same file with no registration
Connection B calls normalize(' Ab ') → no such function
Connection C registers another callback with the same name
The name and arity alone cannot prove matching behavior.
```

**Impact** — A generator that knows only the signature could produce a database that opens successfully but fails at query time. A C registration fragment also needs its actual callback.

**Adopted rule** — Keep native stored bodies when present. For existing external registrations use the provider binding with a verified deployment artifact. If that artifact is absent, mark the routine unresolved and never invent a replacement implementation.

Deployment · 19 discovery · 0 generation · [Source case](gap-examples.md#w12)

**Affected profiles** — Apache Cassandra, Datomic, DuckDB, H2, Microsoft SQL Server, Neo4j, Redis, SQLite, Valkey

**SQLite source**

```yaml
# sqlite3_create_function_v2(db, "normalize", 1, SQLITE_UTF8,
#                            NULL, normalize_v1, NULL, NULL, NULL);
```

**Current or limited evidence**

```yaml
# Only the database is known from the file.
database:
  type: sqlite
# A connection-local registration does not live in the file.
```

**A. Extract stored code** — Import a stored routine body when the engine actually exposes it. A connection-local function cannot be recovered from a SQLite file alone.

**B. Recover the registration** — Read the existing registration and implementation from an approved build or deployment. Use the vendor registration fragment and verify the referenced artifact separately.

**Implementation** — Use A when available, otherwise B. The code fragment is insufficient without the callback, compatible runtime and registration on each intended connection. Never execute untrusted catalog text.

**Example with the stated evidence**

```yaml
extensions:
  functionRegistrations:
    normalize:
      $definition:
        language: c
        expression: |
          sqlite3_create_function_v2(db, "normalize", 1, SQLITE_UTF8,
                                     NULL, normalize_v1, NULL, NULL, NULL);
```

**Acceptance test** — Start with a clean connection. Verify the function is unavailable before registration, then check arity, null behavior and known results after installing the approved implementation. Fail on missing module or wrong version.

<a id="w13"></a>

### W13 — What pattern does cart:42 represent?

One Redis key can be a literal name, an instance of a typed template or an accidental match. Even a thousand samples cannot establish the exact key builder.

```text
Observed               cart:42
Possible literal        cart:42
Possible builder        cart:{buyer_id}
Another builder         {resource}:{number}
Test input              buyer_id = "north:42"
Unanswered question     escape, reject or retain the colon?
```

**Impact** — A guessed template can accidentally include other keys, misdecode an ID or direct writes at the wrong record.

**Adopted rule** — Keep observations in diagnostics. Accept an approved builder or prior keyPatterns declaration. Test punctuation, unexpected prefixes and the empty-database case.

API · 10 discovery · 0 generation · [Source case](gap-examples.md#w13)

**Affected profiles** — Redis, Valkey

**Redis source**

```yaml
# HSET cart:42 item_count 2
# HGETALL cart:42
```

**Current or limited evidence**

```yaml
database:
  type: redis
# An observed cart:42 is an instance. No template is proven.
```

**A. Sample observed keys** — Use observed keys to suggest candidate patterns in diagnostics. A small sample cannot establish delimiters, escaping or every allowed key.

**B. Import the actual template** — Use the approved key builder and storage contract. Verify its parameter encoding and storage type before attaching properties.

**Implementation** — Use B for declarations. Use A to find counterexamples. A new pattern inferred from samples needs approval before inclusion.

**Example with the stated evidence**

```yaml
keyPatterns:
  Cart:
    address: "cart:{buyer_id}"
    parameters:
      buyer_id: {type: bytes}
    storageType: hash
    properties:
      item_count: bytes
```

**Acceptance test** — Round-trip cart:42, a buyer ID containing a delimiter and a non-cart key. Reject ambiguous decoding. Remove all sample keys and verify discovery from the approved builder still works.

<a id="w14"></a>

### W14 — Can a TTL of 2,174 seconds recover the original expiry policy?

The countdown is a measurement at one time. Multiple durations and refresh schedules lead to the same observation.

```text
At 10:00:00 set 3,600 seconds.
At 10:23:46 the remaining TTL is 2,174 seconds.
Alternatively set 2,174 seconds at 10:23:46.
Both observations match now. On the next update:
  fixed policy     keeps the expiry time
  sliding policy   resets the expiry time
```

**Impact** — Restoring 2,174 seconds as a default shortens new sessions. Using 3,600 seconds on every modification may incorrectly keep a fixed session alive.

**Adopted rule** — Require a declared pattern-wide policy for lifecycle. Verify what an update does. One EXPIRE command can be preserved as a specific operation without making it a global default.

API · 2 discovery · 0 generation · [Source case](gap-examples.md#w14)

**Affected profiles** — Redis, Valkey

**Redis source**

```yaml
# EXPIRE cart:42 3600
# TTL cart:42
```

**Current or limited evidence**

```yaml
keyPatterns:
  Cart:
    address: "cart:{buyer_id}"
    parameters:
      buyer_id: {type: bytes}
    storageType: hash
    # The remaining TTL cannot establish a recurring policy.
```

**A. Observe TTL** — Record the remaining lifetime of a particular instance in diagnostics only. A single EXPIRE invocation also cannot establish a recurring policy.

**B. Read the writer policy** — Import a duration when the reviewed writer actually applies it to the whole pattern. Determine whether expiry is set once or refreshed.

**Implementation** — Use B with authoritative evidence. Keep refresh behavior in the native write command if a fixed duration cannot describe it. Do not copy a current countdown into the schema.

**Example with the stated evidence**

```yaml
# Only when the writer confirms this policy for every cart.
keyPatterns:
  Cart:
    address: "cart:{buyer_id}"
    parameters:
      buyer_id: {type: bytes}
    storageType: hash
    lifecycle:
      Expire:
        action: expire
        duration: {value: 3600, unit: seconds}
```

**Acceptance test** — Create a key, advance the clock and update it. Compare the remaining lifetime against the writer’s reset policy. Keep keys without expiry distinct from missing keys.

<a id="w15"></a>

### W15 — Is every property observed in one item mandatory?

A DynamoDB sample exposes id and note. A separate table description might confirm id as the partition key. That still does not make note required.

```text
Item 1   {"id":"o1","note":"sample"}
Item 2   {"id":"o2"}
Item 3   {"id":"o3","newField":true}
Item 4   {"note":"missing key"}
Only a confirmed key definition explains why item 4 fails.
```

**Impact** — Treating every sample field as required makes items 2 and 3 look invalid. Declaring a closed shape also excludes future fields without evidence.

**Adopted rule** — Declare additionalProperties as true and retain confirmed properties. Keep sampled-only fields outside authoritative declarations unless approved. Do not treat unseen fields as deletions.

Schema · 14 discovery · 0 generation · [Source case](gap-examples.md#w15)

**Affected profiles** — Amazon DynamoDB, Apache HBase, Azure Cosmos DB for NoSQL, Cloud Firestore, Couchbase, CouchDB, InfluxDB 3 Core, Qdrant

**DynamoDB source**

```yaml
# aws dynamodb put-item --table-name Orders --item '{"id":{"S":"o1"},"note":{"S":"sample"}}'
```

**Current or limited evidence**

```yaml
# With only the table name and a sample item available
collections:
  Orders:
    additionalProperties: true
    # No evidence that id or note is a required key.
```

**A. Open shape** — Keep only the known collection and open shape. This avoids inferring requirements from one observed item.

**B. Known required subset** — Use the actual table description to declare confirmed key attributes. Retain the open shape for the rest. A reviewed application schema can separately describe more fields.

**Implementation** — Use B when metadata confirms id is the string partition key. Missing a table description is a discovery limitation. Do not infer this from the sample put request.

**Example with the stated evidence**

```yaml
# Additional evidence from the table key definition.
collections:
  Orders:
    additionalProperties: true
    properties:
      id: {type: S, required: true}
```

**Acceptance test** — Write an item without note and another with an unseen property. Verify both are accepted when consistent with the key. An item without a confirmed required key must fail.

<a id="w16"></a>

### W16 — Does each approved operation actually invoke the validator?

A successful positive write cannot prove that validation ran. A create path might check the full document while a patch path bypasses the check or validates only the incoming fragment.

```text
Approved operation   Input or change        Observed outcome
createOrder          amount = 5             accepted
createOrder          amount = -1            rejected
patchOrder           set amount = -1        accepted
Result               operation guarantee   failed for patchOrder
```

**Impact** — Even if createOrder passes every test, the operation scope is incomplete. A declaration referencing a validator is not evidence that the deployed version is active.

**Adopted rule** — Only verify an explicitly supplied guarantee. Test every approved write, including patches against the resulting document. Leave the existing validator outside generated database logic. G17 separately covers direct writers.

Deployment · 11 discovery · 5 generation · [Source case](gap-examples.md#w16)

**Affected profiles** — Amazon DynamoDB, Apache Cassandra, Apache HBase, Azure Cosmos DB for NoSQL, MongoDB, Qdrant

**DynamoDB source**

```yaml
# aws dynamodb put-item --table-name Orders --item '{"id":{"S":"o1"},"amount":{"N":"5"}}'
```

**Current or limited evidence**

```yaml
collections:
  Orders:
    additionalProperties: true
    # A successful write reveals no external validator.
```

**A. Database facts only** — Keep the storage shape and proven native validation. A successful application write establishes no rule.

**B. Audit the approved writer** — Resolve an existing operation-scoped validator from the approved revision. Check the actual code and deployment in the verification runner. Keep caller-only business logic out of generated DDL.

**Implementation** — Use B for a proven operation guarantee. Use A for physical inventory. If database-wide enforcement was requested, this test alone cannot satisfy it. Apply the G17 test separately.

**Example with the stated evidence**

```yaml
collections:
  Orders:
    # Existing validator reference only. No rule generated.
    document:
      validation:
        mode: external
        scope: operation
        via: ["#/extensions/validators/Amount"]
```

**Acceptance test** — Test valid and invalid final values on create, replacement, partial update and every approved write. If the stored value can change between read and write, require concurrency protection or reject that patch.

<a id="w17a"></a>

### W17a — Does a missing value mean untouched or cleared?

Start each test from the same existing row. Clearing note explicitly removes the value. Updating qty without assigning note must preserve it. The storage declaration for note is identical in both tests.

```text
Before each run       qty = 0, note = 'keep'
SET note = null       qty = 0, note absent
SET qty = 1           qty = 1, note = 'keep'
A row with no note may also have been created without one.
```

**Impact** — A generator that binds null for every missing argument can unintentionally clear data. Neither nullable nor required encodes the original assignment.

**Adopted rule** — Preserve native commands only when supplied. Verify them independently from schema DDL. Keep the historical operation unknown if only the final row is available.

Deployment · 1 discovery · 1 generation · [Source case](gap-examples.md#w17)

**Affected profiles** — Apache Cassandra

**Apache Cassandra source**

```yaml
# UPDATE sales.orders SET note = null WHERE id = 42;
# -- A different write leaves note untouched
# UPDATE sales.orders SET qty = 1 WHERE id = 42;
```

**Current or limited evidence**

```yaml
# Read contract only. History cannot be recovered.
tables:
  orders:
    properties:
      note: {type: text, nullable: true}
```

**A. Preserve the two commands** — Keep clearing note and changing qty as separate CQL statements. A generated command must preserve the set of fields the original writes.

**B. Use the actual prepared binding** — For an existing prepared writer, capture which positions it binds, leaves unset or binds to null. This requires driver evidence. Never synthesize a generic omission rule.

**Implementation** — Use A for the source shown. Use B only for a documented driver binding. Neither can prove a historical deletion from an empty read alone.

**Example with the stated evidence**

```yaml
# Illustrative operation fragments for isolated fixtures.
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

**Acceptance test** — Seed note with a value before each independent run. Clearing it must remove the value. Updating only qty must preserve it. Check both cases after reading the row back.

<a id="w17b"></a>

### W17b — How many versions and which cells should a delete affect?

A client can remove one version or all versions of a qualifier. Looking at the newest value alone misses whether an older value can reappear.

```text
Initial row 42     info:note has v2 and v1. info:city has Paris.
Delete latest      note can reveal v1 when retained
Delete all note    neither version is visible
Delete full row    city also disappears
```

**Impact** — Replacing a qualifier delete with a row delete destroys unrelated data. Replacing an all-version delete with a latest-version delete can expose older values.

**Adopted rule** — Preserve exact native scope, qualifier and timestamps. Seed multiple retained versions and a sibling qualifier for testing. Never issue deletes while discovering schema.

Deployment · 1 discovery · 1 generation · [Source case](gap-examples.md#w17)

**Affected profiles** — Apache HBase

**Apache HBase source**

```yaml
# deleteall 'orders', '42', 'info:note'
```

**Current or limited evidence**

```yaml
# A missing qualifier is compatible with several histories.
tables:
  orders:
    additionalProperties: true
    # No evidence that a delete occurred.
```

**A. Keep the shell operation** — Preserve the original deleteall command with exact row, family and qualifier. It explicitly describes what the caller requested.

**B. Verify the client API equivalent** — An approved client may use an API call for all versions of that qualifier. The binding must preserve byte encoding, timestamps and version scope.

**Implementation** — Prefer the original representation. Allow an API translation only after equivalence tests. A missing qualifier alone provides no evidence of a past delete.

**Example with the stated evidence**

```yaml
# Illustrative operation fragments for isolated fixtures.
operations:
  clearNote:
    writes: ["#/tables/orders"]
    command:
      language: hbase-shell
      statement: "deleteall 'orders', '42', 'info:note'"
```

**Acceptance test** — Seed two versions and a sibling qualifier. Verify both versions are hidden, the sibling remains and another row is untouched. Check a single-version delete as a negative control.

<a id="w17c"></a>

### W17c — Did one point come from one write or several?

Two writes can supply different fields to the same series and timestamp. A single write carrying both fields may produce the same observed point. A snapshot cannot recover delivery boundaries.

```text
History A     temp=20.0    then humidity=40.0
History B     temp=20.0,humidity=40.0 in one request
Both may yield the same fields.
Conflict      temp=20.0 and temp=21.0 at the same timestamp
Do not promise a deterministic winner for co-flushed conflicts.
```

**Impact** — Combining writes changes failure handling and retry boundaries. Conflicting writes may not reproduce one chosen final value even if the request syntax is correct.

**Adopted rule** — Preserve the supplied commands and delivery semantics. Treat deterministic conflict resolution as a separate producer requirement. A single combined point is an alternative only for a newly approved contract.

Deployment · 1 discovery · 1 generation · [Source case](gap-examples.md#w17)

**Affected profiles** — InfluxDB 3 Core

**InfluxDB 3 Core source**

```yaml
# sensors,site=ny temp=20.0 1735689600000000000
# sensors,site=ny humidity=40.0 1735689600000000000
```

**Current or limited evidence**

```yaml
# Current fields cannot establish how many writes occurred.
tables:
  sensors:
    properties:
      temp: {type: Float64, nullable: true}
      humidity: {type: Float64, nullable: true}
```

**A. Preserve separate writes** — Keep both line-protocol requests at the same timestamp and tag set. This preserves the write boundaries and potential conflicts.

**B. Use one complete point for a new contract** — A producer owning both fields could send one point. This changes delivery and failure behavior and cannot be substituted during an existing migration.

**Implementation** — Use A for existing declarations. B is a separate producer design requiring approval. Do not claim deterministic last-write wins when the target cannot provide it.

**Example with the stated evidence**

```yaml
# Illustrative operation fragments for isolated fixtures.
operations:
  writeTemperature:
    writes: ["#/tables/sensors"]
    command:
      language: line-protocol
      statement: sensors,site=ny temp=20.0 1735689600000000000
  writeHumidity:
    writes: ["#/tables/sensors"]
    command:
      language: line-protocol
      statement: sensors,site=ny humidity=40.0 1735689600000000000
```

**Acceptance test** — Test disjoint fields and conflicting values at the same timestamp. Repeat with separate and shared flushes. Require only documented guarantees. Current values alone cannot prove original event order.

## Release criteria

Start with W17, W16 and G17 to address all generation blockers. In parallel, exercise G10 with shuffled inputs and W01 with missing release metadata. Then add G09 dependency loading and the remaining composition readers.

Retain the original provider and path denominators for baseline comparisons. Track a separate scope excluding G19 and disclose the changed denominator. Give credit only for independently verified results. An unsupported database-wide guarantee, a missing implementation or lost history remains unresolved. Successful detection of a missing fact is a useful diagnostic and earns no discovery pass.

[Baseline and provider inventory](README.md) · [Original scenarios](gap-examples.md) · [Audit workbook](DBAPI-0.1.0-compatibility.xlsx)

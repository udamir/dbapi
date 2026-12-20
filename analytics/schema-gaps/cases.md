# Schema fidelity by provider

[Audit and recommendations](README.md) · [Interactive report](report.html) · [Probe details](results.json)

Examples include fragments and illustrative configurations. Tests are proposed unless linked to recorded evidence.

- Conflict — Rule conflict (1)
- Tool — Reader or generator (7)
- Ambiguous — Ambiguous meaning (5)
- Native — Vendor definition needed (27)
- External — External evidence (6)
- Control — Already supported (6)

## PostgreSQL 17

### C01 · Inherited versus explicit nullability

**Ambiguous** · `domains / properties.nullable` · Local probes P1 · [Provider documentation](https://www.postgresql.org/docs/17/sql-createdomain.html)

```text
CREATE DOMAIN code AS text NOT NULL; CREATE TABLE sample(a code,b code NOT NULL);
```

Both columns reject null today. A snapshot of effective nullability alone loses which column independently requires it. Relaxing the domain later affects only a. An outer join may yield a null even for this domain.

**Preserve** — Use the domain pointer plus exact column declarations when provenance matters. Define whether nullable describes local DDL or effective values. Record both catalog flags separately in the adapter.

**Check** — Inspect attnotnull and typnotnull before relaxing the domain. Compare the joined view separately.

### C38 · Primary-key name and covering columns discarded

**Tool** · `constraints.*.name / include` · Local probes G1 G2 G7 · [Provider documentation](https://www.postgresql.org/docs/17/sql-createtable.html)

```text
CONSTRAINT new_pk PRIMARY KEY(id) INCLUDE(total)
```

The fresh generator uses the declaration key orders_pkey as the SQL name and emits PRIMARY KEY(id). PostgreSQL accepts that DDL, hiding both changes.

**Preserve** — Keep the declared physical name and INCLUDE pointers. Fix the adapter to emit both or reject the definition. Do not solve this by adding another index.

**Check** — Run both DDL variants and compare pg_constraint and pg_get_constraintdef. The probe did this with PGlite.

**DBAPI excerpt**

```yaml
# The physical constraint name is independent of the declaration key.
constraints:
  orders_pkey:
    name: new_pk
    kind: primaryKey
    fields: ["#/tables/orders/properties/id"]
    include: ["#/tables/orders/properties/total"]
    validation: {mode: native, state: validated}
```

### C39 · Option D can under-report dependencies

**Tool** · `properties.a.constraints.valid` · Local probes O1 · [Provider documentation](https://www.postgresql.org/docs/17/sql-createtable.html)

```text
CHECK (a < b) placed under a
```

The normalizer supplies only a in fields. PostgreSQL records both a and b. A reviewer looking only at fields could miss the effect of dropping b.

**Preserve** — Declare this check on the table with both pointers. Confirm dependencies via provider analysis. Reject a local declaration when its verified dependency set differs.

**Check** — Compare normalized fields with pg_constraint.conkey. Attempt removing b in a disposable copy.

**DBAPI excerpt**

```yaml
constraints:
  valid:
    kind: check
    fields: ["#/tables/pairs/properties/a", "#/tables/pairs/properties/b"]
    expression: a < b
```

### C40 · Pending validation upgraded silently

**Tool** · `constraints.*.validation.state` · Local probes G3 · [Provider documentation](https://www.postgresql.org/docs/17/sql-createtable.html)

```text
orders_total_check.validation.state = pending
```

The generator accepts the draft pending value and emits an ordinary check. The input describes an unresolved state and is not a request for immediate validation.

**Preserve** — Stop at an unsupported state. Map only known states to provider clauses. Do not equate pending with either validated or NOT VALID.

**Check** — Change just the validation state and compare emitted SQL. Verify convalidated when supported.

### C41 · Valid field name or literal rejected

**Tool** · `properties.*.name / default` · Local probes G5 G6 · [Provider documentation](https://www.postgresql.org/docs/17/sql-createtable.html)

```text
note: {type: text, name: comment} or default: {literal: old}
```

The PoC accepts only a subset of property fields and only expression defaults. These valid DBAPI inputs fail loudly, unlike the dropped PK attributes.

**Preserve** — Keep the declaration. Add type-aware literal encoding and physical identifier support before enabling these migrations.

**Check** — Verify that either the intended column and default appear or generation stops with the relevant path.

### C42 · Composite FK with selective SET NULL

**Tool** · `constraints.*.deleteFields` · Local probes G8 · [Provider documentation](https://www.postgresql.org/docs/17/sql-createtable.html)

```text
FOREIGN KEY (tenant,customer_id) REFERENCES customers(tenant,id) ON DELETE SET NULL (customer_id)
```

A flat reference on customer_id loses tenant isolation. Clearing both columns can invalidate a non-null tenant.

**Preserve** — Use the owner-level foreign key with ordered local and target fields, onDelete SET NULL and deleteFields pointing only to customer_id. The bounded generator does not implement this subset.

**Check** — The two-column probe failed with SQLSTATE 23502 under generated SQL. The correct clause preserved tenant 2 and cleared customer_id.

**DBAPI excerpt**

```yaml
constraints:
  customer_fk:
    kind: foreignKey
    fields: ["#/tables/orders/properties/tenant", "#/tables/orders/properties/customer_id"]
    references:
      table: "#/tables/customers"
      fields: ["#/tables/customers/properties/tenant", "#/tables/customers/properties/id"]
    onDelete: SET NULL
    deleteFields: ["#/tables/orders/properties/customer_id"]
```

### C43 · Result nullability is unknown at import

**Ambiguous** · `views.*.properties.*.nullable` · Local probes P1 S3 · [Provider documentation](https://www.postgresql.org/docs/17/sql-createview.html)

```text
SELECT right_side.id FROM left_side LEFT JOIN right_side ON false
```

A non-null source key can be null in output. When evidence is incomplete, omission means false and cannot also communicate unknown. Setting true speculatively changes the contract.

**Preserve** — For known outer-join behavior mark the result nullable. If genuinely unknown, retain the query and withhold the uncertain projection. Track the unresolved fact separately and block a complete claim.

**Check** — Test an unmatched row. Compare a descriptor with omitted nullable and one with explicit false after compaction.

### C44 · Security mode and policy composition

**Control** · `tables.*.rowSecurity / policies` · Documentation review · [Provider documentation](https://www.postgresql.org/docs/17/sql-createpolicy.html)

```text
AS RESTRICTIVE USING (tenant_id = current_user) plus a permissive policy
```

Collecting conditions into a flat list loses how they combine. The same predicates can yield different visible rows under a different mode.

**Preserve** — Keep modes, role targets, USING and WITH CHECK expressions separate. Record table-level enforcement independently. Never infer enabled policies from mere presence.

**Check** — Compare read and write results for two non-owner roles and inspect the policy mode.

## ClickHouse

### C02 · Append versus replace on refresh

**Native** · `materializedViews.*.materialization` · Documentation review · [Provider documentation](https://clickhouse.com/docs/sql-reference/statements/create/view)

```text
REFRESH EVERY 1 HOUR APPEND TO snapshots
```

A scheduled refresh and an external target do not say whether successive results accumulate. Replacing two snapshots with one changes historical queries.

**Preserve** — Keep the exact refresh clause with APPEND and the target pointer. Preserve scheduling dependencies separately from ordinary read dependencies.

**Check** — Refresh twice with the same input. Compare row counts, then repeat without APPEND.

**DBAPI excerpt**

```yaml
# Fragment on the materialized view. The query and target are separate.
native:
  mode: fragment
  language: sql
  clause: refresh
  origin: source
  text: REFRESH EVERY 1 HOUR APPEND
```

### C45 · Nullability under a wrapper

**Tool** · `properties.*.type / nullable` · Local probes C1 · [Provider documentation](https://clickhouse.com/docs/reference/data-types/lowcardinality)

```text
type: LowCardinality(Nullable(String)), nullable: true
```

The physical type is valid. The PoC checks if the spelling starts with Nullable( and rejects the correct flag. A false flag would misstate the value contract.

**Preserve** — Keep both the exact type and nullable true. Resolve wrappers recursively with a provider type parser before comparing nullability.

**Check** — ClickHouse local accepted a null cast and returned the nested type. The generator rejected that same declaration.

**DBAPI excerpt**

```yaml
properties:
  note: {type: "LowCardinality(Nullable(String))", nullable: true}
```

### C46 · Unrecognized settings dialect still emitted

**Tool** · `tables.*.native.language` · Local probes G4 · [Provider documentation](https://clickhouse.com/docs/concepts/best-practices/use-materialized-views)

```text
Change the settings fragment language from sql to unknown-dialect
```

The PoC checks the clause but emits the text even when the language is unknown. Identical output masks an unverified interpretation.

**Preserve** — Require a dialect, version and clause handler that can prove the fragment belongs there. Stop when unsupported.

**Check** — Mutate only the language marker. Require a diagnostic before any SQL is emitted.

### C47 · Creation time changes materialized rows

**External** · `materializedViews.*.materialization` · Prior Flyway run · [Provider documentation](https://clickhouse.com/docs/concepts/best-practices/use-materialized-views)

```text
Insert 10 before creating an on-insert aggregate, then insert 20
```

The saved original and upgrade report 20. A fresh schema followed by both inserts reports 30. The final captured definitions are identical.

**Preserve** — Keep refresh and storage settings. Historical population is operational evidence outside the schema. Do not infer a backfill from the desired state.

**Check** — Compare the bundled ClickHouse report across original, fresh and upgrade paths. This is prior live evidence.

## MongoDB

### C03 · Ordered compound indexes

**Control** · `collections.*.indexes.*.keys` · Local probes S4 · [Provider documentation](https://www.mongodb.com/docs/manual/core/indexes/index-types/index-compound/sort-order/)

```text
{tenant: 1, ts: -1} vs {ts: -1, tenant: 1}
```

An unordered native.value map can compare equal after a key permutation. The index prefix and useful sort order have changed.

**Preserve** — Use the existing ordered keys array. For opaque order-sensitive BSON preserve the original bytes or native text. Never sort these keys as a generic map.

**Check** — Compare ordered listIndexes keys and explain a tenant-filtered time sort. The probe tests object equality only.

**DBAPI excerpt**

```yaml
# Under collections.Events
indexes:
  ByTenantTime:
    keys:
      - {field: "#/collections/Events/properties/tenant", direction: asc}
      - {field: "#/collections/Events/properties/ts", direction: desc}
```

### C48 · Missing values in a unique index

**Native** · `indexes.*.unique / where` · Documentation review · [Provider documentation](https://www.mongodb.com/docs/manual/core/index-unique/)

```text
Unique single-field email index versus one filtered to documents with email
```

A missing field can enter an ordinary unique single-field index as a null key. Nullable and required alone do not describe index membership.

**Preserve** — Preserve the exact partialFilterExpression or sparse option on the index, including its scope. Keep validation separate.

**Check** — Insert two documents without email and compare with two explicitly null values under each definition.

## Redis

### C04 · Search index spanning key patterns

**Native** · `keyPatterns / objects` · Documentation review · [Provider documentation](https://redis.io/docs/latest/commands/ft.create/)

```text
FT.CREATE ix ON HASH PREFIX 2 order: invoice: SCHEMA state TAG
```

Nesting the index under order alone drops invoice documents. Duplicating it creates two apparent physical owners.

**Preserve** — Represent one search object with the complete command and dependencies on both key patterns. Keep prefix selection distinct from a property index.

**Check** — Create matching hashes under both prefixes and a control prefix. Compare indexed counts.

**DBAPI excerpt**

```yaml
objects:
  OrderSearch:
    kind: searchIndex
    name: ix
    dependsOn: ["#/keyPatterns/Order", "#/keyPatterns/Invoice"]
    native:
      mode: complete
      language: redis
      origin: source
      text: "FT.CREATE ix ON HASH PREFIX 2 order: invoice: SCHEMA state TAG"
```

## SQLite

### C05 · Nullable primary key on a rowid table

**Conflict** · `tables.*.constraints / nullable` · Local probes S1 · [Provider documentation](https://sqlite.org/lang_createtable.html)

```text
CREATE TABLE t(k TEXT PRIMARY KEY); INSERT INTO t VALUES(NULL),(NULL);
```

SQLite accepts both rows in this ordinary table. DBAPI explicitly forbids nullable primary-key fields, including Option D. Making k non-null changes valid writes.

**Preserve** — Keep complete table DDL without a contradictory structured primary key. Add a provider-qualified exception for declared PK semantics. Distinguish INTEGER PRIMARY KEY, STRICT and WITHOUT ROWID tables.

**Check** — Insert two null keys and compare table_info and stored rows. Repeat on the stricter variants.

**DBAPI excerpt**

```yaml
# Opaque fallback. Omits the unrepresentable common PK.
tables:
  t:
    shape: closed
    properties:
      k: {type: TEXT, nullable: true}
    propertyOrder: ["#/tables/t/properties/k"]
    native:
      mode: complete
      language: sql
      origin: source
      text: CREATE TABLE t(k TEXT PRIMARY KEY)
```

### C49 · Deliberately untyped columns

**Ambiguous** · `properties.*.type` · Local probes S2 · [Provider documentation](https://sqlite.org/lang_createtable.html)

```text
CREATE TABLE flexible(v)
```

An absent type can mean no declaration or incomplete extraction. Adding TEXT changes affinity. The strict example helper also demands a table type.

**Preserve** — Keep exact CREATE TABLE text if a reader cannot distinguish the two cases. Add an explicit type-absence state for typed tables without weakening strict checks globally.

**Check** — Inspect PRAGMA table_info and typeof after inserting integer, real and null values.

### C50 · Conditional uniqueness

**Control** · `indexes.*.where` · Documentation review · [Provider documentation](https://www.sqlite.org/partialindex.html)

```text
CREATE UNIQUE INDEX one_lead ON team(team_id) WHERE leader=1
```

A blanket unique constraint prevents regular team members from sharing a team. Moving conditional uniqueness into a property flag loses the predicate.

**Preserve** — Use a unique index with one field and native where expression. Keep the predicate attached to the index.

**Check** — Two non-leaders may coexist. A second leader for the same team must fail.

**DBAPI excerpt**

```yaml
indexes:
  one_lead:
    unique: true
    keys:
      - field: "#/tables/team/properties/team_id"
    where: leader=1
```

## MySQL 8.4

### C06 · Invisible column changes SELECT star

**Native** · `tables.*.properties / propertyOrder` · Documentation review · [Provider documentation](https://dev.mysql.com/doc/refman/8.4/en/invisible-columns.html)

```text
CREATE TABLE t(id INT, internal_id INT INVISIBLE)
```

The column is addressable by name but absent from the wildcard projection. Omitting it loses data. Treating every property as visible changes projection width.

**Preserve** — Keep the column and ordinal position. Retain INVISIBLE as a column clause. Describe the wildcard output separately when publishing an operation.

**Check** — Compare SELECT * with SELECT id,internal_id and inspect column metadata.

**DBAPI excerpt**

```yaml
properties:
  internal_id:
    type: INT
    nullable: true
    native: {mode: fragment, clause: visibility, language: sql, origin: source, text: INVISIBLE}
```

## MariaDB

### C07 · System-versioned history

**Native** · `tables.*.generation / lifecycle` · Documentation review · [Provider documentation](https://mariadb.com/docs/server/reference/sql-structure/temporal-tables/system-versioned-tables)

```text
CREATE TABLE t(id INT) WITH SYSTEM VERSIONING
```

Two generated dates and a retention rule cannot enable historical row versions. A current-only table can look identical to a normal query.

**Preserve** — Preserve WITH SYSTEM VERSIONING and any explicit period or history options. Keep generation and lifecycle as additional projections.

**Check** — Update a row and inspect FOR SYSTEM_TIME ALL. Compare period declarations independently of historical contents.

## Microsoft SQL Server

### C08 · Temporal history table binding

**Native** · `tables / systemFields / dependsOn` · Documentation review · [Provider documentation](https://learn.microsoft.com/en-us/sql/relational-databases/tables/temporal-tables?view=sql-server-ver17)

```text
PERIOD FOR SYSTEM_TIME(valid_from,valid_to) … SYSTEM_VERSIONING = ON (HISTORY_TABLE = audit.OrdersHistory)
```

A dependency says the tables are related but does not bind the period columns to a designated history table or enable versioning.

**Preserve** — Declare both physical tables and link them. Preserve the period and system-versioning clauses including history target and hidden columns where present.

**Check** — Inspect the bound history table and period identifiers. Update a row and query an earlier version.

## Oracle Database 21c

### C09 · Public synonym through a database link

**Native** · `objects.* / namespaces` · Documentation review · [Provider documentation](https://docs.oracle.com/en/database/oracle/oracle-database/21/sqlrf/CREATE-SYNONYM.html)

```text
CREATE PUBLIC SYNONYM orders FOR sales.orders@east
```

A local table pointer loses remote resolution. A schema-owned alias does not have the same scope as a public synonym.

**Preserve** — Use an object with the complete synonym statement. Capture the link as a separate dependency. Keep the remote object external if its schema is unavailable.

**Check** — Resolve the name as two users, including one with a local object of the same name.

## IBM Db2 LUW

### C10 · Mask definition and activation

**Native** · `tables.*.objects / policies` · Documentation review · [Provider documentation](https://www.ibm.com/docs/en/db2/11.5.x?topic=security-row-column-access-control-rcac)

```text
CREATE MASK … ON payroll FOR COLUMN salary …; ALTER TABLE payroll ACTIVATE COLUMN ACCESS CONTROL
```

A row predicate decides which rows appear. It cannot describe replacement values for an individual column. Defining and activating a mask are separate facts.

**Preserve** — Keep each mask and its expression under the table. Preserve activation independently in the table definition and keep role dependencies.

**Check** — Read the same row under two principals. Check both mask enablement and table-level activation.

## DuckDB

### C11 · Table macro expansion

**Native** · `objects.* / functions` · Documentation review · [Provider documentation](https://duckdb.org/docs/current/sql/statements/create_macro)

```text
CREATE MACRO by_id(x) AS TABLE SELECT * FROM orders WHERE id=x
```

An ordinary scalar function loses relational output. A fixed view loses the argument and the expansion context.

**Preserve** — Store the complete macro under its own kind, keep dependencies on orders and preserve parameter syntax. Avoid fabricating a function signature.

**Check** — Call it in FROM and compare the bound output columns and result for two input values.

## H2

### C12 · Java alias with a classpath dependency

**External** · `functions.* / objects.*` · Documentation review · [Provider documentation](https://h2database.com/html/commands.html)

```text
CREATE ALIAS ROOT_FN FOR 'java.lang.Math.sqrt'
```

The statement names a Java method. A database export does not capture an arbitrary implementation or the JVM that resolves an overload.

**Preserve** — Retain exact alias binding. For application classes record the external artifact identity and required signature in an adapter manifest or options. Never embed credentials.

**Check** — Resolve the method on a clean target with the pinned classpath. Test missing and changed overloads.

## Microsoft Access

### C13 · Omitting nulls from an index

**Native** · `tables.*.indexes` · Documentation review · [Provider documentation](https://learn.microsoft.com/en-us/office/client-developer/access/desktop-database-reference/create-index-statement-microsoft-access-sql)

```text
CREATE INDEX ix ON T (code) WITH IGNORE NULL
```

A nullable column and a non-unique index do not determine whether null rows enter the index. DISALLOW NULL is a different rule.

**Preserve** — Preserve IGNORE NULL as the exact index clause. Do not convert it to column NOT NULL or assume a filtered predicate is equivalent.

**Check** — Inspect the index IgnoreNulls setting and confirm a null row is still accepted.

## CockroachDB

### C14 · Regional rows and generated locality

**Native** · `tables.*.partitioning / indexes` · Documentation review · [Provider documentation](https://docs.cockroachlabs.com/docs/stable/table-localities)

```text
ALTER TABLE orders SET LOCALITY REGIONAL BY ROW
```

A partition list loses locality intent. Replaying provider-managed region partitions as independent user definitions can create duplicate management.

**Preserve** — Preserve the locality clause and explicit region column selection. Mark derived region indexes and partitions as consequences of the owner.

**Check** — Add an index in a test region setup and inspect the resulting implicit partitioning.

## Supabase

### C15 · Exposed schema versus SQL grants

**External** · `namespaces / grants / operations` · Documentation review · [Provider documentation](https://supabase.com/docs/guides/api/using-custom-schemas)

```text
GRANT USAGE ON SCHEMA sales TO anon plus a change to Exposed schemas
```

Two installations can have identical PostgreSQL grants and different REST surfaces. Exposing a schema also does not by itself grant read access.

**Preserve** — Describe grants and policies normally. Capture API exposure as a separate service configuration object or external prerequisite. Never infer endpoint availability from SQL alone.

**Check** — Compare a direct SQL read and a Data API read for the same role with exposure toggled.

## BigQuery

### C16 · Informational primary key

**Control** · `constraints.*.validation` · Documentation review · [Provider documentation](https://docs.cloud.google.com/bigquery/docs/primary-foreign-keys)

```text
PRIMARY KEY (id) NOT ENFORCED
```

Converting the declaration into enforced uniqueness changes writes. Optimizers may rely on the declared relationship despite the absence of enforcement.

**Preserve** — Use validation.mode informational and enforcement disabled. Do not mark the existing population validated without evidence. The shipped example preserves this distinction.

**Check** — Inspect the constraint and run an independent duplicate scan. Do not use the key itself as proof.

**DBAPI excerpt**

```yaml
properties:
  id:
    type: INT64
    constraints:
      pk:
        kind: primaryKey
        validation: {mode: informational, enforcement: disabled}
```

## Snowflake

### C17 · Downstream-driven dynamic tables

**Native** · `materializedViews / objects` · Documentation review · [Provider documentation](https://docs.snowflake.com/en/user-guide/dynamic-tables/target-lag)

```text
TARGET_LAG = DOWNSTREAM WAREHOUSE = wh
```

A periodic schedule invents an independent refresh clock. A downstream target derives work from consuming tables.

**Preserve** — Keep the dynamic table as a complete native object with warehouse and lag. Retain dependencies across the refresh graph. Do not invent a numeric interval.

**Check** — Compare refresh behavior with and without a downstream consumer having an explicit time target.

### C51 · Table kind changes enforcement

**Native** · `tables.*.options / constraints.*.validation` · Documentation review · [Provider documentation](https://docs.snowflake.com/en/sql-reference/constraints)

```text
PRIMARY KEY (id) on a standard table versus a hybrid table
```

An identical key list has different enforcement meaning across these table kinds. Copying one key declaration without table kind is unsafe.

**Preserve** — Preserve the table kind in the native definition and declare effective enforcement explicitly. Never infer it solely from the presence of a PK.

**Check** — Compare table kind, key metadata and observed duplicate rejection in disposable tables.

## Databricks SQL

### C18 · Explicit values for identity columns

**Control** · `properties.*.generation` · Documentation review · [Provider documentation](https://docs.databricks.com/aws/en/tables/features/generated-columns)

```text
BIGINT GENERATED ALWAYS AS IDENTITY vs BIGINT GENERATED BY DEFAULT AS IDENTITY
```

A generated flag cannot distinguish permission to supply values. This distinction is already present in DBAPI.

**Preserve** — Use identity mode always or byDefault. Preserve start and increment. Treat runtime allocation separately from declaration state.

**Check** — Inspect the definition. Test an omitted identity and an explicitly supplied identity in both modes.

### C52 · Optimizer reliance is independent of enforcement

**Native** · `constraints.*.options` · Documentation review · [Provider documentation](https://docs.databricks.com/aws/en/tables/constraints)

```text
PRIMARY KEY (id) NOT ENFORCED RELY vs NORELY
```

Both declarations can be informational. A summary containing only enforcement disabled loses optimizer reliance.

**Preserve** — Preserve the provider RELY clause and the independent validation metadata. Do not derive trust from the presence of a constraint.

**Check** — Compare reconstructed constraint text and metadata on a supported runtime. Validate data before enabling reliance.

## Amazon Redshift

### C19 · Late-bound view with a missing target

**Ambiguous** · `views.*.query / dependsOn` · Documentation review · [Provider documentation](https://docs.aws.amazon.com/redshift/latest/dg/r_CREATE_VIEW.html)

```text
CREATE VIEW v AS SELECT id FROM sales.orders WITH NO SCHEMA BINDING
```

A valid view can exist while its named target is absent. A mandatory global dependency pointer would be unresolved. An empty dependency list can be mistaken for no dependency.

**Preserve** — Preserve the exact view clause. Record the unresolved symbol and late binding policy in local options. Never fabricate a table. Distinguish intentional late binding from a broken pointer in diagnostics.

**Check** — Create the view before the table. Check failure on use, then create the target and retry.

**DBAPI excerpt**

```yaml
views:
  v:
    native:
      mode: complete
      language: sql
      origin: source
      text: CREATE VIEW v AS SELECT id FROM sales.orders WITH NO SCHEMA BINDING
```

## Valkey

### C20 · Library owns multiple functions

**Native** · `objects.* / functions` · Documentation review · [Provider documentation](https://valkey.io/commands/function-load/)

```text
FUNCTION LOAD with a Lua library registering read_order and write_order
```

Two independent stored routines lose the shared library, registration flags and replacement unit. Removing one registration changes the library body.

**Preserve** — Preserve one library and its code. Link callable projections to the owner. Never generate two independent replacements for one library.

**Check** — List registrations and compare library code after replacing only one function in the source.

## Amazon DynamoDB

### C21 · Non-key attributes are outside table DDL

**External** · `collections.*.properties / serialization` · Documentation review · [Provider documentation](https://docs.aws.amazon.com/AWSCloudFormation/latest/TemplateReference/aws-resource-dynamodb-table.html)

```text
AttributeDefinitions: [{AttributeName: pk, AttributeType: S}] with items containing amount
```

A key declaration says nothing about whether amount exists, is numeric or may vary. Treating every item field as an AttributeDefinition creates invalid requests.

**Preserve** — Emit key definitions only for declared table and index keys. Keep non-key wire shapes in the contract. Omit unknown storage types as in the fixture.

**Check** — Compare DescribeTable with two differently shaped items. Regenerate the key definition independently.

**DBAPI excerpt**

```yaml
# Under a DynamoDB collection. Only pk has a declared key type.
properties:
  pk: {type: S, required: true}
  amount: {serialization: {encoding: N}}
```

## Cloud Firestore

### C22 · Collection group versus collection query

**Native** · `collections.*.indexes` · Documentation review · [Provider documentation](https://firebase.google.com/docs/firestore/reference/rest/Shared.Types/QueryScope)

```text
collectionGroup: orders, queryScope: COLLECTION_GROUP
```

An index on one collection path and an index supporting queries over all matching subcollections can share the same fields.

**Preserve** — Keep collection group ID, query scope and ordered fields in the provider index resource. Do not equate group membership with a single parent path.

**Check** — Create orders under two parents. Compare a local query and a collection-group query.

## Firebase Realtime Database

### C23 · Inherited rules on a JSON tree

**Native** · `objects.* / policies` · Documentation review · [Provider documentation](https://firebase.google.com/docs/database/security/core-syntax)

```text
Parent .read allows a principal while a child .read evaluates to false
```

A list of flat deny and allow predicates can reverse the result. A descendant cannot revoke an already granted ancestor read.

**Preserve** — Preserve the complete deployment unit as a native rules tree. Preserve literal path variables and separate validation semantics.

**Check** — Evaluate parent and child reads under the same identity in an emulator. Repeat after changing the parent rule.

## Azure Cosmos DB for NoSQL

### C24 · Partition-scoped uniqueness on a path

**Native** · `collections.*.partitioning / constraints` · Documentation review · [Provider documentation](https://learn.microsoft.com/azure/cosmos-db/unique-keys)

```text
partition key /tenant and unique key /email
```

Global uniqueness would reject equal emails in different logical partitions. Missing values also participate as null in the unique key.

**Preserve** — Keep the exact container partition and unique-key policies. Do not translate to a plain global unique constraint. Preserve path case.

**Check** — Try a duplicate in one partition and across two. Then try two missing emails in the same partition.

## PocketBase

### C25 · Locked versus empty API rule

**Ambiguous** · `collections.*.policies / native.value` · Documentation review · [Provider documentation](https://pocketbase.io/docs/api-rules-and-filters/)

```text
listRule = null vs listRule = ""
```

Null is a lock for ordinary callers. An empty rule opens the action. Omitting both as falsy collapses opposite policies. A bare DBAPI flag cannot express this state.

**Preserve** — Preserve distinct native values inside a complete collection definition or use exact native text. Never run boolean defaults over provider data.

**Check** — Compare an anonymous list request under each rule and round-trip both values through the serializer.

## Couchbase

### C26 · Distinct versus all array entries

**Native** · `indexes.*.keys[].expression` · Documentation review · [Provider documentation](https://docs.couchbase.com/cloud/n1ql/n1ql-language-reference/indexing-arrays.html)

```text
DISTINCT ARRAY x FOR x IN tags END vs ALL ARRAY x FOR x IN tags END
```

A field pointer to tags drops the element binding and multiplicity. A unique index changes the constraint scope.

**Preserve** — Use the exact SQL++ index expression with the proper array operator, including predicates. Keep the index uniqueness flag independent.

**Check** — Inspect the reconstructed index expression and explain a matching array query over repeated elements.

## CouchDB

### C27 · Map and reduce in one design document

**Native** · `objects.* / views` · Documentation review · [Provider documentation](https://docs.couchdb.org/en/stable/ddocs/ddocs.html)

```text
_design/orders contains views.totals.map and views.totals.reduce
```

Splitting each map and reduce into independent views loses the owning document and can overwrite sibling views during a partial update.

**Preserve** — Preserve one design document definition without treating current revision tokens as schema. Point read projections to its nested members.

**Check** — Modify one map and verify its reduce function and all sibling views remain present.

## Apache Cassandra

### C28 · Composite partition and clustering keys

**Control** · `partitioning.terms / layout.clusterBy` · Documentation review · [Provider documentation](https://cassandra.apache.org/doc/latest/cassandra/developing/cql/ddl.html)

```text
PRIMARY KEY ((tenant,region),ts) vs PRIMARY KEY (tenant,region,ts)
```

Both flatten to tenant, region, ts. They place data in different partitions and support different access patterns.

**Preserve** — Use ordered partition terms for tenant and region in the first table. Put ts in clusterBy. In the second, only tenant is the partition key. Keep clustering order.

**Check** — Compare partition-key and clustering positions from metadata. Test a query restricted by tenant alone.

**DBAPI excerpt**

```yaml
# Under tables.Events, for PRIMARY KEY ((tenant,region),ts)
partitioning:
  method: hash
  terms:
    - {field: "#/tables/Events/properties/tenant"}
    - {field: "#/tables/Events/properties/region"}
layout:
  clusterBy:
    - {field: "#/tables/Events/properties/ts", direction: asc}
```

## Apache HBase

### C29 · Dynamic column qualifiers

**External** · `tables.*.shape / objects` · Documentation review · [Provider documentation](https://hbase.apache.org/docs/datamodel/)

```text
Family info contains info:country today and info:plan tomorrow
```

A table descriptor lists the family. It cannot prove a finite qualifier list or a client codec for the bytes at each qualifier.

**Preserve** — Declare the family and options. Keep the qualifier space open and reference a separately maintained codec contract where known.

**Check** — Compare the descriptor before and after inserting a previously unseen qualifier.

## Neo4j

### C30 · Node key versus composite uniqueness

**Native** · `nodeTypes.*.constraints` · Documentation review · [Provider documentation](https://neo4j.com/docs/cypher-manual/current/schema/constraints/create-constraints/)

```text
REQUIRE (n.tenant,n.code) IS NODE KEY
```

A node key includes existence as well as tuple uniqueness. Putting a unique constraint on each property changes both cardinality and scope.

**Preserve** — Retain one owner-level rule using a native constraint when the adapter lacks node-key semantics. Preserve both fields and the node label. Do not apply property shorthand.

**Check** — Try a missing property, a duplicate pair and a repeated tenant with a distinct code on an edition supporting node keys.

## Datomic

### C31 · Derived composite tuple

**Native** · `properties.*.generation / options` · Documentation review · [Provider documentation](https://docs.datomic.com/schema/schema-reference.html)

```text
:db/tupleAttrs [:order/tenant :order/id]
```

An ordinary tuple value can look identical to a tuple the database derives from other attributes. Reversing component order changes identity and range semantics.

**Preserve** — Preserve the ordered tuple attribute vector in the native attribute declaration. Record dependencies on both source attributes. Do not generate a writable tuple field.

**Check** — Change one source attribute and inspect the derived tuple. Compare the order and missing-slot behavior.

## Elasticsearch

### C32 · First matching dynamic template wins

**Native** · `collections.*.options / native.value` · Documentation review · [Provider documentation](https://www.elastic.co/docs/manage-data/data-store/mapping/dynamic-templates)

```text
dynamic_templates: [id_suffix_as_keyword, all_strings_as_text]
```

Turning the array into a named map discards precedence. Both templates can match product_id. Reversing them changes the future field mapping.

**Preserve** — Retain the ordered native array. Distinguish dynamic rules from the currently materialized properties. Avoid sorting by template name.

**Check** — Index a new product_id field into two fresh indexes with reversed templates. Compare the mapped type.

**DBAPI excerpt**

```yaml
# Ordered array in a native mapping fragment
native:
  mode: fragment
  language: json
  origin: source
  clause: dynamic_templates
  value:
    - id_suffix_as_keyword: {match: "*_id", mapping: {type: keyword}}
    - all_strings_as_text: {match_mapping_type: string, mapping: {type: text}}
```

## OpenSearch

### C33 · Alias routes reads and writes differently

**Native** · `objects.* / dependsOn` · Documentation review · [Provider documentation](https://docs.opensearch.org/latest/api-reference/alias/create-alias/)

```text
Alias current covers logs_1 and logs_2, with is_write_index on logs_2 and a filter
```

A view query alone loses write routing. Independent alias copies can disagree on the write target.

**Preserve** — Store one alias resource with per-index filter, routing and write flag. Preserve the targets as dependencies and check the number of write targets.

**Check** — Write through the alias, identify the receiving index and test the search filter separately.

## Qdrant

### C34 · Multiple named vector spaces

**Native** · `collections.*.options / native.value` · Documentation review · [Provider documentation](https://qdrant.tech/documentation/manage-data/collections/)

```text
vectors: {title: {size: 384, distance: Cosine}, image: {size: 768, distance: Dot}}
```

A collection-level dimension or metric cannot describe two spaces. A payload field called title is not the vector configuration.

**Preserve** — Preserve the full named vectors map with a separate size and distance per name. Keep payload indexes independent.

**Check** — Query both names with valid dimensions and then exchange vector lengths. Compare each metric after recreation.

**DBAPI excerpt**

```yaml
native:
  mode: fragment
  language: json
  origin: source
  clause: vectors
  value:
    title: {size: 384, distance: Cosine}
    image: {size: 768, distance: Dot}
```

## Milvus

### C35 · Dynamic fields in a reserved JSON container

**Native** · `collections.*.shape / systemFields` · Documentation review · [Provider documentation](https://milvus.io/docs/v2.5.x/enable-dynamic-field.md)

```text
enable_dynamic_field = true with an undeclared attribute color
```

An open shape alone does not specify the engine setting or reserved storage. Creating an ordinary user column named $meta can conflict with the system field.

**Preserve** — Preserve the native collection switch. Record the reserved field as system-assigned if exposed. Do not invent a column for every observed key.

**Check** — Insert an extra scalar field with the switch on and off and compare the resulting schema and read behavior.

## InfluxDB 3 Core

### C36 · First write determines physical order

**External** · `tables.*.propertyOrder` · Documentation review · [Provider documentation](https://docs.influxdata.com/influxdb3/core/write-data/best-practices/schema-design/)

```text
weather,city=Rome,site=A temp=21.5 vs weather,site=A,city=Rome temp=21.5
```

An unordered property map loses physical order. A migration log that excludes the original write may be insufficient to discover it.

**Preserve** — Use propertyOrder from an observed schema. Keep tags and fields distinct in native metadata. A schema declaration does not carry the original sample row.

**Check** — Inspect newly created tables after different first writes. Compare the physical order separately from name and type equality.

## TimescaleDB

### C37 · Real-time continuous aggregates

**Native** · `materializedViews.*.materialization / jobs` · Documentation review · [Provider documentation](https://www.tigerdata.com/docs/learn/continuous-aggregates/real-time-aggregates)

```text
timescaledb.materialized_only = true vs false
```

A refresh schedule and identical SELECT do not establish whether queries merge recent raw rows with already materialized buckets.

**Preserve** — Retain the continuous aggregate option on the view. Preserve refresh window and schedule separately. Pin the extension version and effective defaults.

**Check** — Insert a recent row beyond the materialization watermark and query before the next refresh under each setting.

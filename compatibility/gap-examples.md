# DBAPI 0.1 gap examples

[Compatibility review](README.md) · [Specification](../SPEC.md) · [Repeat the source-engine checks](probes.cjs)

[Open the searchable side-by-side comparison](gap-comparison.html)

**Reading the examples.** These hand-written fragments use DBAPI 0.1. Historical audit inputs illustrate missing evidence and deliberately lossy or rejected mappings. The paired declaration shows the supported mapping or the remaining boundary. Identical declarations can require different verification.

Each YAML block starts with commented vendor source. The declarations are independent fragments. Assume the corresponding database type and default language, with referenced entities supplied by the surrounding document. SQL examples use the provider indicated. Commands represent approved application behavior only when explicitly supplied. They are illustrative and should not be executed against production data.

The historical audit recorded 628 failed provider and requirement pairs across **22 finding IDs**. Sections 1 and 2 cover the original findings and six resolved regression tests. Section 3 includes additional passing cases and the unscored W18 boundary. The last table maps every failed path and provider back to its example. Cases can fail multiple stages.

| Label | How to use the example |
|---|---|
| Clarification | Existing syntax can express the intended result. Add a deterministic rule to handle ambiguous inputs. |
| Evidence | The example needs an additional source of truth. No schema syntax can recover missing facts. |
| Provider binding | A provider-specific handler must interpret the payload, command or grouped resource. The example illustrates a binding contract. |
| Current | Existing DBAPI syntax suffices for the illustrated declaration. |
| Boundary | Keep the observation outside persistent schema state. |

**Recommended order.** Prioritize the remaining write semantics (W17) and missing discovery evidence. G19 is a caller-only boundary case. Keep the application contract separate from DDL generation.

## 1. Structural gaps and ambiguous definitions

<a id="g01"></a>

### G01 — Repeated source in one foreign key

**Current** · [PostgreSQL 17 and SQLite](https://www.postgresql.org/docs/17/sql-createtable.html) · No failed cells

**Current DBAPI 0.1 — Supported declaration**

```yaml
# CREATE TABLE parent(a int, b int, PRIMARY KEY(a,b));
# CREATE TABLE child(x int, FOREIGN KEY(x,x) REFERENCES parent(a,b));

tables:
  child:
    properties:
      x:
        type: int
        nullable: true
        foreignKeys:
          parent:
            references:
              - x: "#/tables/parent/properties/a"
              - x: "#/tables/parent/properties/b"
```

**Round-trip expectation**

```yaml
# CREATE TABLE parent(a int, b int, PRIMARY KEY(a,b));
# CREATE TABLE child(x int, FOREIGN KEY(x,x) REFERENCES parent(a,b));

tables:
  child:
    properties:
      x:
        type: int
        nullable: true
        foreignKeys:
          parent:
            references:
              - x: "#/tables/parent/properties/a"
              - x: "#/tables/parent/properties/b"
```

Preserve both x occurrences in one foreign key. PostgreSQL and SQLite retain both ordinals.

<a id="g02"></a>

### G02 — Two anonymous unique rules on one property

**Current** · [PostgreSQL 17](https://www.postgresql.org/docs/17/sql-createtable.html) · No failed cells

**Current DBAPI 0.1 — Supported declaration**

```yaml
# CREATE TABLE rules(
#   id int,
#   UNIQUE (id),
#   UNIQUE (id) DEFERRABLE
# );

tables:
  rules:
    properties:
      id:
        type: int
        nullable: true
        unique:
          - true
          - deferrable: true
```

**Round-trip expectation**

```yaml
# CREATE TABLE rules(
#   id int,
#   UNIQUE (id),
#   UNIQUE (id) DEFERRABLE
# );

tables:
  rules:
    properties:
      id:
        type: int
        nullable: true
        unique:
          - true
          - deferrable: true
```

Each array entry produces one constraint. Keep a single unnamed rule as a boolean or details object. Preserve known catalog names under constraints.unique.

<a id="g03"></a>

### G03 — Index with no explicit columns

**Current** · [SQL Server](https://learn.microsoft.com/en-us/sql/t-sql/statements/create-columnstore-index-transact-sql?view=sql-server-ver17) · No failed cells

**Current DBAPI 0.1 — Supported declaration**

```yaml
# CREATE TABLE dbo.T (id bigint NOT NULL, amount int NULL);
# CREATE CLUSTERED COLUMNSTORE INDEX ix ON dbo.T;

tables:
  T:
    namespace: dbo
    properties:
      id: bigint
      amount: {type: int, nullable: true}
    indexes:
      ix:
        method: clustered columnstore
```

**Round-trip expectation**

```yaml
# CREATE TABLE dbo.T (id bigint NOT NULL, amount int NULL);
# CREATE CLUSTERED COLUMNSTORE INDEX ix ON dbo.T;

tables:
  T:
    namespace: dbo
    properties:
      id: bigint
      amount: {type: int, nullable: true}
    indexes:
      ix:
        method: clustered columnstore
```

The method defines whole-table coverage. Omit keys and retain the index under its table. Reject an empty array and missing keys on an ordinary index.

<a id="g21"></a>

### G21 — Two source fields reference the same target

**Current** · [SQLite](https://www.sqlite.org/lang_createtable.html) · No failed cells

**Current DBAPI 0.1 — Supported declaration**

```yaml
# PRAGMA foreign_keys = ON;
# CREATE TABLE p(a INTEGER, UNIQUE(a,a));
# CREATE TABLE t(x INTEGER, y INTEGER, FOREIGN KEY(x,y) REFERENCES p(a,a));

tables:
  t:
    properties:
      x:
        type: INTEGER
        nullable: true
        foreignKeys:
          p:
            references:
              - x: "#/tables/p/properties/a"
              - y: "#/tables/p/properties/a"
      y:
        type: INTEGER
        nullable: true
```

**Round-trip expectation**

```yaml
# PRAGMA foreign_keys = ON;
# CREATE TABLE p(a INTEGER, UNIQUE(a,a));
# CREATE TABLE t(x INTEGER, y INTEGER, FOREIGN KEY(x,y) REFERENCES p(a,a));

tables:
  t:
    properties:
      x:
        type: INTEGER
        nullable: true
        foreignKeys:
          p:
            references:
              - x: "#/tables/p/properties/a"
              - y: "#/tables/p/properties/a"
      y:
        type: INTEGER
        nullable: true
```

SQLite permits this mapping with the matching parent unique key in G22. Keep both targets.

<a id="g22"></a>

### G22 — Repeated member in a unique constraint

**Current** · [SQLite](https://www.sqlite.org/lang_createtable.html) · No failed cells

**Current DBAPI 0.1 — Supported declaration**

```yaml
# CREATE TABLE p(a INTEGER, UNIQUE(a,a));

tables:
  p:
    properties:
      a: {type: INTEGER, nullable: true}
    constraints:
      unique:
        a_a: [a, a]
```

**Round-trip expectation**

```yaml
# CREATE TABLE p(a INTEGER, UNIQUE(a,a));

tables:
  p:
    properties:
      a: {type: INTEGER, nullable: true}
    constraints:
      unique:
        a_a: [a, a]
```

SQLite retains two unique key positions. Preserve both when validating G21.

<a id="g04"></a>

### G04 — Composite order independent of the property map

**Current** · [PostgreSQL 17](https://www.postgresql.org/docs/17/sql-createtable.html) · No failed cells

**Current DBAPI 0.1 — Supported declaration**

```yaml
# CREATE TABLE p(a int, b int, PRIMARY KEY(a,b));
# CREATE TABLE t(x int, y int, FOREIGN KEY(y,x) REFERENCES p(a,b));

tables:
  t:
    properties:
      x:
        type: int
        nullable: true
      y:
        type: int
        nullable: true
        foreignKeys:
          p:
            references:
              - y: "#/tables/p/properties/a"
              - x: "#/tables/p/properties/b"
```

**Round-trip expectation**

```yaml
# CREATE TABLE p(a int, b int, PRIMARY KEY(a,b));
# CREATE TABLE t(x int, y int, FOREIGN KEY(y,x) REFERENCES p(a,b));

tables:
  t:
    properties:
      x:
        type: int
        nullable: true
      y:
        type: int
        nullable: true
        foreignKeys:
          p:
            references:
              - y: "#/tables/p/properties/a"
              - x: "#/tables/p/properties/b"
```

The first source y owns this constraint. Reversing the properties map leaves the ordered references unchanged.

<a id="g05"></a>

### G05 — Did the author specify the constraint name?

**Evidence** · [PostgreSQL 17](https://www.postgresql.org/docs/17/sql-createtable.html) · 15 affected pairs across discovery

**Current DBAPI 0.1 — Known source DDL**

```yaml
# -- Alternative histories in separate empty schemas
# CREATE TABLE t(a int, b int, UNIQUE(a,b));
# CREATE TABLE t(a int, b int, CONSTRAINT t_a_b_key UNIQUE(a,b));

# With the original anonymous DDL, the key is derived.
tables:
  t:
    constraints:
      unique:
        a_b: [a, b]
# The final catalog alone cannot establish this origin.
```

**With additional evidence**

```yaml
# -- Alternative histories in separate empty schemas
# CREATE TABLE t(a int, b int, UNIQUE(a,b));
# CREATE TABLE t(a int, b int, CONSTRAINT t_a_b_key UNIQUE(a,b));

tables:
  t:
    constraints:
      unique:
        t_a_b_key: [a, b]
```

This is the catalog result when the physical name is t_a_b_key. The catalog need not distinguish these histories. With first-hand evidence of the anonymous declaration, use a_b: [a, b] instead. Preserve the observed name and never infer explicit authorship from its spelling.

<a id="g09"></a>

### G09 — Parent fields omitted by the source

**Evidence** · [PostgreSQL 17](https://www.postgresql.org/docs/17/sql-createtable.html) · 4 affected pairs across discovery

**Current DBAPI 0.1 — Pending parent resolution**

```yaml
# -- The child fragment alone omits the parent columns
# CREATE TABLE child(x int, y int, FOREIGN KEY(x,y) REFERENCES parent);
# -- Read the parent from the complete schema before conversion
# -- CREATE TABLE parent(b int, a int, PRIMARY KEY(a,b));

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

**With parent evidence**

```yaml
# -- The child fragment alone omits the parent columns
# CREATE TABLE child(x int, y int, FOREIGN KEY(x,y) REFERENCES parent);
# -- Read the parent from the complete schema before conversion
# -- CREATE TABLE parent(b int, a int, PRIMARY KEY(a,b));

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

Keep the implicit entity reference in the draft. Resolve it only after loading the parent. Its primary key uses a,b while its columns are b,a. Block verified generation while the parent is missing.

<a id="g10"></a>

### G10 — Two unnamed tuples produce the same key

**Clarification** · [PostgreSQL 17](https://www.postgresql.org/docs/17/sql-createtable.html) · 15 affected pairs across discovery

**Current DBAPI 0.1 — One possible allocation**

```yaml
# CREATE TABLE tuples(
#   a_b int, c int, a int, b_c int,
#   UNIQUE(a_b,c), UNIQUE(a,b_c)
# );

# Valid allocation in source order. Another order swaps the keys.
tables:
  tuples:
    constraints:
      unique:
        a_b_c: [a_b, c]
        a_b_c~2: [a, b_c]
```

**Recommended deterministic form**

```yaml
# CREATE TABLE tuples(
#   a_b int, c int, a int, b_c int,
#   UNIQUE(a_b,c), UNIQUE(a,b_c)
# );

tables:
  tuples:
    constraints:
      unique:
        a_b_c: [a, b_c]
        a_b_c~2: [a_b, c]
```

Reserve explicit names. Then sort colliding tuples lexicographically by exact property keys using a specified code-point ordering before allocating suffixes. Treat both keys as anonymous. Where a physical name matches the derived spelling, use the existing explicit name override. Escape the tilde as ~0 in a JSON Pointer.

<a id="g17"></a>

### G17 — Database-wide enforcement by an external validator

**Evidence** · [Amazon DynamoDB](https://docs.aws.amazon.com/amazondynamodb/latest/APIReference/API_PutItem.html) · 5 affected pairs across discovery, generation

**Current DBAPI 0.1 — From limited evidence**

```yaml
# aws dynamodb put-item --table-name Orders --item '{"id":{"S":"o1"},"amount":{"N":"-1"}}'

# A write request establishes no validation guarantee.
collections:
  Orders:
    additionalProperties: true
    # No evidence of a validator on all write paths.
```

**Requested guarantee · deployment still blocked**

```yaml
# aws dynamodb put-item --table-name Orders --item '{"id":{"S":"o1"},"amount":{"N":"-1"}}'

collections:
  Orders:
    document:
      validation:
        mode: external
        scope: database
        via: ["#/extensions/validators/Amount"]
extensions:
  validators:
    Amount:
      target: "#/collections/Orders"
      $definition:
        language: json
        expression:
          type: object
          required: [amount]
          properties:
            amount: {type: number, minimum: 0}
```

This declares a requested guarantee on decoded documents. A direct writer with PutItem access can bypass application validation. Block generation of a database-wide guarantee until every permitted writer is constrained. W16 shows the narrower operation contract. Do not silently downgrade scope.

<a id="g19"></a>

### G19 — A condition across independently bound parameters

**Boundary** · [PostgreSQL 17](https://www.postgresql.org/docs/17/sql-prepare.html) · 37 affected pairs across representation, discovery

**Current DBAPI 0.1 — Individual validation only**

```yaml
# PREPARE window_read(int, int) AS
#   SELECT id FROM events WHERE tick >= $1 AND tick < $2;

components:
  schemas:
    Tick: {type: integer}
operations:
  windowRead:
    reads: ["#/tables/events"]
    command:
      language: sql
      statement: SELECT id FROM events WHERE tick >= $1 AND tick < $2
      parameters:
        $1: "#/components/schemas/Tick"
        $2: "#/components/schemas/Tick"
      # Both arguments can be valid individually while the lower bound is at least the upper bound.
```

**Preserved database behavior**

```yaml
# PREPARE window_read(int, int) AS
#   SELECT id FROM events WHERE tick >= $1 AND tick < $2;

components:
  schemas:
    Tick: {type: integer}
operations:
  windowRead:
    reads: ["#/tables/events"]
    command:
      language: sql
      statement: SELECT id FROM events WHERE tick >= $1 AND tick < $2
      parameters:
        $1: "#/components/schemas/Tick"
        $2: "#/components/schemas/Tick"
      # Equal or reversed bounds yield an empty result.
```

The SQL returns no rows for equal or reversed bounds. Any rule requiring the lower bound to be smaller belongs in the calling application or workflow. Preserve the query and both bindings unchanged.

## 2. Discovery and enforcement gaps

<a id="w01"></a>

### W01 — API identity and release metadata

**Evidence** · [PostgreSQL 17](https://www.postgresql.org/docs/17/sql-createtable.html) · 74 affected pairs across discovery

**Current DBAPI 0.1 — From limited evidence**

```yaml
# SELECT current_database(), current_setting('server_version');

# Plain SQL import when only the provider is known.
dbapi: 0.1.0
database: postgresql
# No application release metadata is available.
```

**With additional evidence**

```yaml
# SELECT current_database(), current_setting('server_version');

dbapi: 0.1.0
database:
  type: postgresql
  name: trading
info:
  title: Sales
  version: "2.1.0"
```

The query supplies a database name and engine version. The exporter supplies dbapi. Include info only when the release owner supplies both title and version. Omit it on a plain SQL import.

<a id="w02"></a>

### W02 — Stable identity across renames

**Evidence** · [PostgreSQL 17](https://www.postgresql.org/docs/17/sql-createtable.html) · 22 affected pairs across discovery

**Current DBAPI 0.1 — From limited evidence**

```yaml
# ALTER TABLE orders RENAME TO purchases;

# The final catalog gives the physical name only.
tables:
  purchases: {}
```

**With additional evidence**

```yaml
# ALTER TABLE orders RENAME TO purchases;

tables:
  purchases:
    id: sales-orders
```

Carry forward the ID from the previous approved declaration when the rename is verified. A final table name does not prove that the table is the same object.

<a id="w03"></a>

### W03 — Application schema registry

**Evidence** · [PostgreSQL 17](https://www.postgresql.org/docs/17/sql-createtable.html) · 74 affected pairs across discovery

**Current DBAPI 0.1 — From limited evidence**

```yaml
# CREATE TABLE orders(id bigint PRIMARY KEY);

tables:
  orders:
    properties:
      id: {type: bigint, primaryKey: true}
# The public schema name and wire encoding are unknown.
```

**With additional evidence**

```yaml
# CREATE TABLE orders(id bigint PRIMARY KEY);

components:
  schemas:
    OrderId:
      type: string
      pattern: "^[0-9]+$"
```

A reviewed API can serialize the bigint as a decimal string. Neither the schema key nor that choice follows from bigint. Confirm the application codec and range.

<a id="w04"></a>

### W04 — Explicit application actions

**Evidence** · [PostgreSQL 17](https://www.postgresql.org/docs/17/sql-createtable.html) · 32 affected pairs across discovery

**Current DBAPI 0.1 — From limited evidence**

```yaml
# GRANT SELECT, INSERT ON orders TO app_reader;

grants:
  orders_read_insert:
    grantee: {principal: app_reader}
    target: "#/tables/orders"
    privileges: [SELECT, INSERT]
# No application actions are authorized by this import.
```

**With additional evidence**

```yaml
# GRANT SELECT, INSERT ON orders TO app_reader;

grants:
  orders_read_insert:
    grantee: {principal: app_reader}
    target: "#/tables/orders"
    privileges: [SELECT, INSERT]
tables:
  orders:
    actions: [read]
```

The application owner explicitly approved read only. Keep the physical grant separately. Do not generate a create operation from INSERT privilege. Without approved actions, omit actions.

<a id="w05"></a>

### W05 — Which operation should exist?

**Evidence** · [PostgreSQL 17](https://www.postgresql.org/docs/17/sql-prepare.html) · 81 affected pairs across discovery

**Current DBAPI 0.1 — From limited evidence**

```yaml
# CREATE TABLE orders(id bigint PRIMARY KEY);
# -- Reviewed query from the application
# SELECT count(*) FROM orders;

tables:
  orders:
    properties:
      id: {type: bigint, primaryKey: true}
# No operations can be inferred from this table alone.
```

**With additional evidence**

```yaml
# CREATE TABLE orders(id bigint PRIMARY KEY);
# -- Reviewed query from the application
# SELECT count(*) FROM orders;

operations:
  countOrders:
    reads: ["#/tables/orders"]
    command:
      language: sql
      statement: SELECT count(*) FROM orders
```

A table supports many queries. Import the reviewed command and its public name. A query log supplies examples, not authorization.

<a id="w06"></a>

### W06 — Binding key and caller contract

**Evidence** · [PostgreSQL 17](https://www.postgresql.org/docs/17/sql-prepare.html) · 37 affected pairs across discovery

**Current DBAPI 0.1 — From limited evidence**

```yaml
# PREPARE find_order(bigint) AS SELECT id FROM orders WHERE id = $1;

# Command fragment only. The driver slot is visible.
command:
  language: sql
  statement: SELECT id FROM orders WHERE id = $1
  parameters:
    $1: bigint
```

**With additional evidence**

```yaml
# PREPARE find_order(bigint) AS SELECT id FROM orders WHERE id = $1;

components:
  schemas:
    OrderId: {type: integer}
operations:
  findOrder:
    reads: ["#/tables/orders"]
    command:
      language: sql
      statement: SELECT id FROM orders WHERE id = $1
      parameters:
        "$1": "#/components/schemas/OrderId"
```

The SQL establishes the binding key and native type. The API owner supplies any additional wire schema, defaults and operation approval. Never assume a placeholder is optional just because the column is nullable.

<a id="w07"></a>

### W07 — Result cardinality and decoding

**Evidence** · [PostgreSQL 17](https://www.postgresql.org/docs/17/sql-prepare.html) · 37 affected pairs across discovery

**Current DBAPI 0.1 — From limited evidence**

```yaml
# SELECT id FROM orders ORDER BY id LIMIT 1;

# The query bounds the row count. The wire contract is unknown.
command:
  language: sql
  statement: SELECT id FROM orders ORDER BY id LIMIT 1
```

**With additional evidence**

```yaml
# SELECT id FROM orders ORDER BY id LIMIT 1;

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

The query limits rows. The caller determines whether an empty result is accepted and how it is decoded. Verify an empty table as well as a nonempty one.

<a id="w08"></a>

### W08 — Operation dependencies

**Evidence** · [PostgreSQL 17](https://www.postgresql.org/docs/17/sql-prepare.html) · 74 affected pairs across discovery

**Current DBAPI 0.1 — From limited evidence**

```yaml
# INSERT INTO archive(id) SELECT id FROM orders;

# The DDL establishes two objects, without a callable data flow.
tables:
  orders: {}
  archive: {}
```

**With additional evidence**

```yaml
# INSERT INTO archive(id) SELECT id FROM orders;

operations:
  copyOrders:
    reads: ["#/tables/orders"]
    writes: ["#/tables/archive"]
    command:
      language: sql
      statement: INSERT INTO archive(id) SELECT id FROM orders
```

Parse the approved query and merge declared dependencies. Verify indirect effects from triggers or opaque procedures. The two tables alone cannot reveal this operation.

<a id="w09"></a>

### W09 — Lossless wire representation

**Evidence** · [PostgreSQL 17](https://www.postgresql.org/docs/17/sql-createtable.html) · 22 affected pairs across discovery

**Current DBAPI 0.1 — From limited evidence**

```yaml
# CREATE TABLE ledger(balance numeric(30,8) NOT NULL);

tables:
  ledger:
    properties:
      balance:
        type: numeric(30,8)
        # No application codec is recorded in DDL.
```

**With additional evidence**

```yaml
# CREATE TABLE ledger(balance numeric(30,8) NOT NULL);

tables:
  ledger:
    properties:
      balance:
        type: numeric(30,8)
        serialization: {encoding: utf8, format: decimal-string}
```

This example assumes an agreed decimal-string codec. Check scale and precision at the consumer. A physical numeric type cannot choose an application JSON encoding.

<a id="w10"></a>

### W10 — JSONB document contract

**Evidence** · [PostgreSQL 17](https://www.postgresql.org/docs/17/sql-createtable.html) · 20 affected pairs across discovery

**Current DBAPI 0.1 — From limited evidence**

```yaml
# CREATE TABLE orders(payload jsonb NOT NULL);

tables:
  orders:
    properties:
      payload: jsonb
# The database permits any non-null JSONB value.
```

**With additional evidence**

```yaml
# CREATE TABLE orders(payload jsonb NOT NULL);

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

The required buyer property comes from an application contract. The database declaration alone accepts other JSON values. Keep this contract separate from claims of native validation.

<a id="w11"></a>

### W11 — Evidence for a validation link

**Evidence** · [PostgreSQL 17](https://www.postgresql.org/docs/17/sql-createtable.html) · 20 affected pairs across discovery

**Current DBAPI 0.1 — From limited evidence**

```yaml
# CREATE TABLE orders(
#   payload jsonb NOT NULL,
#   CONSTRAINT payload_object CHECK (jsonb_typeof(payload) = 'object')
# );

tables:
  orders:
    properties:
      payload: jsonb
    constraints:
      checks:
        payload_object:
          $check: "jsonb_typeof(payload) = 'object'"
```

**With additional evidence**

```yaml
# CREATE TABLE orders(
#   payload jsonb NOT NULL,
#   CONSTRAINT payload_object CHECK (jsonb_typeof(payload) = 'object')
# );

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

The link supports only the object check. W10 requires a buyer, so it cannot reuse this link as proof of the complete contract.

<a id="w12"></a>

### W12 — External routine implementation

**Provider binding** · [SQLite host API](https://www.sqlite.org/appfunc.html) · 19 affected pairs across discovery

**Current DBAPI 0.1 — From limited evidence**

```yaml
# sqlite3_create_function_v2(db, "normalize", 1, SQLITE_UTF8,
#                            NULL, normalize_v1, NULL, NULL, NULL);

# Only the database is known from the file.
database:
  type: sqlite
# A connection-local registration does not live in the file.
```

**Provider mapping in 0.1**

```yaml
# sqlite3_create_function_v2(db, "normalize", 1, SQLITE_UTF8,
#                            NULL, normalize_v1, NULL, NULL, NULL);

extensions:
  functionRegistrations:
    normalize:
      $definition:
        language: c
        expression: |
          sqlite3_create_function_v2(db, "normalize", 1, SQLITE_UTF8,
                                     NULL, normalize_v1, NULL, NULL, NULL);
```

Register this resource kind in the SQLite profile. Supply the verified binary, symbol, runtime and initializer outside the database. A catalog signature cannot recover executable code. For aggregates also preserve the step and final callbacks.

<a id="w13"></a>

### W13 — Durable key templates

**Evidence** · [Redis or Valkey](https://redis.io/docs/latest/commands/expire/) · 10 affected pairs across discovery

**Current DBAPI 0.1 — From limited evidence**

```yaml
# HSET cart:42 item_count 2
# HGETALL cart:42

database:
  type: redis
# An observed cart:42 is an instance. No template is proven.
```

**With additional evidence**

```yaml
# HSET cart:42 item_count 2
# HGETALL cart:42

keyPatterns:
  Cart:
    address: "cart:{buyer_id}"
    parameters:
      buyer_id: {type: bytes}
    storageType: hash
    properties:
      item_count: bytes
```

A single key does not establish a guaranteed namespace, allowed identifier grammar or value codec. Supply the template from the producer and test an unseen key.

<a id="w14"></a>

### W14 — Expiry policy versus remaining time

**Evidence** · [Redis or Valkey](https://redis.io/docs/latest/commands/expire/) · 2 affected pairs across discovery

**Current DBAPI 0.1 — From limited evidence**

```yaml
# EXPIRE cart:42 3600
# TTL cart:42

keyPatterns:
  Cart:
    address: "cart:{buyer_id}"
    parameters:
      buyer_id: {type: bytes}
    storageType: hash
    # The remaining TTL cannot establish a recurring policy.
```

**With additional evidence**

```yaml
# EXPIRE cart:42 3600
# TTL cart:42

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

The producer must confirm when to apply or refresh this one-hour policy. The TTL command reports remaining time. Declaring a template does not make Redis execute it automatically.

<a id="w15"></a>

### W15 — Open or incomplete field lists

**Evidence** · [Amazon DynamoDB](https://docs.aws.amazon.com/amazondynamodb/latest/APIReference/API_PutItem.html) · 14 affected pairs across discovery

**Current DBAPI 0.1 — From limited evidence**

```yaml
# aws dynamodb put-item --table-name Orders --item '{"id":{"S":"o1"},"note":{"S":"sample"}}'

# With only the table name and a sample item available
collections:
  Orders:
    additionalProperties: true
    # No evidence that id or note is a required key.
```

**With additional evidence**

```yaml
# aws dynamodb put-item --table-name Orders --item '{"id":{"S":"o1"},"note":{"S":"sample"}}'

collections:
  Orders:
    additionalProperties: true
    properties:
      id: {type: S, required: true}
```

Assume the table key schema confirms a string partition key id. A sampled note does not prove requiredness or exclude other attributes. Leave unknown fields open.

<a id="w16"></a>

### W16 — External validation on approved writes

**Evidence** · [Amazon DynamoDB](https://docs.aws.amazon.com/amazondynamodb/latest/APIReference/API_PutItem.html) · 11 affected pairs across discovery, generation

**Current DBAPI 0.1 — From limited evidence**

```yaml
# aws dynamodb put-item --table-name Orders --item '{"id":{"S":"o1"},"amount":{"N":"5"}}'

collections:
  Orders:
    additionalProperties: true
    # A successful write reveals no external validator.
```

**With additional evidence**

```yaml
# aws dynamodb put-item --table-name Orders --item '{"id":{"S":"o1"},"amount":{"N":"5"}}'

collections:
  Orders:
    document:
      validation:
        mode: external
        scope: operation
        via: ["#/extensions/validators/Amount"]
extensions:
  validators:
    Amount:
      target: "#/collections/Orders"
      $definition:
        language: json
        expression:
          type: object
          required: [amount]
          properties:
            amount: {type: number, minimum: 0}
```

Validate the decoded final document on the approved operation. Pin the validator and check deployed writers. This contract does not cover bypassing writes. Compare G17.

<a id="w17"></a>

### W17 — Missing, null, deletion and merged writes

**Evidence** · [Apache Cassandra](https://cassandra.apache.org/doc/latest/cassandra/developing/cql/dml.html) · 3 affected pairs across discovery, generation

**Current DBAPI 0.1 — From limited evidence**

```yaml
# UPDATE sales.orders SET note = null WHERE id = 42;
# -- A different write leaves note untouched
# UPDATE sales.orders SET qty = 1 WHERE id = 42;

# Read contract only. History cannot be recovered.
tables:
  orders:
    properties:
      note: {type: text, nullable: true}
```

**With additional evidence**

```yaml
# UPDATE sales.orders SET note = null WHERE id = 42;
# -- A different write leaves note untouched
# UPDATE sales.orders SET qty = 1 WHERE id = 42;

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

Keep the distinct commands when supplied. A nullable flag alone cannot reconstruct an omitted assignment or a clear. The next two examples cover the remaining W17 profiles.

### W17 — Explicit cell deletion

**Provider binding** · [Apache HBase shell](https://hbase.apache.org/book.html) · 3 affected pairs across discovery, generation

**Current DBAPI 0.1 — From limited evidence**

```yaml
# deleteall 'orders', '42', 'info:note'

# A missing qualifier is compatible with several histories.
tables:
  orders:
    additionalProperties: true
    # No evidence that a delete occurred.
```

**Provider mapping in 0.1**

```yaml
# deleteall 'orders', '42', 'info:note'

operations:
  clearNote:
    writes: ["#/tables/orders"]
    command:
      language: hbase-shell
      statement: "deleteall 'orders', '42', 'info:note'"
```

Preserve the exact row, family, qualifier and version behavior in the command binding. Reading a missing cell cannot identify the original operation.

### W17 — Duplicate-point merging

**Provider binding** · [InfluxDB 3 Core line protocol](https://docs.influxdata.com/influxdb3/core/reference/line-protocol/) · 3 affected pairs across discovery, generation

**Current DBAPI 0.1 — From limited evidence**

```yaml
# sensors,site=ny temp=20.0 1735689600000000000
# sensors,site=ny humidity=40.0 1735689600000000000

# Current fields cannot establish how many writes occurred.
tables:
  sensors:
    properties:
      temp: {type: Float64, nullable: true}
      humidity: {type: Float64, nullable: true}
```

**Provider mapping in 0.1**

```yaml
# sensors,site=ny temp=20.0 1735689600000000000
# sensors,site=ny humidity=40.0 1735689600000000000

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

Both writes identify the same point. Preserve commands only when supplied. The merged point cannot recover the number or order of writes.

## 3. Provider mappings and scope boundaries

<a id="g06"></a>

### G06 — Input collection of a view

**Provider binding** · [MongoDB](https://www.mongodb.com/docs/manual/reference/command/create/) · No failed cells

**Historical audit input — Incomplete mapping**

```yaml
# db.createView("paid", "orders", [{$match:{state:"paid"}}])

# Incomplete. dependsOn can also list secondary collections.
views:
  paid:
    dependsOn: ["#/collections/orders"]
    $query:
      - $match: {state: paid}
```

**Provider mapping in 0.1**

```yaml
# db.createView("paid", "orders", [{$match:{state:"paid"}}])

views:
  paid:
    dependsOn: ["#/collections/orders"]
    $ext: {viewOn: orders}
    $query:
      - $match: {state: paid}
```

Keep the base collection explicit. A list of dependencies cannot identify which one supplies the pipeline when additional collections are joined.

<a id="g07"></a>

### G07 — Wildcard indexing

**Provider binding** · [MongoDB](https://www.mongodb.com/docs/manual/core/indexes/index-types/index-wildcard/create-wildcard-index-all-fields/) · No failed cells

**Current DBAPI 0.1 — Incorrect local field lookup**

```yaml
# db.orders.createIndex({"$**": 1}, {name: "all_fields"})

# Rejected as a local property unless a literal $** exists.
collections:
  orders:
    indexes:
      all_fields:
        keys: ["$**"]
        # The string does not select a wildcard.
```

**Provider mapping in 0.1**

```yaml
# db.orders.createIndex({"$**": 1}, {name: "all_fields"})

collections:
  orders:
    indexes:
      all_fields:
        $keys: [{"$**": 1}]
```

The MongoDB profile must interpret this as a wildcard term. Do not invent a local property named $**.

<a id="g08"></a>

### G08 — Order-sensitive native document

**Provider binding** · [MongoDB](https://www.mongodb.com/docs/manual/core/document/) · No failed cells

**Current DBAPI 0.1 — Order at risk**

```yaml
# db.createView("ranked", "orders", [{$sort:{priority:-1,price:1}}])

# Unsafe if a generic JSON writer sorts mapping keys.
views:
  ranked:
    $ext: {viewOn: orders}
    $query:
      - $sort: {priority: -1, price: 1}
```

**Provider mapping in 0.1**

```yaml
# db.createView("ranked", "orders", [{$sort:{priority:-1,price:1}}])

views:
  ranked:
    $ext: {viewOn: orders}
    $query:
      language: json
      expression: |-
        [{"$sort":{"priority":-1,"price":1}}]
```

Use the exact-source preservation rule and a handler that parses the source text while retaining BSON member order. A handler accepting only parsed objects must use a lossless source encoding instead. Test the reversed sort precedence.

<a id="g11"></a>

### G11 — Positional enum pointers

**Current** · [PostgreSQL 17](https://www.postgresql.org/docs/17/datatype-enum.html) · No failed cells

**Current DBAPI 0.1 — Before insertion**

```yaml
# CREATE TYPE state AS ENUM ('new','paid');
# ALTER TYPE state ADD VALUE 'queued' BEFORE 'paid';

# Before the insertion, paid occupies index 1.
enums:
  state: [new, paid]
```

**After insertion in 0.1**

```yaml
# CREATE TYPE state AS ENUM ('new','paid');
# ALTER TYPE state ADD VALUE 'queued' BEFORE 'paid';

enums:
  state: [new, queued, paid]
# paid now occupies index 2.
```

Match members by label and update pointers referring to paid from #/enums/state/enum/1 to #/enums/state/enum/2. Compare the resolved label as well as the pointer string.

<a id="g12"></a>

### G12 — Partition versus sort role

**Provider binding** · [DynamoDB CreateTable input](https://docs.aws.amazon.com/amazondynamodb/latest/APIReference/API_CreateTable.html) · No failed cells

**Historical audit input — Incomplete mapping**

```yaml
# {"TableName":"Orders","BillingMode":"PAY_PER_REQUEST",
#  "AttributeDefinitions":[{"AttributeName":"tenant","AttributeType":"S"},{"AttributeName":"ts","AttributeType":"N"}],
#  "KeySchema":[{"AttributeName":"tenant","KeyType":"HASH"},{"AttributeName":"ts","KeyType":"RANGE"}]}

# Incomplete. Types alone cannot identify HASH and RANGE roles.
collections:
  Orders:
    properties:
      tenant: {type: S, required: true}
      ts: {type: N, required: true}
```

**Provider mapping in 0.1**

```yaml
# {"TableName":"Orders","BillingMode":"PAY_PER_REQUEST",
#  "AttributeDefinitions":[{"AttributeName":"tenant","AttributeType":"S"},{"AttributeName":"ts","AttributeType":"N"}],
#  "KeySchema":[{"AttributeName":"tenant","KeyType":"HASH"},{"AttributeName":"ts","KeyType":"RANGE"}]}

collections:
  Orders:
    properties:
      tenant: {type: S, required: true}
      ts: {type: N, required: true}
    $ext:
      BillingMode: PAY_PER_REQUEST
      KeySchema:
        - {AttributeName: tenant, KeyType: HASH}
        - {AttributeName: ts, KeyType: RANGE}
```

Use the key schema to recover the exact vendor roles. Derive AttributeDefinitions from key properties. Do not reintroduce a duplicate entity-level keys map.

<a id="g13"></a>

### G13 — Composite partition key

**Provider binding** · [Cassandra CQL](https://cassandra.apache.org/doc/latest/cassandra/developing/cql/ddl.html) · No failed cells

**Historical audit input — Lossy mapping**

```yaml
# CREATE TABLE events (
#  tenant text, day date, ts timestamp, id uuid,
#  PRIMARY KEY ((tenant,day),ts,id)
# );

# Lossy. The boundary after day has disappeared.
tables:
  events:
    constraints:
      primaryKey: [tenant, day, ts, id]
```

**Provider mapping in 0.1**

```yaml
# CREATE TABLE events (
#  tenant text, day date, ts timestamp, id uuid,
#  PRIMARY KEY ((tenant,day),ts,id)
# );

tables:
  events:
    properties:
      tenant: text
      day: date
      ts: timestamp
      id: uuid
    propertyOrder: [tenant, day, ts, id]
    partitioning:
      method: hash
      terms: [tenant, day]
    layout:
      clusterBy: [ts, id]
```

Use the two ordered groups to reconstruct the nested primary key. Do not flatten the four terms. This assumes a hash partitioner.

<a id="g14"></a>

### G14 — Computed column modes

**Provider binding** · [ClickHouse](https://clickhouse.com/docs/sql-reference/statements/create/table) · No failed cells

**Historical audit input — Incomplete mapping**

```yaml
# CREATE TABLE events(
#   ts DateTime,
#   day Date ALIAS toDate(ts),
#   month UInt32 MATERIALIZED toYYYYMM(ts)
# ) ENGINE = MergeTree ORDER BY ts;

# Incomplete. Storage modes alone omit the dialect keywords.
properties:
  day:
    type: Date
    generation: {kind: computed, mode: virtual, $compute: toDate(ts)}
  month:
    type: UInt32
    generation: {kind: computed, mode: stored, $compute: toYYYYMM(ts)}
```

**Provider mapping in 0.1**

```yaml
# CREATE TABLE events(
#   ts DateTime,
#   day Date ALIAS toDate(ts),
#   month UInt32 MATERIALIZED toYYYYMM(ts)
# ) ENGINE = MergeTree ORDER BY ts;

tables:
  events:
    properties:
      ts: DateTime
      day:
        type: Date
        generation:
          kind: computed
          mode: virtual
          $compute: toDate(ts)
          $ext: ALIAS
      month:
        type: UInt32
        generation:
          kind: computed
          mode: stored
          $compute: toYYYYMM(ts)
          $ext: MATERIALIZED
    propertyOrder: [ts, day, month]
    storage:
      $ext: ENGINE = MergeTree
    layout:
      orderBy: [ts]
```

Emit one keyword per generation position. The mode describes storage while the keyword preserves provider-specific behavior.

<a id="g15"></a>

### G15 — Token lookup across labels

**Provider binding** · [Neo4j Cypher](https://neo4j.com/docs/cypher-manual/current/indexes/search-performance-indexes/create-indexes/) · No failed cells

**Current DBAPI 0.1 — Rejected as an owned index**

```yaml
# CREATE LOOKUP INDEX ix FOR (n) ON EACH labels(n)

# Invalid as a property index. No single label owns it.
indexes:
  ix:
    method: lookup
    # No property keys can describe labels(n).
```

**Provider mapping in 0.1**

```yaml
# CREATE LOOKUP INDEX ix FOR (n) ON EACH labels(n)

extensions:
  lookupIndexes:
    ix:
      $definition:
        language: cypher
        expression: CREATE LOOKUP INDEX ix FOR (n) ON EACH labels(n)
```

Use a standalone grouped resource because no one node type owns the index. G03 concerns a table-owned index and needs a different treatment.

<a id="g16"></a>

### G16 — Empty enum

**Current** · [PostgreSQL 17](https://www.postgresql.org/docs/17/datatype-enum.html) · No failed cells

**Current DBAPI 0.1 — Already supported**

```yaml
# CREATE TYPE mood AS ENUM ();

# Empty is legal and distinct from a missing declaration.
enums:
  mood: []
```

**Supported form in 0.1**

```yaml
# CREATE TYPE mood AS ENUM ();

enums:
  mood: []
```

Preserve zero members explicitly. Omitting the type would break future references.

<a id="g18"></a>

### G18 — JSON null versus SQL NULL

**Current** · [PostgreSQL 17](https://www.postgresql.org/docs/17/sql-createtable.html) · No failed cells

**Historical audit input — Lossy mapping**

```yaml
# CREATE TABLE defaults(
#  a jsonb DEFAULT NULL,
#  b jsonb DEFAULT 'null'::jsonb
# );

# Lossy. Both entries below request SQL NULL.
properties:
  a: {type: jsonb, nullable: true, default: null}
  b: {type: jsonb, nullable: true, default: null}
```

**Supported form in 0.1**

```yaml
# CREATE TABLE defaults(
#  a jsonb DEFAULT NULL,
#  b jsonb DEFAULT 'null'::jsonb
# );

tables:
  defaults:
    properties:
      a: {type: jsonb, nullable: true, default: null}
      b:
        type: jsonb
        nullable: true
        $default: "'null'::jsonb"
```

Verify that a IS NULL is true and b IS NULL is false after inserting default values.

<a id="g20"></a>

### G20 — Reordered referenced pair

**Current** · [SQLite](https://www.sqlite.org/lang_createtable.html) · No failed cells

**Current DBAPI 0.1 — Supported declaration**

```yaml
# CREATE TABLE p(a INTEGER,b INTEGER,PRIMARY KEY(a,b));
# CREATE TABLE u(x INTEGER,y INTEGER,FOREIGN KEY(x,y) REFERENCES p(b,a));
# PRAGMA foreign_key_list(u);

tables:
  u:
    properties:
      x:
        type: INTEGER
        nullable: true
        foreignKeys:
          p:
            references:
              - x: "#/tables/p/properties/b"
              - y: "#/tables/p/properties/a"
      y:
        type: INTEGER
        nullable: true
```

**Round-trip expectation**

```yaml
# CREATE TABLE p(a INTEGER,b INTEGER,PRIMARY KEY(a,b));
# CREATE TABLE u(x INTEGER,y INTEGER,FOREIGN KEY(x,y) REFERENCES p(b,a));
# PRAGMA foreign_key_list(u);

tables:
  u:
    properties:
      x:
        type: INTEGER
        nullable: true
        foreignKeys:
          p:
            references:
              - x: "#/tables/p/properties/b"
              - y: "#/tables/p/properties/a"
      y:
        type: INTEGER
        nullable: true
```

The order b,a is explicit. Never replace it with primary-key order.

<a id="w18"></a>

### W18 — Runtime-only observation

**Boundary** · [PostgreSQL 17](https://www.postgresql.org/docs/17/sql-listen.html) · No failed cells

**Current DBAPI 0.1 — Runtime only**

```yaml
# LISTEN order_events;

# A session listener adds no persistent schema object.
database:
  type: postgresql
  version: "17"
```

**No schema change**

```yaml
# LISTEN order_events;

database:
  type: postgresql
  version: "17"
```

Do not declare or regenerate a session listener as a persistent channel object. Record any approved subscription behavior in the calling application. Binary large-object contents belong to data transfer. W18 has no scored failures.

## 4. Complete failed-cell crosswalk

Counts describe the original audit. Paths address expanded DBAPI declarations. For example, a short key template expands to `address.template`, and an enum label resolves through `enum` even when its declaration is an array.

The stage letters are **R** for representation, **D** for discovery and **G** for generation. Each provider in a row contributes one failed pair regardless of the number of failed stages. A rule-level example illustrates the shared cause. It does not imply identical DDL in all listed products.

| Example | DBAPI requirement | Stages | Count | Profiles |
|---|---|---|---:|---|
| [G05](#g05) | `tables.*.constraints.unique.* [G05]` | D | 15 | Amazon Redshift, CockroachDB, DuckDB, H2, IBM Db2 LUW, MariaDB, Microsoft Access, Microsoft SQL Server, MySQL 8.4, Oracle Database 21c, PostgreSQL 17, Snowflake, SQLite, Supabase, TimescaleDB |
| [G09](#g09) | `tables.*.properties.*.foreignKeys.*.references [G09]` | D | 4 | PostgreSQL 17, SQLite, Supabase, TimescaleDB |
| [G10](#g10) | `tables.*.constraints.unique.* [G10]` | D | 15 | Amazon Redshift, CockroachDB, DuckDB, H2, IBM Db2 LUW, MariaDB, Microsoft Access, Microsoft SQL Server, MySQL 8.4, Oracle Database 21c, PostgreSQL 17, Snowflake, SQLite, Supabase, TimescaleDB |
| [G17](#g17) | `extensions.validators.*.target [G17]` | DG | 5 | Amazon DynamoDB, Apache Cassandra, Apache HBase, Azure Cosmos DB for NoSQL, Qdrant |
| [G19](#g19) | `operations.*.command.parameters [cross-field inputs] [G19]` | RD | 37 | All 37 profiles |
| [W01](#w01) | `dbapi` | D | 37 | All 37 profiles |
| [W01](#w01) | `info` | D | 37 | All 37 profiles |
| [W02](#w02) | `collections.*.id` | D | 1 | Amazon DynamoDB |
| [W02](#w02) | `tables.*.id` | D | 21 | Amazon Redshift, Apache Cassandra, Apache HBase, BigQuery, ClickHouse, CockroachDB, Databricks SQL, DuckDB, H2, IBM Db2 LUW, InfluxDB 3 Core, MariaDB, Microsoft Access, Microsoft SQL Server, MySQL 8.4, Oracle Database 21c, PostgreSQL 17, Snowflake, SQLite, Supabase, TimescaleDB |
| [W03](#w03) | `components [schema registry]` | D | 37 | All 37 profiles |
| [W03](#w03) | `components.schemas` | D | 37 | All 37 profiles |
| [W04](#w04) | `collections.*.actions` | D | 9 | Amazon DynamoDB, Azure Cosmos DB for NoSQL, Cloud Firestore, Couchbase, CouchDB, Milvus, MongoDB, PocketBase, Qdrant |
| [W04](#w04) | `tables.*.actions` | D | 21 | Amazon Redshift, Apache Cassandra, Apache HBase, BigQuery, ClickHouse, CockroachDB, Databricks SQL, DuckDB, H2, IBM Db2 LUW, InfluxDB 3 Core, MariaDB, Microsoft Access, Microsoft SQL Server, MySQL 8.4, Oracle Database 21c, PostgreSQL 17, Snowflake, SQLite, Supabase, TimescaleDB |
| [W04](#w04) | `keyPatterns.*.actions` | D | 2 | Redis, Valkey |
| [W05](#w05) | `operations` | D | 37 | All 37 profiles |
| [W05](#w05) | `operations.*.command` | D | 37 | All 37 profiles |
| [W05](#w05) | `operations.*.command [search]` | D | 7 | Azure Cosmos DB for NoSQL, Cloud Firestore, Couchbase, CouchDB, Milvus, MongoDB, Qdrant |
| [W06](#w06) | `operations.*.command.parameters` | D | 37 | All 37 profiles |
| [W07](#w07) | `operations.*.result` | D | 37 | All 37 profiles |
| [W08](#w08) | `operations.*.reads` | D | 37 | All 37 profiles |
| [W08](#w08) | `operations.*.writes` | D | 37 | All 37 profiles |
| [W09](#w09) | `collections.*.properties.*.serialization` | D | 1 | Amazon DynamoDB |
| [W09](#w09) | `tables.*.properties.*.serialization` | D | 21 | Amazon Redshift, Apache Cassandra, Apache HBase, BigQuery, ClickHouse, CockroachDB, Databricks SQL, DuckDB, H2, IBM Db2 LUW, InfluxDB 3 Core, MariaDB, Microsoft Access, Microsoft SQL Server, MySQL 8.4, Oracle Database 21c, PostgreSQL 17, Snowflake, SQLite, Supabase, TimescaleDB |
| [W10](#w10) | `collections.*.properties.*.document.schema` | D | 1 | Amazon DynamoDB |
| [W10](#w10) | `tables.*.properties.*.document.schema` | D | 19 | Amazon Redshift, Apache Cassandra, Apache HBase, BigQuery, ClickHouse, CockroachDB, Databricks SQL, DuckDB, H2, IBM Db2 LUW, MariaDB, Microsoft SQL Server, MySQL 8.4, Oracle Database 21c, PostgreSQL 17, Snowflake, SQLite, Supabase, TimescaleDB |
| [W11](#w11) | `collections.*.document.validation.via` | D | 4 | Amazon DynamoDB, Azure Cosmos DB for NoSQL, MongoDB, Qdrant |
| [W11](#w11) | `tables.*.properties.*.document.validation.via` | D | 16 | ClickHouse, CockroachDB, Databricks SQL, DuckDB, H2, IBM Db2 LUW, MariaDB, Microsoft Access, Microsoft SQL Server, MySQL 8.4, Oracle Database 21c, PostgreSQL 17, Snowflake, SQLite, Supabase, TimescaleDB |
| [W12](#w12) | `functions` | D | 8 | Apache Cassandra, Datomic, DuckDB, H2, Neo4j, Redis, SQLite, Valkey |
| [W12](#w12) | `functions.*.$body` | D | 7 | Apache Cassandra, Datomic, DuckDB, H2, Microsoft SQL Server, Neo4j, SQLite |
| [W12](#w12) | `aggregates` | D | 4 | H2, Microsoft SQL Server, Neo4j, SQLite |
| [W13](#w13) | `keyPatterns` | D | 2 | Redis, Valkey |
| [W13](#w13) | `keyPatterns.*.address.template` | D | 2 | Redis, Valkey |
| [W13](#w13) | `keyPatterns.*.parameters` | D | 2 | Redis, Valkey |
| [W13](#w13) | `keyPatterns.*.properties` | D | 2 | Redis, Valkey |
| [W13](#w13) | `keyPatterns.*.storageType` | D | 2 | Redis, Valkey |
| [W14](#w14) | `keyPatterns.*.lifecycle` | D | 2 | Redis, Valkey |
| [W15](#w15) | `collections.*.properties` | D | 6 | Amazon DynamoDB, Azure Cosmos DB for NoSQL, Cloud Firestore, Couchbase, CouchDB, Qdrant |
| [W15](#w15) | `collections.*.properties.*.required` | D | 6 | Amazon DynamoDB, Azure Cosmos DB for NoSQL, Cloud Firestore, Couchbase, CouchDB, Qdrant |
| [W15](#w15) | `tables.*.properties` | D | 2 | Apache HBase, InfluxDB 3 Core |
| [W16](#w16) | `collections.*.document.validation` | DG | 3 | Amazon DynamoDB, Azure Cosmos DB for NoSQL, Qdrant |
| [W16](#w16) | `extensions.validators.*.$definition` | D | 6 | Amazon DynamoDB, Apache Cassandra, Apache HBase, Azure Cosmos DB for NoSQL, MongoDB, Qdrant |
| [W16](#w16) | `tables.*.properties.*.document.validation` | DG | 2 | Apache Cassandra, Apache HBase |
| [W17](#w17) | `tables.*.properties.*.nullable` | DG | 3 | Apache Cassandra, Apache HBase, InfluxDB 3 Core |

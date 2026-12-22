# Foreign keys in DBAPI 0.1 · design review

[Current specification](../SPEC.md#foreign-keys) · [Audit examples](gap-examples.md) · [Probe source](probes.cjs)

**Adopted design — C2.** See the [current specification](../SPEC.md#foreign-keys) and [updated examples](gap-examples.md#g01). C2 uses `references` with an ordered array of single-entry maps, for example `references: [{x: "#/tables/p/properties/a"}, {x: "#/tables/p/properties/b"}]`. The options below preserve the design comparison. “Current” refers to the baseline before selection.

**Original option C.** Keep foreign keys under properties. Use a scalar for a simple reference and an ordered list of pairs for a composite. Store each constraint once on the first source property in SQL order. Keep the existing named and derived keys. No table-level foreign keys, positions or separate target table field.

## Decision matrix

| Concern | Current | A · Distributed | B · Parallel lists | C · Ordered pairs |
|---|---|---|---|---|
| Simple FK | references object | Scalar | Scalar | Scalar |
| Composite location | Every source | Every distinct source | First source | First source |
| G01 repeated source | Lossy | Consume a list per source | Repeat in fields | Repeat pair's source |
| G04 order | Can depend on map order | Mandatory fieldOrder | fields order | Pair order |
| G09 omitted target columns | Needs parent to describe it | Shared implicit form | Shared implicit form | Shared implicit form |
| G21 repeated target | Rejected | Allow by provider | Allow by provider | Allow by provider |
| G20 reordered targets | Supported | Supported | Supported | Supported |
| Inspect one property for participation | Direct | Direct for explicit targets | Derived | Derived |
| Main risk | Overwrites or order loss | Merge and count errors | Lists drift out of alignment | Pair notation needs explanation |
| Best use | Existing readers | Smallest change to existing maps | Familiar SQL column lists | Reviewing individual mappings |

The 37-provider audit flags **26 distinct direct FK cells** across four rows. G01 affects four providers in representation, discovery and generation. G04 affects 17 in generation. G09 affects four in discovery. G21 affects SQLite in all three stages. G22 is a separate parent uniqueness issue. G20 is a passing control. These are projected design outcomes, not revised compatibility scores.

G04 covers Amazon Redshift, BigQuery, CockroachDB, Databricks SQL, DuckDB, H2, IBM Db2 LUW, MariaDB, Microsoft Access, Microsoft SQL Server, MySQL 8.4, Oracle Database 21c, PostgreSQL 17, Snowflake, SQLite, Supabase and TimescaleDB. G01 and G09 cover PostgreSQL, Supabase, TimescaleDB and SQLite. The other 20 profiles have no direct FK failure in those four rows. This does not establish support for all FK syntax across those products.

## How to read the examples

Each case starts with source DDL. Each YAML fragment belongs under `tables.t`. Unchanged property types, nullability and unrelated declarations are omitted. Each alternative is independent.

- **All options** use a scalar target for one binding without options. Expand to `{references: target, onDelete: CASCADE}` when needed. Use global property pointers across entities and bare property keys within the same entity.
- **A** keeps a common key across participating properties. Require `fieldOrder` for every explicit composite on the first source. Read the next target for each occurrence of that source. Require an exact count per source. Only repeated sources need a target list.
- **B** declares parallel `fields` and `references` lists of equal nonzero length. Zip by ordinal. Both lists must be arrays for an explicit composite.
- **C** declares `pairs` as a nonempty ordered array of two-element arrays `[localSource, targetProperty]`. Require at least two pairs for a composite. Keep both members together during editing. No separate fieldOrder or references on this form.
- **Implicit parent key** works the same in A, B and C. When SQL omits parent columns, use a single declaration with `references` pointing to the entity itself and `fields` in source order for multiple columns. For a single column use the containing property and a scalar entity pointer. This form means the primary key only. A pointer to a property always means an explicit column. For implicit self-references point to the owning entity. If the entity is missing, retain a pending reference in the draft and report it. A complete document must resolve it.

## Examples

### 1. Single field

PostgreSQL

```sql
CREATE TABLE p(a int PRIMARY KEY);
CREATE TABLE t(x int REFERENCES p(a));
```

A single link needs only the target pointer. No action or order metadata is needed.

**Current 0.1**

```yaml
properties:
  x:
    foreignKeys:
      p:
        references: "#/tables/p/properties/a"
```

**A · Distributed**

```yaml
properties:
  x:
    foreignKeys:
      p: "#/tables/p/properties/a"
```

**B · Parallel lists**

```yaml
properties:
  x:
    foreignKeys:
      p: "#/tables/p/properties/a"
```

**C · Ordered pairs**

```yaml
properties:
  x:
    foreignKeys:
      p: "#/tables/p/properties/a"
```

### 2. G01 · Repeated source

PostgreSQL and SQLite

```sql
CREATE TABLE p(a int,b int,PRIMARY KEY(a,b));
CREATE TABLE t(x int,FOREIGN KEY(x,x) REFERENCES p(a,b));
```

Current is lossy. The second occurrence has nowhere to go. Two separate foreign keys would impose different constraints.

**Current 0.1 · incomplete**

```yaml
properties:
  x:
    foreignKeys:
      p:
        references: "#/tables/p/properties/a"
```

**A · Distributed**

```yaml
properties:
  x:
    foreignKeys:
      p:
        references: ["#/tables/p/properties/a", "#/tables/p/properties/b"]
        fieldOrder: [x, x]
```

**B · Parallel lists**

```yaml
properties:
  x:
    foreignKeys:
      p:
        fields: [x, x]
        references: ["#/tables/p/properties/a", "#/tables/p/properties/b"]
```

**C · Ordered pairs**

```yaml
properties:
  x:
    foreignKeys:
      p:
        pairs:
          - [x, "#/tables/p/properties/a"]
          - [x, "#/tables/p/properties/b"]
```

### 3. G04 · Source order differs from column order

PostgreSQL

```sql
CREATE TABLE p(a int,b int,PRIMARY KEY(a,b));
CREATE TABLE t(x int,y int,FOREIGN KEY(y,x) REFERENCES p(a,b));
```

Current works with explicit fieldOrder as shown. Without a dependable ordering list, reserializing the map can change the constraint. Proposals always encode the sequence independently of map order.

**Current 0.1**

```yaml
propertyOrder: [x, y]
properties:
  x:
    foreignKeys:
      p:
        references: "#/tables/p/properties/b"
  y:
    foreignKeys:
      p:
        references: "#/tables/p/properties/a"
        fieldOrder: [y, x]
```

**A · Distributed**

```yaml
properties:
  x:
    foreignKeys:
      p: "#/tables/p/properties/b"
  y:
    foreignKeys:
      p:
        references: "#/tables/p/properties/a"
        fieldOrder: [y, x]
```

**B · Parallel lists**

```yaml
properties:
  y:
    foreignKeys:
      p:
        fields: [y, x]
        references: ["#/tables/p/properties/a", "#/tables/p/properties/b"]
```

**C · Ordered pairs**

```yaml
properties:
  y:
    foreignKeys:
      p:
        pairs:
          - [y, "#/tables/p/properties/a"]
          - [x, "#/tables/p/properties/b"]
```

### 4. G09 · Implicit parent primary key

PostgreSQL and SQLite

```sql
-- Child DDL received separately
CREATE TABLE t(x int,y int,FOREIGN KEY(x,y) REFERENCES p);
-- Parent definition supplied later
-- CREATE TABLE p(b int,a int,PRIMARY KEY(a,b));
```

Current shows the resolved result only after loading p. Until then there is no faithful current property mapping. All options preserve the table pointer as supplied. Resolve x → a and y → b from the primary key, never from physical order b,a.

**Current 0.1 · after parent resolution**

```yaml
propertyOrder: [x, y]
properties:
  x:
    foreignKeys:
      p:
        references: "#/tables/p/properties/a"
  y:
    foreignKeys:
      p:
        references: "#/tables/p/properties/b"
```

**A · Distributed**

```yaml
properties:
  x:
    foreignKeys:
      p:
        fields: [x, y]
        references: "#/tables/p"
```

**B · Parallel lists**

```yaml
properties:
  x:
    foreignKeys:
      p:
        fields: [x, y]
        references: "#/tables/p"
```

**C · Ordered pairs**

```yaml
properties:
  x:
    foreignKeys:
      p:
        fields: [x, y]
        references: "#/tables/p"
```

### 5. G21 + G22 · Repeated target and parent unique member

SQLite

```sql
PRAGMA foreign_keys = ON;
CREATE TABLE p(a INTEGER,UNIQUE(a,a));
CREATE TABLE t(x INTEGER,y INTEGER,FOREIGN KEY(x,y) REFERENCES p(a,a));
```

Current rejects both repeated targets and the parent key below. All options need the companion unique rule shown below. Accept duplicates only where the provider supports the exact definition.

**Current 0.1 · rejected**

```yaml
propertyOrder: [x, y]
properties:
  x:
    foreignKeys:
      p:
        references: "#/tables/p/properties/a"
  y:
    foreignKeys:
      p:
        references: "#/tables/p/properties/a"
```

**A · Distributed**

```yaml
properties:
  x:
    foreignKeys:
      p:
        references: "#/tables/p/properties/a"
        fieldOrder: [x, y]
  y:
    foreignKeys:
      p: "#/tables/p/properties/a"
```

**B · Parallel lists**

```yaml
properties:
  x:
    foreignKeys:
      p:
        fields: [x, y]
        references: ["#/tables/p/properties/a", "#/tables/p/properties/a"]
```

**C · Ordered pairs**

```yaml
properties:
  x:
    foreignKeys:
      p:
        pairs:
          - [x, "#/tables/p/properties/a"]
          - [y, "#/tables/p/properties/a"]
```

**Parent fragment for all three options**

The current distinct-member rule rejects this list. Permit it for SQLite and preserve both occurrences when validating the referenced key. The derived key is not a physical SQL name.

```yaml
tables:
  p:
    constraints:
      unique:
        a_a: [a, a]
```

### 6. G20 · Reversed targets

SQLite

```sql
CREATE TABLE p(a INTEGER,b INTEGER,PRIMARY KEY(a,b));
CREATE TABLE t(x INTEGER,y INTEGER,FOREIGN KEY(x,y) REFERENCES p(b,a));
```

Already supported. Preserve the declared pair order even when the target primary key uses a different order.

**Current 0.1**

```yaml
propertyOrder: [x, y]
properties:
  x:
    foreignKeys:
      p:
        references: "#/tables/p/properties/b"
  y:
    foreignKeys:
      p:
        references: "#/tables/p/properties/a"
```

**A · Distributed**

```yaml
properties:
  x:
    foreignKeys:
      p:
        references: "#/tables/p/properties/b"
        fieldOrder: [x, y]
  y:
    foreignKeys:
      p: "#/tables/p/properties/a"
```

**B · Parallel lists**

```yaml
properties:
  x:
    foreignKeys:
      p:
        fields: [x, y]
        references: ["#/tables/p/properties/b", "#/tables/p/properties/a"]
```

**C · Ordered pairs**

```yaml
properties:
  x:
    foreignKeys:
      p:
        pairs:
          - [x, "#/tables/p/properties/b"]
          - [y, "#/tables/p/properties/a"]
```

### 7. Named composite with a partial delete action

PostgreSQL 17

```sql
CREATE TABLE p(a int,b int,PRIMARY KEY(a,b));
CREATE TABLE t(x int,y int);
ALTER TABLE t ADD CONSTRAINT fk_owner FOREIGN KEY(x,y)
  REFERENCES p(a,b) ON DELETE SET NULL (y) NOT VALID;
```

Only y is cleared. Keep NOT VALID in the local vendor fragment. Shared options occur once.

**Current 0.1**

```yaml
propertyOrder: [x, y]
properties:
  x:
    foreignKeys:
      fk_owner:
        references: "#/tables/p/properties/a"
        onDelete: SET NULL
        deleteFields: [y]
        $ext: NOT VALID
  y:
    foreignKeys:
      fk_owner:
        references: "#/tables/p/properties/b"
```

**A · Distributed**

```yaml
properties:
  x:
    foreignKeys:
      fk_owner:
        references: "#/tables/p/properties/a"
        fieldOrder: [x, y]
        onDelete: SET NULL
        deleteFields: [y]
        $ext: NOT VALID
  y:
    foreignKeys:
      fk_owner: "#/tables/p/properties/b"
```

**B · Parallel lists**

```yaml
properties:
  x:
    foreignKeys:
      fk_owner:
        fields: [x, y]
        references: ["#/tables/p/properties/a", "#/tables/p/properties/b"]
        onDelete: SET NULL
        deleteFields: [y]
        $ext: NOT VALID
```

**C · Ordered pairs**

```yaml
properties:
  x:
    foreignKeys:
      fk_owner:
        pairs:
          - [x, "#/tables/p/properties/a"]
          - [y, "#/tables/p/properties/b"]
        onDelete: SET NULL
        deleteFields: [y]
        $ext: NOT VALID
```

### 8. Self-reference

PostgreSQL

```sql
CREATE TABLE t(id int PRIMARY KEY,x int REFERENCES t(id));
```

Use the local property key id. The derived unnamed key is t.

**Current 0.1**

```yaml
properties:
  x:
    foreignKeys:
      t:
        references: id
```

**A · Distributed**

```yaml
properties:
  x:
    foreignKeys:
      t: id
```

**B · Parallel lists**

```yaml
properties:
  x:
    foreignKeys:
      t: id
```

**C · Ordered pairs**

```yaml
properties:
  x:
    foreignKeys:
      t: id
```

### 9. Two independent references to the same parent

PostgreSQL

```sql
CREATE TABLE p(a int PRIMARY KEY);
CREATE TABLE t(x int REFERENCES p(a), y int REFERENCES p(a));
```

Keep distinct identifiers for independent constraints. The suffix is part of the declaration key only. One composite reference would have different semantics.

**Current 0.1**

```yaml
properties:
  x:
    foreignKeys:
      p:
        references: "#/tables/p/properties/a"
  y:
    foreignKeys:
      p~2:
        references: "#/tables/p/properties/a"
```

**A · Distributed**

```yaml
properties:
  x:
    foreignKeys:
      p: "#/tables/p/properties/a"
  y:
    foreignKeys:
      p~2: "#/tables/p/properties/a"
```

**B · Parallel lists**

```yaml
properties:
  x:
    foreignKeys:
      p: "#/tables/p/properties/a"
  y:
    foreignKeys:
      p~2: "#/tables/p/properties/a"
```

**C · Ordered pairs**

```yaml
properties:
  x:
    foreignKeys:
      p: "#/tables/p/properties/a"
  y:
    foreignKeys:
      p~2: "#/tables/p/properties/a"
```

## Validation, discovery and review

1. Normalize each foreign key to one ordered sequence of source and target occurrences plus shared options. For B and C the owning property must equal the first source. Reject additional copies. Index all participants for reverse lookup and compare at the constraint level. Reordering the first source moves the declaration. Match stable IDs first, then the existing identity rules. Show a move with a changed sequence when identity is known.
2. Keep the existing naming rules. Reserve physical names before allocating derived keys. For collisions sort unnamed constraints by target identity, ordered source and target keys, then canonical options. Use the existing suffix convention. Preserve physical names from catalogs. Report unknown authorship when original DDL is unavailable.
3. Validate one target entity per constraint, equal arity and provider-specific key eligibility. Preserve every occurrence. Reject unsupported duplicates, actions or match modes. Check deleteFields against the participating source properties. Keep match, actions, deferral, identity and $ext on the declaration carrying shared options.
4. For implicit references, bind against the ordered primary key in the same schema revision. Report a dependency change if the primary key changes. Preserve implicit syntax when regenerating for a dialect that supports it. A catalog exposing only resolved columns cannot establish whether the author omitted the list. Keep explicit pairs in that case. Missing metadata still blocks verified generation. Never guess from column names.
5. For existing composites resolve fieldOrder first, then propertyOrder. If neither exists, recover order from authoritative DDL or catalog ordinals. Flag ambiguous order rather than sorting map keys. A lost duplicate cannot be recovered from a scalar. Reimport it from source.
6. Keep unrelated provider clauses in the existing local $ext. Preserve informational constraints independently of enforcement. Do not use raw CREATE statements to hide missing mappings.

## Evidence and limits

The [PostgreSQL 17 catalog](https://www.postgresql.org/docs/17/catalog-pg-constraint.html) exposes source and target attribute arrays. [PostgreSQL CREATE TABLE](https://www.postgresql.org/docs/17/sql-createtable.html) and [SQLite foreign keys](https://www.sqlite.org/foreignkeys.html) document omitted parent columns. [SQLite foreign_key_list](https://www.sqlite.org/pragma.html#pragma_foreign_key_list) exposes FK members.

The local probes ran on PostgreSQL 17.5 via PGlite and SQLite 3.51.0. PostgreSQL retained repeated source ordinals [1,1] and target ordinals [1,2]. With p(b,a) and PRIMARY KEY(a,b), the implicit target resolved to [2,1]. SQLite preserved repeated source, repeated target and reversed target mappings. SQLite also reported two null target names for an implicit reference to a missing parent. Other engines were assessed against the existing matrix only. The specification now uses C2. Converter support is separate.

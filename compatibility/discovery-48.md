# DBAPI 0.1 physical schema discovery

**48 original cases retested across 23 profiles.** 18 now fit and 30 still lack evidence under the original conditions. Physical schema discovery rose from 98.84% to 99.30% with the same 3,738 applicable pairs. Each ID identifies one provider and path. A passing negative control confirms safe handling of missing evidence without changing the grade.

| IDs | Cause | Checks | Retest result |
|---|---|---:|---|
| 01–15 | G05 · Name origin | 15 | 3 fit with stored SQLite DDL or catalog flags in SQL Server and Oracle. 12 need evidence of authorship. |
| 16–19 | G09 · Implicit parent | 4 | Resolve the primary key from the same revision. An isolated child is insufficient. |
| 20–34 | G10 · Derived key collisions | 15 | 15 fit in the shared allocator. Access uses a named SQL control and synthetic unnamed metadata. |
| 35–48 | W15 · Dynamic properties | 14 | Separate eight field inventories from six requiredness checks. Confirm the contract from authoritative declarations. |

The examples are illustrative DBAPI fragments. Current shows the evidence available at the stated boundary. After shows the result with corroborating evidence or a second fixture. A fragment may be incomplete on purpose. The diagnostics belong to the converter. No new DBAPI field or document type is proposed.

The checked-in PostgreSQL importer produces the same two G10 keys with both declaration orders. This report checks all four composed G09 fragments with the structural validator. Embedded PostgreSQL, SQLite, H2 and DuckDB were exercised. Remaining profiles use fixtures. DuckDB 1.4.3 reported the same synthetic constraint name for both tuples. The importer keeps both. Run `node compatibility/retest.cjs` to repeat the 48 checks. See `unique-engines.cjs` for additional engine tests.

## Lookup by database

| Database | Name origin | Parent | Key collision | Inventory | Required |
|---|---|---|---|---|---|
| Amazon DynamoDB | — | — | — | [35](#case-35) | [36](#case-36) |
| Amazon Redshift | [01](#case-01) | — | [20](#case-20) | — | — |
| Apache HBase | — | — | — | [37](#case-37) | — |
| Azure Cosmos DB for NoSQL | — | — | — | [38](#case-38) | [39](#case-39) |
| Cloud Firestore | — | — | — | [40](#case-40) | [41](#case-41) |
| CockroachDB | [02](#case-02) | — | [21](#case-21) | — | — |
| CouchDB | — | — | — | [44](#case-44) | [45](#case-45) |
| Couchbase | — | — | — | [42](#case-42) | [43](#case-43) |
| DuckDB | [03](#case-03) | — | [22](#case-22) | — | — |
| H2 | [04](#case-04) | — | [23](#case-23) | — | — |
| IBM Db2 LUW | [05](#case-05) | — | [24](#case-24) | — | — |
| InfluxDB 3 Core | — | — | — | [46](#case-46) | — |
| MariaDB | [06](#case-06) | — | [25](#case-25) | — | — |
| Microsoft Access | [07](#case-07) | — | [26](#case-26) | — | — |
| Microsoft SQL Server | [08](#case-08) | — | [27](#case-27) | — | — |
| MySQL 8.4 | [09](#case-09) | — | [28](#case-28) | — | — |
| Oracle Database 21c | [10](#case-10) | — | [29](#case-29) | — | — |
| PostgreSQL 17 | [11](#case-11) | [16](#case-16) | [30](#case-30) | — | — |
| Qdrant | — | — | — | [47](#case-47) | [48](#case-48) |
| SQLite | [13](#case-13) | [17](#case-17) | [32](#case-32) | — | — |
| Snowflake | [12](#case-12) | — | [31](#case-31) | — | — |
| Supabase | [14](#case-14) | [18](#case-18) | [33](#case-33) | — | — |
| TimescaleDB | [15](#case-15) | [19](#case-19) | [34](#case-34) | — | — |

## Cases

<a id="case-01"></a>

### 01 · Amazon Redshift · G05

**Was the unique constraint named explicitly?**\
`tables.*.constraints.unique.* [G05]`

**Not fit** · DDL and catalog fixtures. A physical identifier alone cannot establish source authorship. Matching source DDL verifies origin. Conflicting evidence blocks reconciliation.

The first fragment shows anonymous DDL. The second illustrates a verified effective name or an anonymous stored clause. Example names are illustrative. The two histories need not produce identical catalog output on this engine. [Vendor reference](https://docs.aws.amazon.com/redshift/latest/dg/r_CREATE_TABLE_NEW.html)

**Vendor input or inspection**

```sql
-- Alternative histories in separate schemas
CREATE TABLE t(a int, b int, UNIQUE(a,b));
CREATE TABLE t(a int, b int, CONSTRAINT uq_ab UNIQUE(a,b));
SHOW TABLE t;
```

**Current DBAPI 0.1**

```yaml
tables:
  t:
    constraints:
      unique:
        a_b:
          - a
          - b
```

**Handling and limits**

Preserve the visible declaration and consult the migration for origin. UNIQUE here is informational. Do not infer enforcement from the name. Keep physical names for snapshots and source anonymity for DDL. If a physical name is a_b, write a_b: {name: a_b, fields: [a, b]} to disambiguate it.

**With confirmed evidence**

```yaml
tables:
  t:
    constraints:
      unique:
        uq_ab:
          - a
          - b
```

**Acceptance test**

Compare anonymous and named inputs where supported. Verify the snapshot can address the physical rule and that unknown provenance alone never causes a DROP.

<a id="case-02"></a>

### 02 · CockroachDB · G05

**Was the unique constraint named explicitly?**\
`tables.*.constraints.unique.* [G05]`

**Not fit** · DDL and catalog fixtures. A physical identifier alone cannot establish source authorship. Matching source DDL verifies origin. Conflicting evidence blocks reconciliation.

The first fragment shows anonymous DDL. The second illustrates a verified effective name or an anonymous stored clause. Example names are illustrative. The two histories need not produce identical catalog output on this engine. [Vendor reference](https://www.cockroachlabs.com/docs/stable/show-constraints)

**Vendor input or inspection**

```sql
-- Alternative histories in separate schemas
CREATE TABLE t(a int, b int, UNIQUE(a,b));
CREATE TABLE t(a int, b int, CONSTRAINT uq_ab UNIQUE(a,b));
SHOW CONSTRAINTS FROM t;
```

**Current DBAPI 0.1**

```yaml
tables:
  t:
    constraints:
      unique:
        a_b:
          - a
          - b
```

**Handling and limits**

Compare the reported constraint and column order with the migration. Keep a backing index distinct from an independently declared constraint. Keep physical names for snapshots and source anonymity for DDL. If a physical name is a_b, write a_b: {name: a_b, fields: [a, b]} to disambiguate it.

**With confirmed evidence**

```yaml
tables:
  t:
    constraints:
      unique:
        uq_ab:
          - a
          - b
```

**Acceptance test**

Compare anonymous and named inputs where supported. Verify the snapshot can address the physical rule and that unknown provenance alone never causes a DROP.

<a id="case-03"></a>

### 03 · DuckDB · G05

**Was the unique constraint named explicitly?**\
`tables.*.constraints.unique.* [G05]`

**Not fit** · DDL and catalog fixtures. Synthetic constraint labels lose authored names and can collide. Matching source DDL verifies origin. Conflicting evidence blocks reconciliation.

The first fragment shows anonymous DDL. The second illustrates a verified effective name or an anonymous stored clause. Example names are illustrative. The two histories need not produce identical catalog output on this engine. [Vendor reference](https://www.duckdb.org/docs/current/sql/meta/duckdb_table_functions)

**Vendor input or inspection**

```sql
-- Alternative histories in separate schemas
CREATE TABLE t(a int, b int, UNIQUE(a,b));
CREATE TABLE t(a int, b int, CONSTRAINT uq_ab UNIQUE(a,b));
SELECT constraint_name, constraint_column_names
FROM duckdb_constraints() WHERE table_name = 't' AND constraint_type = 'UNIQUE';
```

**Current DBAPI 0.1**

```yaml
tables:
  t:
    constraints:
      unique:
        a_b:
          - a
          - b
```

**Handling and limits**

Capture the reported column list. Check the target release for name preservation before promising a named round trip. Keep physical names for snapshots and source anonymity for DDL. If a physical name is a_b, write a_b: {name: a_b, fields: [a, b]} to disambiguate it.

**With confirmed evidence**

```yaml
tables:
  t:
    constraints:
      unique:
        uq_ab:
          - a
          - b
```

**Acceptance test**

Compare anonymous and named inputs where supported. Verify the snapshot can address the physical rule and that unknown provenance alone never causes a DROP.

<a id="case-04"></a>

### 04 · H2 · G05

**Was the unique constraint named explicitly?**\
`tables.*.constraints.unique.* [G05]`

**Not fit** · DDL and catalog fixtures. A physical identifier alone cannot establish source authorship. Matching source DDL verifies origin. Conflicting evidence blocks reconciliation.

The first fragment shows anonymous DDL. The second illustrates a verified effective name or an anonymous stored clause. Example names are illustrative. The two histories need not produce identical catalog output on this engine. [Vendor reference](https://h2database.com/html/systemtables.html)

**Vendor input or inspection**

```sql
-- Alternative histories in separate schemas
CREATE TABLE t(a int, b int, UNIQUE(a,b));
CREATE TABLE t(a int, b int, CONSTRAINT uq_ab UNIQUE(a,b));
SELECT constraint_name FROM information_schema.table_constraints
WHERE table_name = 'T' AND constraint_type = 'UNIQUE';
```

**Current DBAPI 0.1**

```yaml
tables:
  T:
    constraints:
      unique:
        A_B:
          - A
          - B
```

**Handling and limits**

Join KEY_COLUMN_USAGE by catalog, schema and constraint and order by ordinal position. Preserve identifier case for the active compatibility mode. Keep physical names for snapshots and source anonymity for DDL. If a physical name is a_b, write a_b: {name: a_b, fields: [a, b]} to disambiguate it.

**With confirmed evidence**

```yaml
tables:
  T:
    constraints:
      unique:
        UQ_AB:
          - A
          - B
```

**Acceptance test**

Compare anonymous and named inputs where supported. Verify the snapshot can address the physical rule and that unknown provenance alone never causes a DROP.

<a id="case-05"></a>

### 05 · IBM Db2 LUW · G05

**Was the unique constraint named explicitly?**\
`tables.*.constraints.unique.* [G05]`

**Not fit** · DDL and catalog fixtures. A physical identifier alone cannot establish source authorship. Matching source DDL verifies origin. Conflicting evidence blocks reconciliation.

The first fragment shows anonymous DDL. The second illustrates a verified effective name or an anonymous stored clause. Example names are illustrative. The two histories need not produce identical catalog output on this engine. [Vendor reference](https://www.ibm.com/docs/en/db2/11.5.x?topic=views-syscatkeycoluse)

**Vendor input or inspection**

```sql
-- Alternative histories in separate schemas
CREATE TABLE t(a int, b int, UNIQUE(a,b));
CREATE TABLE t(a int, b int, CONSTRAINT uq_ab UNIQUE(a,b));
SELECT constname, colname, colseq FROM syscat.keycoluse
WHERE tabschema = CURRENT SCHEMA AND tabname = 'T' ORDER BY constname, colseq;
```

**Current DBAPI 0.1**

```yaml
tables:
  T:
    constraints:
      unique:
        A_B:
          - A
          - B
```

**Handling and limits**

Identify unique constraints via SYSCAT.TABCONST. Read COLSEQ before deriving field lists. Check any available name-origin indicator against source DDL. Keep physical names for snapshots and source anonymity for DDL. If a physical name is a_b, write a_b: {name: a_b, fields: [a, b]} to disambiguate it.

**With confirmed evidence**

```yaml
tables:
  T:
    constraints:
      unique:
        UQ_AB:
          - A
          - B
```

**Acceptance test**

Compare anonymous and named inputs where supported. Verify the snapshot can address the physical rule and that unknown provenance alone never causes a DROP.

<a id="case-06"></a>

### 06 · MariaDB · G05

**Was the unique constraint named explicitly?**\
`tables.*.constraints.unique.* [G05]`

**Not fit** · DDL and catalog fixtures. A physical identifier alone cannot establish source authorship. Matching source DDL verifies origin. Conflicting evidence blocks reconciliation.

The first fragment shows anonymous DDL. The second illustrates a verified effective name or an anonymous stored clause. Example names are illustrative. The two histories need not produce identical catalog output on this engine. [Vendor reference](https://mariadb.com/docs/server/reference/sql-statements/administrative-sql-statements/show/show-create-table)

**Vendor input or inspection**

```sql
-- Alternative histories in separate schemas
CREATE TABLE t(a int, b int, UNIQUE(a,b));
CREATE TABLE t(a int, b int, CONSTRAINT a UNIQUE(a,b));
SHOW CREATE TABLE t;
SHOW INDEX FROM t;
```

**Current DBAPI 0.1**

```yaml
tables:
  t:
    constraints:
      unique:
        a_b:
          - a
          - b
```

**Handling and limits**

Compare effective unique keys with authored DDL. Use Seq_in_index and avoid exposing the same rule twice via index metadata. Keep physical names for snapshots and source anonymity for DDL. If a physical name is a_b, write a_b: {name: a_b, fields: [a, b]} to disambiguate it.

**With confirmed evidence**

```yaml
tables:
  t:
    constraints:
      unique:
        a:
          - a
          - b
```

**Acceptance test**

Compare anonymous and named inputs where supported. Verify the snapshot can address the physical rule and that unknown provenance alone never causes a DROP.

<a id="case-07"></a>

### 07 · Microsoft Access · G05

**Was the unique constraint named explicitly?**\
`tables.*.constraints.unique.* [G05]`

**Not fit** · DDL and catalog fixtures. Named SQL is supported. A catalog name alone does not establish its provenance. Matching source DDL verifies origin. Conflicting evidence blocks reconciliation.

A named clause already supplies the identity. The generic anonymous SQL case needs a dialect-specific applicability check. [Vendor reference](https://learn.microsoft.com/en-us/office/client-developer/access/desktop-database-reference/constraint-clause-microsoft-access-sql)

**Vendor input or inspection**

```sql
CREATE TABLE t(a LONG, b LONG, CONSTRAINT uq_ab UNIQUE(a,b));
-- Compare the original CONSTRAINT clause with the DAO Index.Name and Fields collection.
```

**Current DBAPI 0.1**

```yaml
tables:
  t:
    constraints:
      unique:
        uq_ab:
          - a
          - b
```

**Handling and limits**

Access SQL uses named composite CONSTRAINT clauses. Import those identifiers directly. Test unnamed metadata only if the specific driver actually returns it. Recheck applicability. Keep physical names for snapshots and source anonymity for DDL. If a physical name is a_b, write a_b: {name: a_b, fields: [a, b]} to disambiguate it.

**With confirmed evidence**

```yaml
tables:
  t:
    constraints:
      unique:
        uq_ab:
          - a
          - b
```

**Acceptance test**

Compare anonymous and named inputs where supported. Verify the snapshot can address the physical rule and that unknown provenance alone never causes a DROP.

<a id="case-08"></a>

### 08 · Microsoft SQL Server · G05

**Was the unique constraint named explicitly?**\
`tables.*.constraints.unique.* [G05]`

**Fit native** · Native metadata fixture. Catalog origin is explicit in is_system_named. Matching source DDL verifies origin. Conflicting evidence blocks reconciliation.

The first fragment shows anonymous DDL. The second illustrates a verified effective name or an anonymous stored clause. Example names are illustrative. The two histories need not produce identical catalog output on this engine. [Vendor reference](https://learn.microsoft.com/en-us/sql/relational-databases/system-catalog-views/sys-key-constraints-transact-sql)

**Vendor input or inspection**

```sql
-- Alternative histories in separate schemas
CREATE TABLE t(a int, b int, UNIQUE(a,b));
CREATE TABLE t(a int, b int, CONSTRAINT uq_ab UNIQUE(a,b));
SELECT name, is_system_named FROM sys.key_constraints
WHERE parent_object_id = OBJECT_ID(N'dbo.t') AND type = 'UQ';
```

**Current DBAPI 0.1**

```yaml
tables:
  t:
    constraints:
      unique:
        a_b:
          - a
          - b
```

**Handling and limits**

Use is_system_named (1 for system-generated, 0 for user-provided). Preserve the effective name in snapshot mode. Retest both origins with sufficient permissions. Keep physical names for snapshots and source anonymity for DDL. If a physical name is a_b, write a_b: {name: a_b, fields: [a, b]} to disambiguate it.

**With confirmed evidence**

```yaml
tables:
  t:
    constraints:
      unique:
        uq_ab:
          - a
          - b
```

**Acceptance test**

Compare anonymous and named inputs where supported. Verify the snapshot can address the physical rule and that unknown provenance alone never causes a DROP.

<a id="case-09"></a>

### 09 · MySQL 8.4 · G05

**Was the unique constraint named explicitly?**\
`tables.*.constraints.unique.* [G05]`

**Not fit** · DDL and catalog fixtures. A physical identifier alone cannot establish source authorship. Matching source DDL verifies origin. Conflicting evidence blocks reconciliation.

The first fragment shows anonymous DDL. The second illustrates a verified effective name or an anonymous stored clause. Example names are illustrative. The two histories need not produce identical catalog output on this engine. [Vendor reference](https://dev.mysql.com/doc/refman/8.4/en/create-table.html)

**Vendor input or inspection**

```sql
-- Alternative histories in separate schemas
CREATE TABLE t(a int, b int, UNIQUE(a,b));
CREATE TABLE t(a int, b int, CONSTRAINT a UNIQUE(a,b));
SHOW CREATE TABLE t;
SHOW INDEX FROM t;
```

**Current DBAPI 0.1**

```yaml
tables:
  t:
    constraints:
      unique:
        a_b:
          - a
          - b
```

**Handling and limits**

Recover the effective unique index name and Seq_in_index. Reconcile with migration syntax before asserting that the author supplied a name. Keep physical names for snapshots and source anonymity for DDL. If a physical name is a_b, write a_b: {name: a_b, fields: [a, b]} to disambiguate it.

**With confirmed evidence**

```yaml
tables:
  t:
    constraints:
      unique:
        a:
          - a
          - b
```

**Acceptance test**

Compare anonymous and named inputs where supported. Verify the snapshot can address the physical rule and that unknown provenance alone never causes a DROP.

<a id="case-10"></a>

### 10 · Oracle Database 21c · G05

**Was the unique constraint named explicitly?**\
`tables.*.constraints.unique.* [G05]`

**Fit native** · Native metadata fixture. Catalog origin is explicit in GENERATED. Matching source DDL verifies origin. Conflicting evidence blocks reconciliation.

The first fragment shows anonymous DDL. The second illustrates a verified effective name or an anonymous stored clause. Example names are illustrative. The two histories need not produce identical catalog output on this engine. [Vendor reference](https://docs.oracle.com/en/database/oracle/oracle-database/21/refrn/ALL_CONSTRAINTS.html)

**Vendor input or inspection**

```sql
-- Alternative histories in separate schemas
CREATE TABLE t(a int, b int, UNIQUE(a,b));
CREATE TABLE t(a int, b int, CONSTRAINT uq_ab UNIQUE(a,b));
SELECT constraint_name, generated FROM user_constraints
WHERE table_name = 'T' AND constraint_type = 'U';
```

**Current DBAPI 0.1**

```yaml
tables:
  T:
    constraints:
      unique:
        A_B:
          - A
          - B
```

**Handling and limits**

Read GENERATED (USER NAME or GENERATED NAME). Use USER_CONS_COLUMNS.POSITION for field order. Retest both origins. Keep physical names for snapshots and source anonymity for DDL. If a physical name is a_b, write a_b: {name: a_b, fields: [a, b]} to disambiguate it.

**With confirmed evidence**

```yaml
tables:
  T:
    constraints:
      unique:
        UQ_AB:
          - A
          - B
```

**Acceptance test**

Compare anonymous and named inputs where supported. Verify the snapshot can address the physical rule and that unknown provenance alone never causes a DROP.

<a id="case-11"></a>

### 11 · PostgreSQL 17 · G05

**Was the unique constraint named explicitly?**\
`tables.*.constraints.unique.* [G05]`

**Not fit** · DDL and catalog fixtures. A physical identifier alone cannot establish source authorship. Matching source DDL verifies origin. Conflicting evidence blocks reconciliation.

The first fragment shows anonymous DDL. The second illustrates a verified effective name or an anonymous stored clause. Example names are illustrative. The two histories need not produce identical catalog output on this engine. [Vendor reference](https://www.postgresql.org/docs/17/catalog-pg-constraint.html)

**Vendor input or inspection**

```sql
-- Alternative histories in separate schemas
CREATE TABLE t(a int, b int, UNIQUE(a,b));
CREATE TABLE t(a int, b int, CONSTRAINT t_a_b_key UNIQUE(a,b));
SELECT conname, pg_get_constraintdef(oid)
FROM pg_constraint WHERE conrelid = 't'::regclass AND contype = 'u';
```

**Current DBAPI 0.1**

```yaml
tables:
  t:
    constraints:
      unique:
        a_b:
          - a
          - b
```

**Handling and limits**

Preserve conname for the snapshot. A matching spelling is compatible with two histories. Compare original DDL before claiming authorship. Keep physical names for snapshots and source anonymity for DDL. If a physical name is a_b, write a_b: {name: a_b, fields: [a, b]} to disambiguate it.

**With confirmed evidence**

```yaml
tables:
  t:
    constraints:
      unique:
        t_a_b_key:
          - a
          - b
```

**Acceptance test**

Compare anonymous and named inputs where supported. Verify the snapshot can address the physical rule and that unknown provenance alone never causes a DROP.

<a id="case-12"></a>

### 12 · Snowflake · G05

**Was the unique constraint named explicitly?**\
`tables.*.constraints.unique.* [G05]`

**Not fit** · DDL and catalog fixtures. A physical identifier alone cannot establish source authorship. Matching source DDL verifies origin. Conflicting evidence blocks reconciliation.

The first fragment shows anonymous DDL. The second illustrates a verified effective name or an anonymous stored clause. Example names are illustrative. The two histories need not produce identical catalog output on this engine. [Vendor reference](https://docs.snowflake.com/en/sql-reference/constraints-overview)

**Vendor input or inspection**

```sql
-- Alternative histories in separate schemas
CREATE TABLE t(a int, b int, UNIQUE(a,b));
CREATE TABLE t(a int, b int, CONSTRAINT uq_ab UNIQUE(a,b));
SHOW UNIQUE KEYS IN TABLE t;
```

**Current DBAPI 0.1**

```yaml
tables:
  T:
    constraints:
      unique:
        A_B:
          - A
          - B
```

**Handling and limits**

Keep the effective constraint and key sequence. Compare the source before claiming authorship. Standard tables and hybrid tables have different enforcement semantics. Keep physical names for snapshots and source anonymity for DDL. If a physical name is a_b, write a_b: {name: a_b, fields: [a, b]} to disambiguate it.

**With confirmed evidence**

```yaml
tables:
  T:
    constraints:
      unique:
        UQ_AB:
          - A
          - B
```

**Acceptance test**

Compare anonymous and named inputs where supported. Verify the snapshot can address the physical rule and that unknown provenance alone never causes a DROP.

<a id="case-13"></a>

### 13 · SQLite · G05

**Was the unique constraint named explicitly?**\
`tables.*.constraints.unique.* [G05]`

**Fit native** · SQLite in memory. Stored table SQL distinguishes a named constraint from an internal index. Matching source DDL verifies origin. Conflicting evidence blocks reconciliation.

The first fragment shows anonymous DDL. The second illustrates a verified effective name or an anonymous stored clause. Example names are illustrative. The two histories need not produce identical catalog output on this engine. [Vendor reference](https://www.sqlite.org/schematab.html)

**Vendor input or inspection**

```sql
-- Alternative histories in separate schemas
CREATE TABLE t(a int, b int, UNIQUE(a,b));
CREATE TABLE t(a int, b int, CONSTRAINT uq_ab UNIQUE(a,b));
SELECT sql FROM sqlite_schema WHERE type = 'table' AND name = 't';
PRAGMA index_list('t');
```

**Current DBAPI 0.1**

```yaml
tables:
  t:
    constraints:
      unique:
        a_b:
          - a
          - b
```

**Handling and limits**

Parse the stored table definition where available. A sqlite_autoindex name belongs to an index. Never promote it to a constraint name. Recheck this case with stored SQL. Keep physical names for snapshots and source anonymity for DDL. If a physical name is a_b, write a_b: {name: a_b, fields: [a, b]} to disambiguate it.

**With confirmed evidence**

```yaml
tables:
  t:
    constraints:
      unique:
        a_b:
          - a
          - b
```

**Acceptance test**

Compare anonymous and named inputs where supported. Verify the snapshot can address the physical rule and that unknown provenance alone never causes a DROP.

<a id="case-14"></a>

### 14 · Supabase · G05

**Was the unique constraint named explicitly?**\
`tables.*.constraints.unique.* [G05]`

**Not fit** · DDL and catalog fixtures. A physical identifier alone cannot establish source authorship. Matching source DDL verifies origin. Conflicting evidence blocks reconciliation.

The first fragment shows anonymous DDL. The second illustrates a verified effective name or an anonymous stored clause. Example names are illustrative. The two histories need not produce identical catalog output on this engine. [Vendor reference](https://supabase.com/docs/guides/database/overview)

**Vendor input or inspection**

```sql
-- Alternative histories in separate schemas
CREATE TABLE t(a int, b int, UNIQUE(a,b));
CREATE TABLE t(a int, b int, CONSTRAINT t_a_b_key UNIQUE(a,b));
SELECT conname, pg_get_constraintdef(oid)
FROM pg_constraint WHERE conrelid = 't'::regclass AND contype = 'u';
```

**Current DBAPI 0.1**

```yaml
tables:
  t:
    constraints:
      unique:
        a_b:
          - a
          - b
```

**Handling and limits**

Preserve conname for the snapshot. A matching spelling is compatible with two histories. Compare original DDL before claiming authorship. Inspect the intended project and schema with sufficient catalog visibility. Keep physical names for snapshots and source anonymity for DDL. If a physical name is a_b, write a_b: {name: a_b, fields: [a, b]} to disambiguate it.

**With confirmed evidence**

```yaml
tables:
  t:
    constraints:
      unique:
        t_a_b_key:
          - a
          - b
```

**Acceptance test**

Compare anonymous and named inputs where supported. Verify the snapshot can address the physical rule and that unknown provenance alone never causes a DROP.

<a id="case-15"></a>

### 15 · TimescaleDB · G05

**Was the unique constraint named explicitly?**\
`tables.*.constraints.unique.* [G05]`

**Not fit** · DDL and catalog fixtures. A physical identifier alone cannot establish source authorship. Matching source DDL verifies origin. Conflicting evidence blocks reconciliation.

The first fragment shows anonymous DDL. The second illustrates a verified effective name or an anonymous stored clause. Example names are illustrative. The two histories need not produce identical catalog output on this engine. [Vendor reference](https://www.postgresql.org/docs/17/catalog-pg-constraint.html)

**Vendor input or inspection**

```sql
-- Alternative histories in separate schemas
CREATE TABLE t(a int, b int, UNIQUE(a,b));
CREATE TABLE t(a int, b int, CONSTRAINT t_a_b_key UNIQUE(a,b));
SELECT conname, pg_get_constraintdef(oid)
FROM pg_constraint WHERE conrelid = 't'::regclass AND contype = 'u';
```

**Current DBAPI 0.1**

```yaml
tables:
  t:
    constraints:
      unique:
        a_b:
          - a
          - b
```

**Handling and limits**

Preserve conname for the snapshot. A matching spelling is compatible with two histories. Compare original DDL before claiming authorship. Use an ordinary PostgreSQL table for this test. Check hypertable partition requirements separately. Keep physical names for snapshots and source anonymity for DDL. If a physical name is a_b, write a_b: {name: a_b, fields: [a, b]} to disambiguate it.

**With confirmed evidence**

```yaml
tables:
  t:
    constraints:
      unique:
        t_a_b_key:
          - a
          - b
```

**Acceptance test**

Compare anonymous and named inputs where supported. Verify the snapshot can address the physical rule and that unknown provenance alone never causes a DROP.

<a id="case-16"></a>

### 16 · PostgreSQL 17 · G09

**Which parent columns does the foreign key reference?**\
`tables.*.properties.*.foreignKeys.*.references [G09]`

**Not fit** · PGlite. The original child fragment lacks the parent primary key. A parent from the same revision resolves ordered pairs. Incorrect revision or arity is rejected.

The reference is implicit. This draft cannot resolve on its own. The physical column order b, a differs from the primary key order a, b. [Vendor reference](https://www.postgresql.org/docs/17/catalog-pg-constraint.html)

**Vendor input or inspection**

```sql
-- Child migration only. Parent exists in a different input.
CREATE TABLE child (x int, y int,
  FOREIGN KEY (x,y) REFERENCES parent);
SELECT conrelid::regclass, conkey, confrelid::regclass, confkey
FROM pg_constraint WHERE conrelid = 'child'::regclass AND contype = 'f';
-- Same-revision parent DDL supplied separately
-- CREATE TABLE parent(b int NOT NULL, a int NOT NULL, PRIMARY KEY(a,b));
```

**Current DBAPI 0.1**

```yaml
tables:
  child:
    properties:
      x:
        type: int
        nullable: true
        foreignKeys:
          parent:
            fields:
              - x
              - y
            references: "#/tables/parent"
      y:
        type: int
        nullable: true
    propertyOrder:
      - x
      - y
```

**Handling and limits**

Compose the parent at the same revision. For a snapshot, pair conkey with confkey by ordinal and resolve column numbers against their own relations. Preserve a known implicit reference from DDL. Keep the pointer. Display x → a and y → b as resolved facts. Stop verified generation if the parent is missing or arity differs.

**With confirmed evidence**

```yaml
tables:
  parent:
    properties:
      b: int
      a: int
    propertyOrder:
      - b
      - a
    constraints:
      primaryKey:
        - a
        - b
  child:
    properties:
      x:
        type: int
        nullable: true
        foreignKeys:
          parent:
            fields:
              - x
              - y
            references: "#/tables/parent"
      y:
        type: int
        nullable: true
    propertyOrder:
      - x
      - y
```

**Acceptance test**

Reverse only the parent primary key and expect x → b, y → a. Test a missing parent and a single-column primary key as failures.

<a id="case-17"></a>

### 17 · SQLite · G09

**Which parent columns does the foreign key reference?**\
`tables.*.properties.*.foreignKeys.*.references [G09]`

**Not fit** · SQLite in memory. The original child fragment lacks the parent primary key. A parent from the same revision resolves ordered pairs. Incorrect revision or arity is rejected.

The reference is implicit. This draft cannot resolve on its own. The physical column order b, a differs from the primary key order a, b. [Vendor reference](https://www.sqlite.org/foreignkeys.html)

**Vendor input or inspection**

```sql
-- Child migration only. Parent exists in a different input.
CREATE TABLE child (x int, y int,
  FOREIGN KEY (x,y) REFERENCES parent);
PRAGMA foreign_key_list('child');
PRAGMA table_info('parent');
-- Same-revision parent DDL supplied separately
-- CREATE TABLE parent(b int NOT NULL, a int NOT NULL, PRIMARY KEY(a,b));
```

**Current DBAPI 0.1**

```yaml
tables:
  child:
    properties:
      x:
        type: int
        nullable: true
        foreignKeys:
          parent:
            fields:
              - x
              - y
            references: "#/tables/parent"
      y:
        type: int
        nullable: true
    propertyOrder:
      - x
      - y
```

**Handling and limits**

Compose the parent at the same revision. Use the parent pk ordinals, not cid. An omitted target list may give null target names in foreign_key_list. Keep the pointer. Display x → a and y → b as resolved facts. Stop verified generation if the parent is missing or arity differs.

**With confirmed evidence**

```yaml
tables:
  parent:
    properties:
      b: int
      a: int
    propertyOrder:
      - b
      - a
    constraints:
      primaryKey:
        - a
        - b
  child:
    properties:
      x:
        type: int
        nullable: true
        foreignKeys:
          parent:
            fields:
              - x
              - y
            references: "#/tables/parent"
      y:
        type: int
        nullable: true
    propertyOrder:
      - x
      - y
```

**Acceptance test**

Reverse only the parent primary key and expect x → b, y → a. Test a missing parent and a single-column primary key as failures.

<a id="case-18"></a>

### 18 · Supabase · G09

**Which parent columns does the foreign key reference?**\
`tables.*.properties.*.foreignKeys.*.references [G09]`

**Not fit** · PostgreSQL profile fixture. The original child fragment lacks the parent primary key. A parent from the same revision resolves ordered pairs. Incorrect revision or arity is rejected.

The reference is implicit. This draft cannot resolve on its own. The physical column order b, a differs from the primary key order a, b. [Vendor reference](https://www.postgresql.org/docs/17/catalog-pg-constraint.html)

**Vendor input or inspection**

```sql
-- Child migration only. Parent exists in a different input.
CREATE TABLE child (x int, y int,
  FOREIGN KEY (x,y) REFERENCES parent);
SELECT conrelid::regclass, conkey, confrelid::regclass, confkey
FROM pg_constraint WHERE conrelid = 'child'::regclass AND contype = 'f';
-- Same-revision parent DDL supplied separately
-- CREATE TABLE parent(b int NOT NULL, a int NOT NULL, PRIMARY KEY(a,b));
```

**Current DBAPI 0.1**

```yaml
tables:
  child:
    properties:
      x:
        type: int
        nullable: true
        foreignKeys:
          parent:
            fields:
              - x
              - y
            references: "#/tables/parent"
      y:
        type: int
        nullable: true
    propertyOrder:
      - x
      - y
```

**Handling and limits**

Compose the parent at the same revision. For a snapshot, pair conkey with confkey by ordinal and resolve column numbers against their own relations. Preserve a known implicit reference from DDL. Keep the pointer. Display x → a and y → b as resolved facts. Stop verified generation if the parent is missing or arity differs.

**With confirmed evidence**

```yaml
tables:
  parent:
    properties:
      b: int
      a: int
    propertyOrder:
      - b
      - a
    constraints:
      primaryKey:
        - a
        - b
  child:
    properties:
      x:
        type: int
        nullable: true
        foreignKeys:
          parent:
            fields:
              - x
              - y
            references: "#/tables/parent"
      y:
        type: int
        nullable: true
    propertyOrder:
      - x
      - y
```

**Acceptance test**

Reverse only the parent primary key and expect x → b, y → a. Test a missing parent and a single-column primary key as failures.

<a id="case-19"></a>

### 19 · TimescaleDB · G09

**Which parent columns does the foreign key reference?**\
`tables.*.properties.*.foreignKeys.*.references [G09]`

**Not fit** · PostgreSQL profile fixture. The original child fragment lacks the parent primary key. A parent from the same revision resolves ordered pairs. Incorrect revision or arity is rejected.

The reference is implicit. This draft cannot resolve on its own. The physical column order b, a differs from the primary key order a, b. [Vendor reference](https://www.postgresql.org/docs/17/catalog-pg-constraint.html)

**Vendor input or inspection**

```sql
-- Child migration only. Parent exists in a different input.
CREATE TABLE child (x int, y int,
  FOREIGN KEY (x,y) REFERENCES parent);
SELECT conrelid::regclass, conkey, confrelid::regclass, confkey
FROM pg_constraint WHERE conrelid = 'child'::regclass AND contype = 'f';
-- Same-revision parent DDL supplied separately
-- CREATE TABLE parent(b int NOT NULL, a int NOT NULL, PRIMARY KEY(a,b));
```

**Current DBAPI 0.1**

```yaml
tables:
  child:
    properties:
      x:
        type: int
        nullable: true
        foreignKeys:
          parent:
            fields:
              - x
              - y
            references: "#/tables/parent"
      y:
        type: int
        nullable: true
    propertyOrder:
      - x
      - y
```

**Handling and limits**

Compose the parent at the same revision. For a snapshot, pair conkey with confkey by ordinal and resolve column numbers against their own relations. Preserve a known implicit reference from DDL. Keep the pointer. Display x → a and y → b as resolved facts. Stop verified generation if the parent is missing or arity differs.

**With confirmed evidence**

```yaml
tables:
  parent:
    properties:
      b: int
      a: int
    propertyOrder:
      - b
      - a
    constraints:
      primaryKey:
        - a
        - b
  child:
    properties:
      x:
        type: int
        nullable: true
        foreignKeys:
          parent:
            fields:
              - x
              - y
            references: "#/tables/parent"
      y:
        type: int
        nullable: true
    propertyOrder:
      - x
      - y
```

**Acceptance test**

Reverse only the parent primary key and expect x → b, y → a. Test a missing parent and a single-column primary key as failures.

<a id="case-20"></a>

### 20 · Amazon Redshift · G10

**Which tuple gets the unsuffixed key?**\
`tables.*.constraints.unique.* [G10]`

**Fit native** · DDL and catalog fixtures. Stable keys across reordered tuples, reserved names, repeated members and prior assignments. No additional evidence needed for deterministic allocation.

Both ordered lists join to a_b_c. The current rule already resolves this collision. Assigning suffixes by discovery order would swap identities. [Vendor reference](https://docs.aws.amazon.com/redshift/latest/dg/r_CREATE_TABLE_NEW.html)

**Vendor input or inspection**

```sql
CREATE TABLE t(a_b int, c int, a int, b_c int, UNIQUE(a_b,c), UNIQUE(a,b_c));
SHOW TABLE t;
-- Second fixture adds this table constraint inside CREATE TABLE
-- CONSTRAINT a_b_c UNIQUE(a,c)
```

**Current DBAPI 0.1**

```yaml
tables:
  t:
    constraints:
      unique:
        a_b_c:
          - a
          - b_c
        a_b_c~2:
          - a_b
          - c
```

**Handling and limits**

Reserve physical names, reuse valid reviewed assignments, then sort remaining tuples by Unicode code point and normalized options. Allocate the first available suffix. Never sort the columns inside a tuple. The second example adds an independent physical constraint reserving a_b_c.

**Second fixture or named control**

```yaml
tables:
  t:
    constraints:
      unique:
        a_b_c:
          - a
          - c
        a_b_c~2:
          - a
          - b_c
        a_b_c~3:
          - a_b
          - c
```

**Acceptance test**

Reverse declaration order, retain both tuples and verify stable pointers. In JSON Pointer a literal ~2 suffix becomes ~02. Preserve physical names when they are known.

<a id="case-21"></a>

### 21 · CockroachDB · G10

**Which tuple gets the unsuffixed key?**\
`tables.*.constraints.unique.* [G10]`

**Fit native** · DDL and catalog fixtures. Stable keys across reordered tuples, reserved names, repeated members and prior assignments. No additional evidence needed for deterministic allocation.

Both ordered lists join to a_b_c. The current rule already resolves this collision. Assigning suffixes by discovery order would swap identities. [Vendor reference](https://www.cockroachlabs.com/docs/stable/show-constraints)

**Vendor input or inspection**

```sql
CREATE TABLE t(a_b int, c int, a int, b_c int, UNIQUE(a_b,c), UNIQUE(a,b_c));
SHOW CONSTRAINTS FROM t;
-- Second fixture adds this table constraint inside CREATE TABLE
-- CONSTRAINT a_b_c UNIQUE(a,c)
```

**Current DBAPI 0.1**

```yaml
tables:
  t:
    constraints:
      unique:
        a_b_c:
          - a
          - b_c
        a_b_c~2:
          - a_b
          - c
```

**Handling and limits**

Reserve physical names, reuse valid reviewed assignments, then sort remaining tuples by Unicode code point and normalized options. Allocate the first available suffix. Never sort the columns inside a tuple. The second example adds an independent physical constraint reserving a_b_c.

**Second fixture or named control**

```yaml
tables:
  t:
    constraints:
      unique:
        a_b_c:
          - a
          - c
        a_b_c~2:
          - a
          - b_c
        a_b_c~3:
          - a_b
          - c
```

**Acceptance test**

Reverse declaration order, retain both tuples and verify stable pointers. In JSON Pointer a literal ~2 suffix becomes ~02. Preserve physical names when they are known.

<a id="case-22"></a>

### 22 · DuckDB · G10

**Which tuple gets the unsuffixed key?**\
`tables.*.constraints.unique.* [G10]`

**Fit native** · DDL and catalog fixtures. Stable keys across reordered tuples, reserved names, repeated members and prior assignments. No additional evidence needed for deterministic allocation.

Both ordered lists join to a_b_c. The current rule already resolves this collision. Assigning suffixes by discovery order would swap identities. [Vendor reference](https://www.duckdb.org/docs/current/sql/meta/duckdb_table_functions)

**Vendor input or inspection**

```sql
CREATE TABLE t(a_b int, c int, a int, b_c int, UNIQUE(a_b,c), UNIQUE(a,b_c));
SELECT constraint_name, constraint_column_names
FROM duckdb_constraints() WHERE table_name = 't' AND constraint_type = 'UNIQUE';
-- Second fixture adds this table constraint inside CREATE TABLE
-- CONSTRAINT a_b_c UNIQUE(a,c)
```

**Current DBAPI 0.1**

```yaml
tables:
  t:
    constraints:
      unique:
        a_b_c:
          - a
          - b_c
        a_b_c~2:
          - a_b
          - c
```

**Handling and limits**

Reserve physical names, reuse valid reviewed assignments, then sort remaining tuples by Unicode code point and normalized options. Allocate the first available suffix. Never sort the columns inside a tuple. The second example adds an independent physical constraint reserving a_b_c.

**Second fixture or named control**

```yaml
tables:
  t:
    constraints:
      unique:
        a_b_c:
          - a
          - c
        a_b_c~2:
          - a
          - b_c
        a_b_c~3:
          - a_b
          - c
```

**Acceptance test**

Reverse declaration order, retain both tuples and verify stable pointers. In JSON Pointer a literal ~2 suffix becomes ~02. Preserve physical names when they are known.

<a id="case-23"></a>

### 23 · H2 · G10

**Which tuple gets the unsuffixed key?**\
`tables.*.constraints.unique.* [G10]`

**Fit native** · DDL and catalog fixtures. Stable keys across reordered tuples, reserved names, repeated members and prior assignments. No additional evidence needed for deterministic allocation.

Both ordered lists join to a_b_c. The current rule already resolves this collision. Assigning suffixes by discovery order would swap identities. [Vendor reference](https://h2database.com/html/systemtables.html)

**Vendor input or inspection**

```sql
CREATE TABLE t(a_b int, c int, a int, b_c int, UNIQUE(a_b,c), UNIQUE(a,b_c));
SELECT constraint_name FROM information_schema.table_constraints
WHERE table_name = 'T' AND constraint_type = 'UNIQUE';
-- Second fixture adds this table constraint inside CREATE TABLE
-- CONSTRAINT a_b_c UNIQUE(a,c)
```

**Current DBAPI 0.1**

```yaml
tables:
  T:
    constraints:
      unique:
        A_B_C:
          - A
          - B_C
        A_B_C~2:
          - A_B
          - C
```

**Handling and limits**

Reserve physical names, reuse valid reviewed assignments, then sort remaining tuples by Unicode code point and normalized options. Allocate the first available suffix. Never sort the columns inside a tuple. The second example adds an independent physical constraint reserving a_b_c.

**Second fixture or named control**

```yaml
tables:
  T:
    constraints:
      unique:
        A_B_C:
          - A
          - C
        A_B_C~2:
          - A
          - B_C
        A_B_C~3:
          - A_B
          - C
```

**Acceptance test**

Reverse declaration order, retain both tuples and verify stable pointers. In JSON Pointer a literal ~2 suffix becomes ~02. Preserve physical names when they are known.

<a id="case-24"></a>

### 24 · IBM Db2 LUW · G10

**Which tuple gets the unsuffixed key?**\
`tables.*.constraints.unique.* [G10]`

**Fit native** · DDL and catalog fixtures. Stable keys across reordered tuples, reserved names, repeated members and prior assignments. No additional evidence needed for deterministic allocation.

Both ordered lists join to a_b_c. The current rule already resolves this collision. Assigning suffixes by discovery order would swap identities. [Vendor reference](https://www.ibm.com/docs/en/db2/11.5.x?topic=views-syscatkeycoluse)

**Vendor input or inspection**

```sql
CREATE TABLE t(a_b int, c int, a int, b_c int, UNIQUE(a_b,c), UNIQUE(a,b_c));
SELECT constname, colname, colseq FROM syscat.keycoluse
WHERE tabschema = CURRENT SCHEMA AND tabname = 'T' ORDER BY constname, colseq;
-- Second fixture adds this table constraint inside CREATE TABLE
-- CONSTRAINT a_b_c UNIQUE(a,c)
```

**Current DBAPI 0.1**

```yaml
tables:
  T:
    constraints:
      unique:
        A_B_C:
          - A
          - B_C
        A_B_C~2:
          - A_B
          - C
```

**Handling and limits**

Reserve physical names, reuse valid reviewed assignments, then sort remaining tuples by Unicode code point and normalized options. Allocate the first available suffix. Never sort the columns inside a tuple. The second example adds an independent physical constraint reserving a_b_c.

**Second fixture or named control**

```yaml
tables:
  T:
    constraints:
      unique:
        A_B_C:
          - A
          - C
        A_B_C~2:
          - A
          - B_C
        A_B_C~3:
          - A_B
          - C
```

**Acceptance test**

Reverse declaration order, retain both tuples and verify stable pointers. In JSON Pointer a literal ~2 suffix becomes ~02. Preserve physical names when they are known.

<a id="case-25"></a>

### 25 · MariaDB · G10

**Which tuple gets the unsuffixed key?**\
`tables.*.constraints.unique.* [G10]`

**Fit native** · DDL and catalog fixtures. Stable keys across reordered tuples, reserved names, repeated members and prior assignments. No additional evidence needed for deterministic allocation.

Both ordered lists join to a_b_c. The current rule already resolves this collision. Assigning suffixes by discovery order would swap identities. [Vendor reference](https://mariadb.com/docs/server/reference/sql-statements/administrative-sql-statements/show/show-create-table)

**Vendor input or inspection**

```sql
CREATE TABLE t(a_b int, c int, a int, b_c int, UNIQUE(a_b,c), UNIQUE(a,b_c));
SHOW CREATE TABLE t;
SHOW INDEX FROM t;
-- Second fixture adds this table constraint inside CREATE TABLE
-- CONSTRAINT a_b_c UNIQUE(a,c)
```

**Current DBAPI 0.1**

```yaml
tables:
  t:
    constraints:
      unique:
        a_b_c:
          - a
          - b_c
        a_b_c~2:
          - a_b
          - c
```

**Handling and limits**

Reserve physical names, reuse valid reviewed assignments, then sort remaining tuples by Unicode code point and normalized options. Allocate the first available suffix. Never sort the columns inside a tuple. The second example adds an independent physical constraint reserving a_b_c.

**Second fixture or named control**

```yaml
tables:
  t:
    constraints:
      unique:
        a_b_c:
          - a
          - c
        a_b_c~2:
          - a
          - b_c
        a_b_c~3:
          - a_b
          - c
```

**Acceptance test**

Reverse declaration order, retain both tuples and verify stable pointers. In JSON Pointer a literal ~2 suffix becomes ~02. Preserve physical names when they are known.

<a id="case-26"></a>

### 26 · Microsoft Access · G10

**Which tuple gets the unsuffixed key?**\
`tables.*.constraints.unique.* [G10]`

**Fit native** · DDL and catalog fixtures. Named DDL control plus synthetic unnamed driver tuples passed the allocator. Anonymous Access DDL is outside this test. No additional evidence needed for deterministic allocation.

Named clauses have distinct keys. Only test collisions if a driver can produce anonymous rules. [Vendor reference](https://learn.microsoft.com/en-us/office/client-developer/access/desktop-database-reference/constraint-clause-microsoft-access-sql)

**Vendor input or inspection**

```sql
CREATE TABLE t(a_b LONG, c LONG, a LONG, b_c LONG,
 CONSTRAINT uq_left UNIQUE(a_b,c), CONSTRAINT uq_right UNIQUE(a,b_c));
-- Compare the original CONSTRAINT clause with the DAO Index.Name and Fields collection.
```

**Current DBAPI 0.1**

```yaml
tables:
  t:
    constraints:
      unique:
        uq_left:
          - a_b
          - c
        uq_right:
          - a
          - b_c
```

**Handling and limits**

Keep the two physical names. Exclude the anonymous-input case only after a provider test confirms it is inapplicable.

**Second fixture or named control**

```yaml
tables:
  t:
    constraints:
      unique:
        uq_left:
          - a_b
          - c
        uq_right:
          - a
          - b_c
```

**Acceptance test**

Reverse declaration order, retain both tuples and verify stable pointers. In JSON Pointer a literal ~2 suffix becomes ~02. Preserve physical names when they are known.

<a id="case-27"></a>

### 27 · Microsoft SQL Server · G10

**Which tuple gets the unsuffixed key?**\
`tables.*.constraints.unique.* [G10]`

**Fit native** · DDL and catalog fixtures. Stable keys across reordered tuples, reserved names, repeated members and prior assignments. No additional evidence needed for deterministic allocation.

Both ordered lists join to a_b_c. The current rule already resolves this collision. Assigning suffixes by discovery order would swap identities. [Vendor reference](https://learn.microsoft.com/en-us/sql/relational-databases/system-catalog-views/sys-key-constraints-transact-sql)

**Vendor input or inspection**

```sql
CREATE TABLE t(a_b int, c int, a int, b_c int, UNIQUE(a_b,c), UNIQUE(a,b_c));
SELECT name, is_system_named FROM sys.key_constraints
WHERE parent_object_id = OBJECT_ID(N'dbo.t') AND type = 'UQ';
-- Second fixture adds this table constraint inside CREATE TABLE
-- CONSTRAINT a_b_c UNIQUE(a,c)
```

**Current DBAPI 0.1**

```yaml
tables:
  t:
    constraints:
      unique:
        a_b_c:
          - a
          - b_c
        a_b_c~2:
          - a_b
          - c
```

**Handling and limits**

Reserve physical names, reuse valid reviewed assignments, then sort remaining tuples by Unicode code point and normalized options. Allocate the first available suffix. Never sort the columns inside a tuple. The second example adds an independent physical constraint reserving a_b_c.

**Second fixture or named control**

```yaml
tables:
  t:
    constraints:
      unique:
        a_b_c:
          - a
          - c
        a_b_c~2:
          - a
          - b_c
        a_b_c~3:
          - a_b
          - c
```

**Acceptance test**

Reverse declaration order, retain both tuples and verify stable pointers. In JSON Pointer a literal ~2 suffix becomes ~02. Preserve physical names when they are known.

<a id="case-28"></a>

### 28 · MySQL 8.4 · G10

**Which tuple gets the unsuffixed key?**\
`tables.*.constraints.unique.* [G10]`

**Fit native** · DDL and catalog fixtures. Stable keys across reordered tuples, reserved names, repeated members and prior assignments. No additional evidence needed for deterministic allocation.

Both ordered lists join to a_b_c. The current rule already resolves this collision. Assigning suffixes by discovery order would swap identities. [Vendor reference](https://dev.mysql.com/doc/refman/8.4/en/create-table.html)

**Vendor input or inspection**

```sql
CREATE TABLE t(a_b int, c int, a int, b_c int, UNIQUE(a_b,c), UNIQUE(a,b_c));
SHOW CREATE TABLE t;
SHOW INDEX FROM t;
-- Second fixture adds this table constraint inside CREATE TABLE
-- CONSTRAINT a_b_c UNIQUE(a,c)
```

**Current DBAPI 0.1**

```yaml
tables:
  t:
    constraints:
      unique:
        a_b_c:
          - a
          - b_c
        a_b_c~2:
          - a_b
          - c
```

**Handling and limits**

Reserve physical names, reuse valid reviewed assignments, then sort remaining tuples by Unicode code point and normalized options. Allocate the first available suffix. Never sort the columns inside a tuple. The second example adds an independent physical constraint reserving a_b_c.

**Second fixture or named control**

```yaml
tables:
  t:
    constraints:
      unique:
        a_b_c:
          - a
          - c
        a_b_c~2:
          - a
          - b_c
        a_b_c~3:
          - a_b
          - c
```

**Acceptance test**

Reverse declaration order, retain both tuples and verify stable pointers. In JSON Pointer a literal ~2 suffix becomes ~02. Preserve physical names when they are known.

<a id="case-29"></a>

### 29 · Oracle Database 21c · G10

**Which tuple gets the unsuffixed key?**\
`tables.*.constraints.unique.* [G10]`

**Fit native** · DDL and catalog fixtures. Stable keys across reordered tuples, reserved names, repeated members and prior assignments. No additional evidence needed for deterministic allocation.

Both ordered lists join to a_b_c. The current rule already resolves this collision. Assigning suffixes by discovery order would swap identities. [Vendor reference](https://docs.oracle.com/en/database/oracle/oracle-database/21/refrn/ALL_CONSTRAINTS.html)

**Vendor input or inspection**

```sql
CREATE TABLE t(a_b int, c int, a int, b_c int, UNIQUE(a_b,c), UNIQUE(a,b_c));
SELECT constraint_name, generated FROM user_constraints
WHERE table_name = 'T' AND constraint_type = 'U';
-- Second fixture adds this table constraint inside CREATE TABLE
-- CONSTRAINT a_b_c UNIQUE(a,c)
```

**Current DBAPI 0.1**

```yaml
tables:
  T:
    constraints:
      unique:
        A_B_C:
          - A
          - B_C
        A_B_C~2:
          - A_B
          - C
```

**Handling and limits**

Reserve physical names, reuse valid reviewed assignments, then sort remaining tuples by Unicode code point and normalized options. Allocate the first available suffix. Never sort the columns inside a tuple. The second example adds an independent physical constraint reserving a_b_c.

**Second fixture or named control**

```yaml
tables:
  T:
    constraints:
      unique:
        A_B_C:
          - A
          - C
        A_B_C~2:
          - A
          - B_C
        A_B_C~3:
          - A_B
          - C
```

**Acceptance test**

Reverse declaration order, retain both tuples and verify stable pointers. In JSON Pointer a literal ~2 suffix becomes ~02. Preserve physical names when they are known.

<a id="case-30"></a>

### 30 · PostgreSQL 17 · G10

**Which tuple gets the unsuffixed key?**\
`tables.*.constraints.unique.* [G10]`

**Fit native** · DDL and catalog fixtures. Stable keys across reordered tuples, reserved names, repeated members and prior assignments. No additional evidence needed for deterministic allocation.

Both ordered lists join to a_b_c. The current rule already resolves this collision. Assigning suffixes by discovery order would swap identities. [Vendor reference](https://www.postgresql.org/docs/17/catalog-pg-constraint.html)

**Vendor input or inspection**

```sql
CREATE TABLE t(a_b int, c int, a int, b_c int, UNIQUE(a_b,c), UNIQUE(a,b_c));
SELECT conname, pg_get_constraintdef(oid)
FROM pg_constraint WHERE conrelid = 't'::regclass AND contype = 'u';
-- Second fixture adds this table constraint inside CREATE TABLE
-- CONSTRAINT a_b_c UNIQUE(a,c)
```

**Current DBAPI 0.1**

```yaml
tables:
  t:
    constraints:
      unique:
        a_b_c:
          - a
          - b_c
        a_b_c~2:
          - a_b
          - c
```

**Handling and limits**

Reserve physical names, reuse valid reviewed assignments, then sort remaining tuples by Unicode code point and normalized options. Allocate the first available suffix. Never sort the columns inside a tuple. The second example adds an independent physical constraint reserving a_b_c.

**Second fixture or named control**

```yaml
tables:
  t:
    constraints:
      unique:
        a_b_c:
          - a
          - c
        a_b_c~2:
          - a
          - b_c
        a_b_c~3:
          - a_b
          - c
```

**Acceptance test**

Reverse declaration order, retain both tuples and verify stable pointers. In JSON Pointer a literal ~2 suffix becomes ~02. Preserve physical names when they are known.

<a id="case-31"></a>

### 31 · Snowflake · G10

**Which tuple gets the unsuffixed key?**\
`tables.*.constraints.unique.* [G10]`

**Fit native** · DDL and catalog fixtures. Stable keys across reordered tuples, reserved names, repeated members and prior assignments. No additional evidence needed for deterministic allocation.

Both ordered lists join to a_b_c. The current rule already resolves this collision. Assigning suffixes by discovery order would swap identities. [Vendor reference](https://docs.snowflake.com/en/sql-reference/constraints-overview)

**Vendor input or inspection**

```sql
CREATE TABLE t(a_b int, c int, a int, b_c int, UNIQUE(a_b,c), UNIQUE(a,b_c));
SHOW UNIQUE KEYS IN TABLE t;
-- Second fixture adds this table constraint inside CREATE TABLE
-- CONSTRAINT a_b_c UNIQUE(a,c)
```

**Current DBAPI 0.1**

```yaml
tables:
  T:
    constraints:
      unique:
        A_B_C:
          - A
          - B_C
        A_B_C~2:
          - A_B
          - C
```

**Handling and limits**

Reserve physical names, reuse valid reviewed assignments, then sort remaining tuples by Unicode code point and normalized options. Allocate the first available suffix. Never sort the columns inside a tuple. The second example adds an independent physical constraint reserving a_b_c.

**Second fixture or named control**

```yaml
tables:
  T:
    constraints:
      unique:
        A_B_C:
          - A
          - C
        A_B_C~2:
          - A
          - B_C
        A_B_C~3:
          - A_B
          - C
```

**Acceptance test**

Reverse declaration order, retain both tuples and verify stable pointers. In JSON Pointer a literal ~2 suffix becomes ~02. Preserve physical names when they are known.

<a id="case-32"></a>

### 32 · SQLite · G10

**Which tuple gets the unsuffixed key?**\
`tables.*.constraints.unique.* [G10]`

**Fit native** · DDL and catalog fixtures. Stable keys across reordered tuples, reserved names, repeated members and prior assignments. No additional evidence needed for deterministic allocation.

Both ordered lists join to a_b_c. The current rule already resolves this collision. Assigning suffixes by discovery order would swap identities. [Vendor reference](https://www.sqlite.org/schematab.html)

**Vendor input or inspection**

```sql
CREATE TABLE t(a_b int, c int, a int, b_c int, UNIQUE(a_b,c), UNIQUE(a,b_c));
SELECT sql FROM sqlite_schema WHERE type = 'table' AND name = 't';
PRAGMA index_list('t');
-- Second fixture adds this table constraint inside CREATE TABLE
-- CONSTRAINT a_b_c UNIQUE(a,c)
```

**Current DBAPI 0.1**

```yaml
tables:
  t:
    constraints:
      unique:
        a_b_c:
          - a
          - b_c
        a_b_c~2:
          - a_b
          - c
```

**Handling and limits**

Reserve physical names, reuse valid reviewed assignments, then sort remaining tuples by Unicode code point and normalized options. Allocate the first available suffix. Never sort the columns inside a tuple. The second example adds an independent physical constraint reserving a_b_c.

**Second fixture or named control**

```yaml
tables:
  t:
    constraints:
      unique:
        a_b_c:
          - a
          - c
        a_b_c~2:
          - a
          - b_c
        a_b_c~3:
          - a_b
          - c
```

**Acceptance test**

Reverse declaration order, retain both tuples and verify stable pointers. In JSON Pointer a literal ~2 suffix becomes ~02. Preserve physical names when they are known.

<a id="case-33"></a>

### 33 · Supabase · G10

**Which tuple gets the unsuffixed key?**\
`tables.*.constraints.unique.* [G10]`

**Fit native** · DDL and catalog fixtures. Stable keys across reordered tuples, reserved names, repeated members and prior assignments. No additional evidence needed for deterministic allocation.

Both ordered lists join to a_b_c. The current rule already resolves this collision. Assigning suffixes by discovery order would swap identities. [Vendor reference](https://supabase.com/docs/guides/database/overview)

**Vendor input or inspection**

```sql
CREATE TABLE t(a_b int, c int, a int, b_c int, UNIQUE(a_b,c), UNIQUE(a,b_c));
SELECT conname, pg_get_constraintdef(oid)
FROM pg_constraint WHERE conrelid = 't'::regclass AND contype = 'u';
-- Second fixture adds this table constraint inside CREATE TABLE
-- CONSTRAINT a_b_c UNIQUE(a,c)
```

**Current DBAPI 0.1**

```yaml
tables:
  t:
    constraints:
      unique:
        a_b_c:
          - a
          - b_c
        a_b_c~2:
          - a_b
          - c
```

**Handling and limits**

Reserve physical names, reuse valid reviewed assignments, then sort remaining tuples by Unicode code point and normalized options. Allocate the first available suffix. Never sort the columns inside a tuple. The second example adds an independent physical constraint reserving a_b_c.

**Second fixture or named control**

```yaml
tables:
  t:
    constraints:
      unique:
        a_b_c:
          - a
          - c
        a_b_c~2:
          - a
          - b_c
        a_b_c~3:
          - a_b
          - c
```

**Acceptance test**

Reverse declaration order, retain both tuples and verify stable pointers. In JSON Pointer a literal ~2 suffix becomes ~02. Preserve physical names when they are known.

<a id="case-34"></a>

### 34 · TimescaleDB · G10

**Which tuple gets the unsuffixed key?**\
`tables.*.constraints.unique.* [G10]`

**Fit native** · DDL and catalog fixtures. Stable keys across reordered tuples, reserved names, repeated members and prior assignments. No additional evidence needed for deterministic allocation.

Both ordered lists join to a_b_c. The current rule already resolves this collision. Assigning suffixes by discovery order would swap identities. [Vendor reference](https://www.postgresql.org/docs/17/catalog-pg-constraint.html)

**Vendor input or inspection**

```sql
CREATE TABLE t(a_b int, c int, a int, b_c int, UNIQUE(a_b,c), UNIQUE(a,b_c));
SELECT conname, pg_get_constraintdef(oid)
FROM pg_constraint WHERE conrelid = 't'::regclass AND contype = 'u';
-- Second fixture adds this table constraint inside CREATE TABLE
-- CONSTRAINT a_b_c UNIQUE(a,c)
```

**Current DBAPI 0.1**

```yaml
tables:
  t:
    constraints:
      unique:
        a_b_c:
          - a
          - b_c
        a_b_c~2:
          - a_b
          - c
```

**Handling and limits**

Reserve physical names, reuse valid reviewed assignments, then sort remaining tuples by Unicode code point and normalized options. Allocate the first available suffix. Never sort the columns inside a tuple. The second example adds an independent physical constraint reserving a_b_c.

**Second fixture or named control**

```yaml
tables:
  t:
    constraints:
      unique:
        a_b_c:
          - a
          - c
        a_b_c~2:
          - a
          - b_c
        a_b_c~3:
          - a_b
          - c
```

**Acceptance test**

Reverse declaration order, retain both tuples and verify stable pointers. In JSON Pointer a literal ~2 suffix becomes ~02. Preserve physical names when they are known.

<a id="case-35"></a>

### 35 · Amazon DynamoDB · W15

**Property inventory**\
`collections.*.properties`

**Not fit** · Native metadata fixture. Observed fields alone cannot establish the complete inventory. Catalog supplies proven facts. A matching approved declaration verifies the member contract.

A partial observation cannot prove a complete list or establish what may appear in later records. [Vendor reference](https://docs.aws.amazon.com/amazondynamodb/latest/APIReference/API_DescribeTable)

**Vendor input or inspection**

```text
aws dynamodb describe-table --table-name orders
# KeySchema = [{AttributeName: "tenant", KeyType: "HASH"}]
# AttributeDefinitions = [{AttributeName: "tenant", AttributeType: "S"}]
# One observed item also contains note.
```

**Current DBAPI 0.1**

```yaml
collections:
  orders:
    additionalProperties: true
```

**Handling and limits**

Use DescribeTable for table and index keys. The response is not an inventory of every item attribute. The example assumes an independently confirmed open contract. If openness is unknown, emit a diagnostic and withhold exact certification.

**With confirmed evidence**

```yaml
collections:
  orders:
    additionalProperties: true
    properties:
      tenant:
        type: S
        required: true
    $ext:
      KeySchema:
        - AttributeName: tenant
          KeyType: HASH
```

**Acceptance test**

Keep tenant. Test another valid item with no note and a previously unseen attribute.

<a id="case-36"></a>

### 36 · Amazon DynamoDB · W15

**Required properties**\
`collections.*.properties.*.required`

**Not fit** · Native metadata fixture. Sample frequency cannot establish mandatory presence. Catalog supplies proven facts. A matching approved declaration verifies the member contract.

Presence in one record cannot prove a rule for every record. Omission of required defaults to false. Do not publish a guessed field contract. [Vendor reference](https://docs.aws.amazon.com/amazondynamodb/latest/APIReference/API_DescribeTable)

**Vendor input or inspection**

```text
aws dynamodb describe-table --table-name orders
# KeySchema = [{AttributeName: "tenant", KeyType: "HASH"}]
# AttributeDefinitions = [{AttributeName: "tenant", AttributeType: "S"}]
# One observed item also contains note.
```

**Current DBAPI 0.1**

```yaml
collections:
  orders:
    additionalProperties: true
```

**Handling and limits**

The table partition key must be present. Neither a sampled note nor a secondary index key establishes universal presence. The example assumes an independently confirmed open contract. If openness is unknown, emit a diagnostic and withhold exact certification. If an authoritative declaration independently requires a business field, add required: true to that field only. Keep type and nullability independent.

**With confirmed evidence**

```yaml
collections:
  orders:
    additionalProperties: true
    properties:
      tenant:
        type: S
        required: true
    $ext:
      KeySchema:
        - AttributeName: tenant
          KeyType: HASH
```

**Acceptance test**

Keep tenant. Test another valid item with no note and a previously unseen attribute.

<a id="case-37"></a>

### 37 · Apache HBase · W15

**Property inventory**\
`tables.*.properties`

**Not fit** · Native metadata fixture. Observed fields alone cannot establish the complete inventory. Catalog supplies proven facts. A matching approved declaration verifies the member contract.

A partial observation cannot prove a complete list or establish what may appear in later records. [Vendor reference](https://hbase.apache.org/docs/datamodel/)

**Vendor input or inspection**

```text
describe 'orders'
# Family info exists. One row contains info:note.
get 'orders', '42'
```

**Current DBAPI 0.1**

```yaml
tables:
  orders:
    additionalProperties: true
```

**Handling and limits**

A table descriptor exposes column families. Qualifiers can differ per row. Preserve the family as a grouped resource. The example assumes an independently confirmed open contract. If openness is unknown, emit a diagnostic and withhold exact certification.

**With confirmed evidence**

```yaml
tables:
  orders:
    additionalProperties: true
extensions:
  columnFamilies:
    info:
      target: "#/tables/orders"
      $definition:
        language: hbase-shell
        expression: "{NAME => 'info'}"
```

**Acceptance test**

Read another row with info:priority. Do not invent a qualifier whitelist or treat a missing cell as a dropped column.

<a id="case-38"></a>

### 38 · Azure Cosmos DB for NoSQL · W15

**Property inventory**\
`collections.*.properties`

**Not fit** · Native metadata fixture. Observed fields alone cannot establish the complete inventory. Catalog supplies proven facts. A matching approved declaration verifies the member contract.

A partial observation cannot prove a complete list or establish what may appear in later records. [Vendor reference](https://learn.microsoft.com/en-us/azure/cosmos-db/resource-model)

**Vendor input or inspection**

```text
GET /dbs/sales/colls/orders
{"id":"orders","partitionKey":{"paths":["/tenant"],"kind":"Hash"}}
// One item: {"id":"42","tenant":"eu","note":"gift"}
```

**Current DBAPI 0.1**

```yaml
collections:
  orders:
    additionalProperties: true
```

**Handling and limits**

Read the container and preserve the partition path in its native configuration. An item cannot define all business fields. The example assumes an independently confirmed open contract. If openness is unknown, emit a diagnostic and withhold exact certification.

**With confirmed evidence**

```yaml
collections:
  orders:
    additionalProperties: true
    properties:
      id:
        type: string
        required: true
    $ext:
      partitionKey:
        paths:
          - /tenant
        kind: Hash
```

**Acceptance test**

Test missing note and distinguish an undefined partition value from null for the target configuration.

<a id="case-39"></a>

### 39 · Azure Cosmos DB for NoSQL · W15

**Required properties**\
`collections.*.properties.*.required`

**Not fit** · Native metadata fixture. Sample frequency cannot establish mandatory presence. Catalog supplies proven facts. A matching approved declaration verifies the member contract.

Presence in one record cannot prove a rule for every record. Omission of required defaults to false. Do not publish a guessed field contract. [Vendor reference](https://learn.microsoft.com/en-us/azure/cosmos-db/resource-model)

**Vendor input or inspection**

```text
GET /dbs/sales/colls/orders
{"id":"orders","partitionKey":{"paths":["/tenant"],"kind":"Hash"}}
// One item: {"id":"42","tenant":"eu","note":"gift"}
```

**Current DBAPI 0.1**

```yaml
collections:
  orders:
    additionalProperties: true
```

**Handling and limits**

Keep the item id requirement. Do not infer required tenant or note from a path or a sample alone. The example assumes an independently confirmed open contract. If openness is unknown, emit a diagnostic and withhold exact certification. If an authoritative declaration independently requires a business field, add required: true to that field only. Keep type and nullability independent.

**With confirmed evidence**

```yaml
collections:
  orders:
    additionalProperties: true
    properties:
      id:
        type: string
        required: true
    $ext:
      partitionKey:
        paths:
          - /tenant
        kind: Hash
```

**Acceptance test**

Test missing note and distinguish an undefined partition value from null for the target configuration.

<a id="case-40"></a>

### 40 · Cloud Firestore · W15

**Property inventory**\
`collections.*.properties`

**Not fit** · Native metadata fixture. Observed fields alone cannot establish the complete inventory. Catalog supplies proven facts. A matching approved declaration verifies the member contract.

A partial observation cannot prove a complete list or establish what may appear in later records. [Vendor reference](https://firebase.google.com/docs/firestore/security/rules-fields)

**Vendor input or inspection**

```text
// A document write only shows one instance.
await setDoc(doc(db, "orders", "42"), {note: "gift"});
```

**Current DBAPI 0.1**

```yaml
collections:
  orders:
    additionalProperties: true
```

**Handling and limits**

Inspect deployed rules and any approved typed declarations. Keep the document path separate from its data. The example assumes an independently confirmed open contract. If openness is unknown, emit a diagnostic and withhold exact certification.

**With confirmed evidence**

```yaml
collections:
  orders:
    additionalProperties: true
    systemFields:
      name: {}
```

**Acceptance test**

Compare a write omitting note under each applicable writer. A rule for one client class does not cover every writer.

<a id="case-41"></a>

### 41 · Cloud Firestore · W15

**Required properties**\
`collections.*.properties.*.required`

**Not fit** · Native metadata fixture. Sample frequency cannot establish mandatory presence. Catalog supplies proven facts. A matching approved declaration verifies the member contract.

Presence in one record cannot prove a rule for every record. Omission of required defaults to false. Do not publish a guessed field contract. [Vendor reference](https://firebase.google.com/docs/firestore/security/rules-fields)

**Vendor input or inspection**

```text
// A document write only shows one instance.
await setDoc(doc(db, "orders", "42"), {note: "gift"});
```

**Current DBAPI 0.1**

```yaml
collections:
  orders:
    additionalProperties: true
```

**Handling and limits**

Look for a rule such as request.resource.data.keys().hasAll(["note"]). Check all matching write paths and privileged bypasses before declaring a universal rule. The example assumes an independently confirmed open contract. If openness is unknown, emit a diagnostic and withhold exact certification. If an authoritative declaration independently requires a business field, add required: true to that field only. Keep type and nullability independent. The next example assumes a separate, verified declaration requires a non-null string named note. Without it, leave the field out of the verified contract. This does not establish database enforcement.

**With confirmed evidence**

```yaml
collections:
  orders:
    additionalProperties: true
    systemFields:
      name: {}
    properties:
      note:
        type: stringValue
        required: true
```

**Acceptance test**

Compare a write omitting note under each applicable writer. A rule for one client class does not cover every writer.

<a id="case-42"></a>

### 42 · Couchbase · W15

**Property inventory**\
`collections.*.properties`

**Not fit** · Native metadata fixture. Observed fields alone cannot establish the complete inventory. Catalog supplies proven facts. A matching approved declaration verifies the member contract.

A partial observation cannot prove a complete list or establish what may appear in later records. [Vendor reference](https://docs.couchbase.com/server/current/n1ql/n1ql-language-reference/infer.html)

**Vendor input or inspection**

```text
INFER `shop`.`inventory`.`products` WITH {"sample_size": 100};
```

**Current DBAPI 0.1**

```yaml
collections:
  products:
    additionalProperties: true
```

**Handling and limits**

INFER reports observed document structures. Keep alternative structures and frequency in diagnostics. The example assumes an independently confirmed open contract. If openness is unknown, emit a diagnostic and withhold exact certification.

**With confirmed evidence**

```yaml
collections:
  products:
    additionalProperties: true
    namespace: inventory
```

**Acceptance test**

Compare a second document type with no sku. Keep sample frequency changes out of schema diffs.

<a id="case-43"></a>

### 43 · Couchbase · W15

**Required properties**\
`collections.*.properties.*.required`

**Not fit** · Native metadata fixture. Sample frequency cannot establish mandatory presence. Catalog supplies proven facts. A matching approved declaration verifies the member contract.

Presence in one record cannot prove a rule for every record. Omission of required defaults to false. Do not publish a guessed field contract. [Vendor reference](https://docs.couchbase.com/server/current/n1ql/n1ql-language-reference/infer.html)

**Vendor input or inspection**

```text
INFER `shop`.`inventory`.`products` WITH {"sample_size": 100};
```

**Current DBAPI 0.1**

```yaml
collections:
  products:
    additionalProperties: true
```

**Handling and limits**

Even 100 of 100 sampled documents containing sku do not establish mandatory presence. Require an approved declaration for that contract. The example assumes an independently confirmed open contract. If openness is unknown, emit a diagnostic and withhold exact certification. If an authoritative declaration independently requires a business field, add required: true to that field only. Keep type and nullability independent. The next example assumes a separate, verified declaration requires a non-null string named sku. Without it, leave the field out of the verified contract. This does not establish database enforcement.

**With confirmed evidence**

```yaml
collections:
  products:
    additionalProperties: true
    namespace: inventory
    properties:
      sku:
        type: string
        required: true
```

**Acceptance test**

Compare a second document type with no sku. Keep sample frequency changes out of schema diffs.

<a id="case-44"></a>

### 44 · CouchDB · W15

**Property inventory**\
`collections.*.properties`

**Not fit** · Native metadata fixture. Observed fields alone cannot establish the complete inventory. Catalog supplies proven facts. A matching approved declaration verifies the member contract.

A partial observation cannot prove a complete list or establish what may appear in later records. [Vendor reference](https://docs.couchdb.org/en/stable/ddocs/ddocs.html)

**Vendor input or inspection**

```text
GET /orders/42
{"_id":"42","note":"gift"}
GET /orders/_design/orders
```

**Current DBAPI 0.1**

```yaml
collections:
  orders:
    additionalProperties: true
```

**Handling and limits**

Inspect design documents for declared validation. Keep _id and _rev separate from user properties. The example assumes an independently confirmed open contract. If openness is unknown, emit a diagnostic and withhold exact certification.

**With confirmed evidence**

```yaml
collections:
  orders:
    additionalProperties: true
    systemFields:
      _id: {}
      _rev: {}
```

**Acceptance test**

Compare a missing note with an explicitly null note. Inspect update, creation and deletion branches separately.

<a id="case-45"></a>

### 45 · CouchDB · W15

**Required properties**\
`collections.*.properties.*.required`

**Not fit** · Native metadata fixture. Sample frequency cannot establish mandatory presence. Catalog supplies proven facts. A matching approved declaration verifies the member contract.

Presence in one record cannot prove a rule for every record. Omission of required defaults to false. Do not publish a guessed field contract. [Vendor reference](https://docs.couchdb.org/en/stable/ddocs/ddocs.html)

**Vendor input or inspection**

```text
GET /orders/42
{"_id":"42","note":"gift"}
GET /orders/_design/orders
```

**Current DBAPI 0.1**

```yaml
collections:
  orders:
    additionalProperties: true
```

**Handling and limits**

Review validate_doc_update for conditional or unconditional checks. Preserve complex JavaScript as native code and never execute it during discovery. The example assumes an independently confirmed open contract. If openness is unknown, emit a diagnostic and withhold exact certification. If an authoritative declaration independently requires a business field, add required: true to that field only. Keep type and nullability independent. The next example assumes a separate, verified declaration requires a non-null string named note. Without it, leave the field out of the verified contract. This does not establish database enforcement.

**With confirmed evidence**

```yaml
collections:
  orders:
    additionalProperties: true
    systemFields:
      _id: {}
      _rev: {}
    properties:
      note:
        type: string
        required: true
```

**Acceptance test**

Compare a missing note with an explicitly null note. Inspect update, creation and deletion branches separately.

<a id="case-46"></a>

### 46 · InfluxDB 3 Core · W15

**Property inventory**\
`tables.*.properties`

**Not fit** · Native metadata fixture. Observed fields alone cannot establish the complete inventory. Catalog supplies proven facts. A matching approved declaration verifies the member contract.

A partial observation cannot prove a complete list or establish what may appear in later records. [Vendor reference](https://docs.influxdata.com/influxdb3/core/reference/sql/information-schema/)

**Vendor input or inspection**

```text
-- Sample line protocol: sensors,site=eu temp=20.0
SELECT column_name, data_type FROM information_schema.columns
WHERE table_schema = 'iox' AND table_name = 'sensors'
ORDER BY ordinal_position;
```

**Current DBAPI 0.1**

```yaml
tables:
  sensors:
    additionalProperties: true
```

**Handling and limits**

Use the actual table catalog for known columns at the snapshot time. A point can omit a known field. Confirm tag and field roles separately. The example assumes an independently confirmed open contract. If openness is unknown, emit a diagnostic and withhold exact certification.

**With confirmed evidence**

```yaml
tables:
  sensors:
    additionalProperties: true
    properties:
      temp:
        type: Float64
        nullable: true
```

**Acceptance test**

Compare a point missing humidity against a catalog containing it. Retest snapshot discovery separately from predicting future fields.

<a id="case-47"></a>

### 47 · Qdrant · W15

**Property inventory**\
`collections.*.properties`

**Not fit** · Native metadata fixture. Observed fields alone cannot establish the complete inventory. Catalog supplies proven facts. A matching approved declaration verifies the member contract.

A partial observation cannot prove a complete list or establish what may appear in later records. [Vendor reference](https://qdrant.tech/documentation/manage-data/indexing/)

**Vendor input or inspection**

```text
PUT /collections/products/index
{"field_name":"category","field_schema":"keyword"}
```

**Current DBAPI 0.1**

```yaml
collections:
  products:
    additionalProperties: true
```

**Handling and limits**

Read collection and payload index metadata. Preserve the keyword index separately. Unindexed payload keys do not appear in that inventory. The example assumes an independently confirmed open contract. If openness is unknown, emit a diagnostic and withhold exact certification.

**With confirmed evidence**

```yaml
collections:
  products:
    additionalProperties: true
    properties:
      category: keyword
    indexes:
      category:
        method: keyword
        keys:
          - category
```

**Acceptance test**

Check a point without category and a point with an extra payload key. Verify indexed filtering separately.

<a id="case-48"></a>

### 48 · Qdrant · W15

**Required properties**\
`collections.*.properties.*.required`

**Not fit** · Native metadata fixture. Sample frequency cannot establish mandatory presence. Catalog supplies proven facts. A matching approved declaration verifies the member contract.

Presence in one record cannot prove a rule for every record. Omission of required defaults to false. Do not publish a guessed field contract. [Vendor reference](https://qdrant.tech/documentation/manage-data/indexing/)

**Vendor input or inspection**

```text
PUT /collections/products/index
{"field_name":"category","field_schema":"keyword"}
```

**Current DBAPI 0.1**

```yaml
collections:
  products:
    additionalProperties: true
```

**Handling and limits**

An index on category does not make category mandatory on every point. Keep any approved writer requirement distinct from index metadata. The example assumes an independently confirmed open contract. If openness is unknown, emit a diagnostic and withhold exact certification. If an authoritative declaration independently requires a business field, add required: true to that field only. Keep type and nullability independent.

**With confirmed evidence**

```yaml
collections:
  products:
    additionalProperties: true
    properties:
      category: keyword
    indexes:
      category:
        method: keyword
        keys:
          - category
```

**Acceptance test**

Check a point without category and a point with an extra payload key. Verify indexed filtering separately.

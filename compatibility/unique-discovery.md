# Unique constraint discovery

[CLI examples](../docs/guide.md#unique-constraints) · [Adapter](../tools/unique-discovery.cjs) · [Allocator](../tools/unique-allocation.mjs) · [Profile tests](../test/unique-discovery.test.cjs) · [Optional embedded engine probes](unique-engines.cjs)

## G05. Where did the name come from?

A declaration imported from original DDL retains its author's choice. An anonymous `UNIQUE(a,b)` yields `a_b: [a,b]`. If the source explicitly names it `a_b`, the result is `a_b: {name: a_b, fields: [a,b]}`. The explicit `name` distinguishes the physical identifier from the derived key.

Snapshots retain effective constraint names. In the absence of independent evidence, the origin is `unknown`. Matching spelling alone cannot establish who named a rule. `complete` measures name-origin evidence for the supplied set. It never certifies that a catalog query captured every rule. Reconciliation checks scope, ordered fields, effective options and known identifiers. A conflict or ambiguous match blocks CLI output.

The adapter accepts a **preselected** JSON or YAML array of unique constraints for one table. Exclude primary keys, independently created indexes and nonunique rules. Preserve one record per constraint with `name`, ordered `fields` and optional DBAPI `options`. Optional `table` and `namespace` must match the request. Retain the origin flags shown below. Never substitute a formatted CREATE statement from a catalog for the original migration. The bounded source reader accepts one CREATE TABLE with simple identifiers and UNIQUE clauses. Unsupported key expressions or modifiers need an adapter that can retain their semantics.

| Profile | Metadata projection and origin evidence | Test control |
|---|---|---|
| PostgreSQL 17 | Read `pg_constraint.conname` and `conkey` in ordinal order for `contype='u'`. Require original DDL for origin. | Two histories can end with `t_a_b_key`. |
| Supabase | Use the PostgreSQL projection scoped to the intended project and schema. | PostgreSQL-shaped fixture only. |
| TimescaleDB | Use the PostgreSQL projection for ordinary tables. | Hypertable-specific partition checks are outside the fixture. |
| Amazon Redshift | Supply effective names and ordered keys from the selected table definition. | Preserve informational semantics separately. |
| CockroachDB | Supply the selected UNIQUE entries from SHOW CONSTRAINTS. | Keep an independent index distinct. |
| DuckDB | Supply `constraint_name` and `constraint_column_names` from `duckdb_constraints()`. Treat the label as synthetic. | Two tuples can share the same label. The adapter retains both. |
| H2 | Join TABLE_CONSTRAINTS to KEY_COLUMN_USAGE and order columns by ordinal. | Default uppercase folding with an identical generated and authored label. |
| IBM Db2 LUW | Join [SYSCAT.TABCONST](https://www.ibm.com/docs/en/db2/11.5.x?topic=views-syscattabconst) to KEYCOLUSE using schema, table and constraint. Sort by COLSEQ. | Owner type identifies ownership. Require source evidence for authorship. |
| MariaDB | Preserve the effective unique name and Seq_in_index after separating independent indexes. | Require migration evidence for origin. |
| Microsoft Access | Use an explicit [CONSTRAINT](https://learn.microsoft.com/en-us/office/client-developer/access/desktop-database-reference/constraint-clause-microsoft-access-sql) clause and ordered DAO fields. | Named-only source profile. Anonymous source is a negative test. Anonymous driver rows exercise the generic allocator only. |
| Microsoft SQL Server | Pass `is_system_named` from [sys.key_constraints](https://learn.microsoft.com/en-gb/sql/relational-databases/system-catalog-views/sys-key-constraints-transact-sql?view=sql-server-ver16) for UQ rows and ordered index key columns. Exclude included columns. | 0 or false means authored. 1 or true means generated. |
| MySQL 8.4 | Supply the effective unique constraint and ordered columns. Exclude separate indexes. | Require migration evidence for authorship. |
| Oracle Database 21c | Pass [ALL_CONSTRAINTS.GENERATED](https://docs.oracle.com/en/database/oracle/oracle-database/21/refrn/ALL_CONSTRAINTS.html) as `generated`, filtering to U and ordering ALL_CONS_COLUMNS by POSITION. | `USER NAME` and `GENERATED NAME` resolve both origins. |
| Snowflake | Supply SHOW UNIQUE KEYS rows grouped into ordered column lists. | Preserve informational versus enforced behavior separately. |
| SQLite | Supply [sqlite_schema.sql](https://www.sqlite.org/fileformat.html#storage_of_the_sql_database_schema) via `--stored-sql`. Filter PRAGMA index_list to `origin='u'` and order index_info by seqno. | Parse the stored constraint. Never promote an autoindex label. Stored SQL reflects the current definition after alterations. |

## G10. How are colliding keys assigned?

The allocator reserves physical names, retains valid unambiguous prior anonymous keys and orders remaining tuples by Unicode code point. It compares field lists before normalized options. Canonical serialization sorts object keys and preserves array order. It retains identical occurrences and skips reserved suffixes. No local key is emitted as a physical name unless it represents a named rule.

The fixtures permute `(a,b_c)` and `(a_b,c)`, repeat one tuple and reserve existing names. Both tuple lists join to `a_b_c`. Without a prior mapping the former gets `a_b_c` and the latter `a_b_c~2`. A global pointer escapes the tilde as `~0`. Use the reviewed table's `constraints.unique` map when retaining a prior assignment. Stable assignments remain subject to owner and option compatibility.

## Evidence boundary

Run `node --test test/unique-discovery.test.cjs test/discovery-cli.test.cjs`. Tests named G05 and G10 cover all 15 profiles with scoped adapter fixtures. SQLite also executes the named and anonymous source pair using Node's embedded engine. The optional `node compatibility/unique-engines.cjs` probe requires PGlite, Python DuckDB and Java with `H2_JAR`. Only runs of that script exercise those three engines. No live vendor service is required by the fixture suite. Fixture passes establish adapter behavior for supplied inputs and cannot establish availability, permissions or completeness of a remote catalog.

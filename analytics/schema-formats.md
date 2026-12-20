# Universal database schema formats

20 December 2026 · [DBAPI research](README.md) · [Local portability experiments](portability/README.md)

**For a readable relational model, choose DBML. For a machine-readable relational catalog, evaluate jOOQ XML first. For a contract spanning SQL and non-SQL stores, use a shared logical model with explicit provider details.** None of the reviewed formats alone preserves all the database behaviors that ASpec needs to review.

The deciding question is what a consumer must be able to do after receiving the file. Drawing a relationship, recreating its constraint, and proving that a write will be rejected are three different requirements. JSON, XML and YAML can encode any of those claims. The vocabulary and the evidence behind it determine which claims a consumer can rely on.

## Comparison of 14 candidates

This is a documentation review of public specifications and tool formats, with native definitions as a baseline. The trade-offs are engineering judgments about the documented models. I considered authoring effort, machine interchange, model coverage, deployment, and potential information loss. Links in the tables point to primary sources. The review does not benchmark converters or certify round trips.

### Design and deployment

| Format | Advantages | Limitations | Best use |
|---|---|---|---|
| [DBML](https://dbml.dbdiagram.io/docs/) | Compact tables, composite keys, references, checks, notes and indexes. Easy to review alongside diagrams. | Dialect expressions can remain opaque. [Tool support](https://dbml.dbdiagram.io/ecosystem/) differs by direction. Snowflake has SQL import but no SQL export, and BigQuery has a connector only. | Human-authored relational designs and generated diagrams |
| [Atlas HCL](https://www.atlasgo.io/declarative/diff) | Declarative state can be compared with a database, SQL file or migration directory to plan changes. | Engine features affect portability. Atlas documents Pro requirements for diffing views, routines, triggers and other objects. | SQL desired state and migration planning |
| [Prisma Schema Language](https://www.prisma.io/docs/orm/v7/prisma-schema/introspection) | Model names, relations and types serve application code generation. Introspection gives existing projects a starting point. | Introspection can warn about PostgreSQL row security and MySQL or PostgreSQL checks without modeling their full meaning. | Applications already using Prisma |
| [DbSchema .dbs XML](https://dbschema.com/blog/migrations/schema-versioning-without-a-migration-framework/) | Versionable visual model, synchronization and virtual relations across tables or collections. | Consumers must understand the tool's XML and distinguish virtual links from enforced foreign keys. | Teams collaborating in a visual modeling tool |
| [Liquibase changelog](https://docs.liquibase.com/secure/create-6-0-1/set-up-secure-automation/create-a-database-change) | Ordered changes in XML, YAML, JSON or formatted SQL. Structured changes can target multiple databases and support some automatic rollbacks. | Deriving current state requires a baseline and applicable change history. Native SQL reduces portability. | Auditable deployment history |
| [Native SQL DDL](https://www.postgresql.org/docs/17/app-pgdump.html) or [provider API definitions](https://docs.aws.amazon.com/amazondynamodb/latest/APIReference/API_CreateTable.html) | Preserve provider-specific constructs and can recreate supported objects. PostgreSQL offers schema-only dumps. | Different languages, versions and prerequisites. A schema dump alone cannot establish connection settings or actual runtime behavior. | Reference definition and engine-specific deployment |

### Catalog exchange and preservation

| Format | Advantages | Limitations | Best use |
|---|---|---|---|
| [jOOQ XMLDatabase](https://www.jooq.org/doc/latest/manual/code-generation/codegen-meta-sources/codegen-xml/) | Versioned XSD based on SQL INFORMATION_SCHEMA. Supports offline code generation and structural validation. | The XML format belongs to jOOQ. The [standard metadata views](https://www.postgresql.org/docs/17/information-schema.html) alone omit vendor-specific detail. Verify what each exporter adds. | Structured exchange between relational tools |
| [SchemaCrawler catalog JSON or YAML](https://www.schemacrawler.com/serialize.html) | Captures discovered metadata for downstream processing without keeping a live connection open. | Coverage depends on discovery and driver metadata. Consumers depend on the serialized model. Verify reload support separately for each encoding. | Read-only inventory and documentation |
| [DataHub SchemaMetadata](https://docs.datahub.com/docs/generated/metamodel/entities/dataset/) | Combines common field paths with platform-specific schema metadata. Useful for cross-system discovery. | Raw schema preserves detail that generic consumers may be unable to interpret. Extractor coverage matters. | Enterprise catalog and field-level impact analysis |
| [SIARD 2.2](https://siard.dilcis.eu/SIARD_2-2/format/2021-08-31/SIARD_2-2.pdf) | Standardized relational archive with XML metadata and data packaged for long-term access. | Archive packaging adds overhead for small edits. Preserving records does not guarantee equivalent runtime behavior after restoration. | Independent archival exchange of relational databases |

### Logical models and data contracts

| Format | Advantages | Limitations | Best use |
|---|---|---|---|
| [Open Data Contract Standard, ODCS](https://github.com/bitol-io/open-data-contract-standard/blob/dev/docs/schema.md) | Distinguishes business and physical representations. Can tie properties to quality expectations. | A declared contract needs independent enforcement evidence. Pin a release before implementation because the linked development specification evolves. | Producer and consumer agreements across platforms |
| [Frictionless Table Schema](https://datapackage.org/standard/table-schema/) | Lightweight typed fields, constraints, primary keys and foreign keys across resources. Explicit conversion from physical values to logical data. | Focuses on tabular values. Cannot establish trigger behavior, index access paths or role-based visibility. | Portable tables, datasets and import validation |
| [JSON Schema 2020-12](https://json-schema.org/overview/what-is-jsonschema) | Reusable nested object rules, composition and independent validators. Distinguishes absent properties from explicit nulls. | Instance validation cannot establish uniqueness across records or foreign-key enforcement. Database dialects differ. | Documents, JSON columns and operation payloads |
| [LinkML](https://linkml.io/linkml/data/sql-databases.html) | Models classes and relationships independently of storage. Generates SQL tables and can map multivalued relationships to join tables. | SQL support is documented as incomplete. Generated tables reflect mapping choices and may differ from an existing physical design. | Domain-first projects generating multiple representations |

## What a conversion must preserve

A useful acceptance test changes one fact while keeping the apparent record shape constant. The following are proposed review tests. The SQLite case uses [previously recorded local results](portability/README.md). The other cases are based on vendor documentation.

| Change | Why a generic comparison may miss it | Required result |
|---|---|---|
| Switch SQLite [foreign key enforcement](https://www.sqlite.org/foreignkeys.html) off on a connection | Identical table and relationship definitions. The local experiment accepted an orphan only with enforcement off. | Preserve the relationship and its runtime precondition separately. Report enforcement as unknown without connection evidence. |
| Change a [MongoDB validator](https://www.mongodb.com/docs/manual/reference/operator/query/jsonschema/) from BSON int to long | Both could become a generic integer. MongoDB uses a draft 4 subset with BSON extensions. | Retain the native validator and dialect. Test representative BSON values before declaring write compatibility. |
| Remove an attribute from a [DynamoDB secondary index projection](https://docs.aws.amazon.com/amazondynamodb/latest/APIReference/API_CreateTable.html) | The base item's fields are unchanged. | Resolve the named index and flag reads that depend on the removed projected field. |
| Change a [Neo4j graph type](https://neo4j.com/docs/cypher-manual/current/schema/graph-types/) relationship endpoint restriction | The relationship properties can remain identical. | Preserve direction, endpoint rules and applicable engine version and edition. Recheck affected writes. |

## Recommendation for ASpec

Keep [Option D](../SPEC.md) as the operation contract during evaluation. Its named parameters and references link operations to resources. None of the catalog formats above supplies those ASpec bindings out of the box. Reuse existing formats at the boundaries to limit the amount of custom schema work.

1. **Import observed state.** Start with PostgreSQL and SQLite. Compare jOOQ XML or SchemaCrawler output against the native catalog. Record source, version and extraction scope. Treat missing metadata as unknown until coverage is established.
2. **Normalize only comparable facts.** Share resource identity, member paths, logical type, presence, nullability and key membership. Keep the native type, enforcement conditions, access paths and original definition alongside them. Embed JSON Schema for compatible value shapes and record the dialect.
3. **Generate purpose-specific views.** Export DBML for relational review and ODCS where a consumer agreement is needed. Keep deployment history in the migration system. Avoid editing multiple generated copies as independent sources of truth.
4. **Report conversion loss.** For each fact, distinguish exact mapping, approximation, native-only retention and omission. A preserved SQL expression can be replayable while remaining opaque to change analysis. Require review when an affected operation depends on an opaque or omitted fact.

### First implementation decision

Use the [existing PostgreSQL fixture](postgres.sql) and [SQLite study](portability/README.md) to compare a catalog importer with direct native extraction. Check composite key order, nullability, check expressions, JSON paths, index definitions and runtime assumptions. Compare normalized facts and observed writes, not just generated text. Adopt the importer if every required fact is either preserved or explicitly reported as unresolved and the importer reduces custom extraction work. Otherwise keep native extraction for that provider.

For a project limited to relational diagrams, stop at DBML. For a project limited to SQL deployment, choose Atlas for state comparison or Liquibase for ordered changes. The extra provider and operation metadata pays off when compatibility across stores is itself a product requirement.

# PostgreSQL 17 declaration coverage

[Complete YAML](postgres.complete.dbapi.yaml) · [Verification](verify-complete.cjs) · [Research](README.md)

## Reading the document

The [sales catalog](postgres.complete.dbapi.yaml) groups declarations by kind. The default namespace is `sales`. Token overrides it with `integrations`. Collection keys supply local identity. The optional stable ID `sales.orders` allows the table to retain its identity across a key change. Owned objects are nested. Events2026 is a separate table linked by `partitionOf: Events`.

| Review target | Pointer or source |
|---|---|
| A column | `#/tables/Orders/properties/state` |
| The second enum label | `#/types/OrderState/values/1` |
| Nested JSON Schema property | `#/components/schemas/OrderPayload/properties/buyer/properties/id` |
| Named validation rule | `#/tables/Orders/constraints/PayloadCheck` |
| Parent of a generated primary-key index | `#/tables/Orders/constraints/primary` |
| Explicitly enabled generated read | `#/tables/Orders/actions/0` |
| Custom operation | `#/operations/createOrder` |
| Installed PostgreSQL extension | `#/extensions/postgresql/installedExtensions/PostgresFdw` |

The runner resolves simple structured text extraction and keeps advanced predicates as SQL. It recognizes explicit references, structured index keys and a small set of schema-qualified relation names in SQL. It flags missing targets and dynamic EXECUTE. It cannot discover every dependency in arbitrary SQL. Generated objects appear on the normalized owner. Coverage rows for generated types and extension members point to that owner or its configuration.

The [PostgreSQL normalizer](postgres-normalize.cjs) derives functional roles without changing the source document. BuyerIndex provides access, SummaryKey also enforces uniqueness, and MemoSearch supports search through its configuration dependency. A GIN index alone does not imply full-text search. PostgreSQL principals live in `roles`. The [collection registry](postgres-collections.json) identifies the kinds supported by this example. It does not infer arbitrary routine side effects or user permissions.

Start with Orders → PayloadCheck → Receipts. Follow createOrder → getState → pay → changes → byBuyer to see a write, a function, a procedure, a trigger effect and a view. searchMemo uses the parser, template, dictionary, configuration and expression index. The [smaller walkthrough](postgres.md) explains JSON null handling. The [review fixture](review.md) uses the smaller document and shares the same two initial operations.

This example covers each **CREATE command family** listed in [PostgreSQL 17 SQL Commands](https://www.postgresql.org/docs/17/sql-commands.html) and every entry of the local PostgreSQL inventory. Examples include existing built-ins, generated children, independently declared resources and conventions. See the [catalog overview](https://www.postgresql.org/docs/17/catalogs-overview.html) for database representations. CREATE GROUP and CREATE USER use the same role model. CREATE TABLE AS captures a snapshot. Token starts as a shell type and keeps its identity when its I/O functions are bound. Channel and large-object families describe API conventions without creating persistent catalog objects for each instance.

Use this document for review and test design. Deployment requires separate provider bindings and migration planning. It excludes exhaustive permutations of clauses, every built-in value, arbitrary extension internals, physical catalog rows, individual data instances and transient session statements. The native token library, example label provider, remote systems, mounts, privileges and secrets are placeholders. Built-in implementations and provider-supplied members are references only. The integration schema and logical replication bindings do not imply a running remote service. No credential values belong in this document.

BuyerIdPath promotes a nested field to an independently reviewable resource. It points to the same component used by the JSONB column. BuyerIndex and Receipts both depend on that resource. A change to the path can therefore identify the affected index, view, read operation and workflow without treating every JSON key as a column.

Provider conventions follow [PostgreSQL type definitions](https://www.postgresql.org/docs/17/sql-createtype.html), [operator classes](https://www.postgresql.org/docs/17/sql-createopclass.html), [transform functions](https://www.postgresql.org/docs/17/sql-createtransform.html) and [subscription options](https://www.postgresql.org/docs/17/sql-createsubscription.html). References can use local keys or JSON Pointers. locationRef, credentialRef and connectionRef identify external bindings. Native SQL strings retain provider names. The operation result schema describes a single row. Cardinality determines whether callers receive one, many or no rows.

## CREATE coverage

| SQL command | Example resource |
|---|---|
| CREATE ACCESS METHOD | #/extensions/postgresql/accessMethods/Btree |
| CREATE AGGREGATE | #/aggregates/SumUnits |
| CREATE CAST | #/extensions/postgresql/casts/StateToInteger |
| CREATE COLLATION | #/collations/BinarySort |
| CREATE CONVERSION | #/extensions/postgresql/conversions/Utf8Conversion |
| CREATE DATABASE | #/databases/Trading |
| CREATE DOMAIN | #/domains/PositiveAmount |
| CREATE EVENT TRIGGER | #/extensions/postgresql/eventTriggers/OnAlter |
| CREATE EXTENSION | #/extensions/postgresql/installedExtensions/PostgresFdw |
| CREATE FOREIGN DATA WRAPPER | #/extensions/postgresql/installedExtensions/PostgresFdw/options/provides/foreignDataWrapper |
| CREATE FOREIGN TABLE | #/foreignTables/PartnerProducts |
| CREATE FUNCTION | #/functions/StateOf |
| CREATE GROUP | #/roles/Readers |
| CREATE INDEX | #/tables/Orders/indexes/BuyerIndex |
| CREATE LANGUAGE | #/extensions/postgresql/languages/Plpgsql |
| CREATE MATERIALIZED VIEW | #/materializedViews/SalesSummary |
| CREATE OPERATOR | #/extensions/postgresql/operators/StateEquality |
| CREATE OPERATOR CLASS | #/extensions/postgresql/operatorClasses/NumberClass |
| CREATE OPERATOR FAMILY | #/extensions/postgresql/operatorFamilies/NumberFamily |
| CREATE POLICY | #/tables/Invoices/policies/InvoicePolicy |
| CREATE PROCEDURE | #/procedures/MarkPaid |
| CREATE PUBLICATION | #/extensions/postgresql/publications/OrderFeed |
| CREATE ROLE | #/roles/Owner |
| CREATE RULE | #/tables/Orders/rules/DeleteSignal |
| CREATE SCHEMA | #/schemas/Sales |
| CREATE SEQUENCE | #/sequences/InvoiceNumbers |
| CREATE SERVER | #/extensions/postgresql/servers/PartnerServer |
| CREATE STATISTICS | #/tables/Invoices/statistics/InvoiceStats |
| CREATE SUBSCRIPTION | #/extensions/postgresql/subscriptions/PartnerFeed |
| CREATE TABLE | #/tables/Orders |
| CREATE TABLE AS | #/tables/OrderSnapshot |
| CREATE TABLESPACE | #/extensions/postgresql/tablespaces/ArchiveSpace |
| CREATE TEXT SEARCH CONFIGURATION | #/extensions/postgresql/textSearchConfigurations/SearchConfig |
| CREATE TEXT SEARCH DICTIONARY | #/extensions/postgresql/textSearchDictionaries/Dictionary |
| CREATE TEXT SEARCH PARSER | #/extensions/postgresql/textSearchParsers/Parser |
| CREATE TEXT SEARCH TEMPLATE | #/extensions/postgresql/textSearchTemplates/Template |
| CREATE TRANSFORM | #/extensions/postgresql/transforms/JsonTransform |
| CREATE TRIGGER | #/tables/Orders/triggers/TrackChanges |
| CREATE TYPE | #/types/OrderState |
| CREATE USER | #/roles/Analyst |
| CREATE USER MAPPING | #/extensions/postgresql/userMappings/PartnerAccess |
| CREATE VIEW | #/views/Receipts |

## Inventory coverage

| Role | Native form | Declaration or generating owner |
|---|---|---|
| scope | database | #/databases/Trading |
| scope | schema | #/schemas/Sales |
| store | table | #/tables/Orders |
| store | partitioned table | #/tables/Events |
| store | partition | #/tables/Events2026 |
| store | foreign table | #/foreignTables/PartnerProducts |
| store | temporary table | #/tables/Cart |
| store | unlogged table | #/tables/Staging |
| field | column | #/tables/Orders/properties/payload |
| field | generated column | #/tables/Orders/properties/currency/generated |
| field | identity column | #/tables/Orders/properties/id/identity |
| type | enum | #/types/OrderState |
| type | domain | #/domains/PositiveAmount |
| type | composite | #/types/Address |
| type | range | #/types/DeliveryWindow |
| type | multirange | #/types/DeliveryWindow/options/multirangeName |
| type | base type | #/types/Token |
| type | shell type | #/types/Token/options/bootstrap |
| type | array type | #/types/OrderState |
| type | table row type | #/tables/Orders |
| type | collation | #/collations/BinarySort |
| rule | primary key | #/tables/Orders/constraints/primary |
| rule | unique | #/tables/Invoices/constraints/TenantReference |
| rule | exclusion | #/tables/Slots/constraints/NoOverlap |
| rule | foreign key | #/tables/Invoices/constraints/InvoiceOrder |
| rule | check | #/tables/Orders/constraints/PayloadCheck |
| rule | not null | #/tables/Orders/properties/payload |
| rule | domain check | #/domains/PositiveAmount/constraints |
| access | index | #/tables/Orders/indexes/BuyerIndex |
| access | partitioned index | #/tables/Events/indexes/EventsIndex |
| access | operator class | #/extensions/postgresql/operatorClasses/NumberClass |
| access | operator family | #/extensions/postgresql/operatorFamilies/NumberFamily |
| access | extended statistics | #/tables/Invoices/statistics/InvoiceStats |
| derived | view | #/views/Receipts |
| derived | materialized view | #/materializedViews/SalesSummary |
| call | function | #/functions/StateOf |
| call | procedure | #/procedures/MarkPaid |
| call | aggregate | #/aggregates/SumUnits |
| call | operator | #/extensions/postgresql/operators/StateEquality |
| call | cast | #/extensions/postgresql/casts/StateToInteger |
| call | conversion | #/extensions/postgresql/conversions/Utf8Conversion |
| call | language | #/extensions/postgresql/languages/Plpgsql |
| call | transform | #/extensions/postgresql/transforms/JsonTransform |
| generator | sequence | #/sequences/InvoiceNumbers |
| effect | trigger | #/tables/Orders/triggers/TrackChanges |
| effect | event trigger | #/extensions/postgresql/eventTriggers/OnAlter |
| effect | rewrite rule | #/tables/Orders/rules/DeleteSignal |
| policy | row security policy | #/tables/Invoices/policies/InvoicePolicy |
| policy | role | #/roles/Owner |
| policy | grant | #/grants/ReceiptGrant |
| policy | default privileges | #/defaultPrivileges/RoutineDefaults |
| binding | extension | #/extensions/postgresql/installedExtensions/PostgresFdw |
| binding | foreign data wrapper | #/extensions/postgresql/installedExtensions/PostgresFdw/options/provides/foreignDataWrapper |
| binding | server | #/extensions/postgresql/servers/PartnerServer |
| binding | user mapping | #/extensions/postgresql/userMappings/PartnerAccess |
| binding | publication | #/extensions/postgresql/publications/OrderFeed |
| binding | subscription | #/extensions/postgresql/subscriptions/PartnerFeed |
| search | text search configuration | #/extensions/postgresql/textSearchConfigurations/SearchConfig |
| search | dictionary | #/extensions/postgresql/textSearchDictionaries/Dictionary |
| search | parser | #/extensions/postgresql/textSearchParsers/Parser |
| search | template | #/extensions/postgresql/textSearchTemplates/Template |

## Verification

Run the [dependency setup](postgres.md#reproduce) in this directory, then run `NODE_PATH="$deps/node_modules" node verify-complete.cjs`. The test reads the two tables above, checks paths and validates the YAML structure, local references and operation bindings. It uses the small example's SQL fixture plus selected declarations from the catalog in an isolated database. It exercises six custom operations and the opt-in Orders.read operation as the database owner. It checks rename matching within a collection, unresolved dependencies and disabled actions. It does not test live privileges, every DDL form, external integrations or general schema compilation.

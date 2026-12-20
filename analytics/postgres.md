# PostgreSQL 17 with a JSONB document contract

[Report](README.md) · [Declaration](postgres.dbapi.yaml) · [DDL](postgres.sql) · [Catalog query](inspect.sql) · [Tests](verify.cjs)

## First release decision

Put the document schema on the column through a reference to a reusable JSON Schema component. Keep the physical type, SQL nullability, document shape, enforcement and lookup expressions independently inspectable. A JSON path can be public even when it never appears in pg_attribute. A component can be shared by multiple columns and operations, each with a different enforcement policy.

In the example, sales.orders has an identity, a named state enum and a payload. The payload must be an object with currency and buyer.id. Currency admits EUR or USD. Buyer IDs are nonempty strings. Memo may be omitted, null or a string. Both object levels allow unknown properties. The table exposes currency as a stored generated column. The receipts view projects buyer.id without exposing memo. The byBuyer operation binds a parameter and serializes bigint as text. It orders by the text alias, so the declared example provides lexical order.

| Client expression | Contract dependency | Failure if changed |
|---|---|---|
| `'paid'::sales.state` | Named type and ordered labels | Renaming breaks casts. Reordering changes sorting |
| `payload ? 'memo'` | Top-level key presence | Replacing absence with JSON null changes predicates |
| `payload #> '{buyer,id}'` | JSON scalar kind | A numeric ID and a string ID are distinct |
| `payload #>> '{buyer,id}'` | Text extraction | Both can yield the same text. Validate before projecting |
| `payload @> '{"currency":"EUR"}'::jsonb` | Containment semantics | Moving currency under money breaks the filter |
| `payload @? '$.buyer.id ? (@ == "b1")'` | SQL/JSON path, mode and error behavior | Lax traversal or suppressed errors can hide malformed data |
| `SELECT buyer_id FROM sales.receipts` | Stable view signature and expression | An implementation can read both old and new paths while clients migrate |

PostgreSQL documents [JSONB storage and index behavior](https://www.postgresql.org/docs/17/datatype-json.html) and [extraction, predicates, JSON_TABLE and path evaluation](https://www.postgresql.org/docs/17/functions-json.html). Preserve expressions and path language. JSON Pointer for a schema reference, JSONPath for a predicate and a PostgreSQL text array for extraction are different representations. For static lineage use typed segments such as `[{key: buyer}, {key: id}]`. An array index, a wildcard and an object key named "0" must remain distinct. Retain dynamic paths as unresolved expressions.

## Validation boundary

| Input | Effect in this example |
|---|---|
| SQL NULL | Column NOT NULL rejects it before checking document shape |
| JSON null, array, string or number at root | Fails the root object check |
| Missing buyer or missing buyer.id | Extraction can return SQL NULL. Wrapping the entire predicate in IS TRUE rejects unknown |
| JSON null at buyer.id | jsonb_typeof returns the text value null. The string test fails |
| Empty buyer.id | Explicit JSONB comparison excludes the empty string |
| Missing memo versus memo set to JSON null | Both pass. Only the latter satisfies the presence predicate |
| Extra fields | Accepted and retained in payload, absent from the projection |

A [CHECK](https://www.postgresql.org/docs/17/ddl-constraints.html) normally accepts unknown. A CHECK on extracted text alone can also accept a number coerced to text. The example tests the JSON kind before relying on extraction. Generated currency is catalog-nullable despite the stronger invariant implied by the CHECK. Preserve both facts. PostgreSQL 17 [generated columns](https://www.postgresql.org/docs/17/ddl-generated-columns.html) are stored and subject to expression restrictions.

JSONB normalizes input. Object key order and duplicate keys cannot be recovered, and PostgreSQL has encoding and numeric-range limits. If duplicate keys must be rejected, validate the original bytes before parsing. Do not equate transport validation with validation of stored values. Avoid lossy conversion of large numbers in a JavaScript client.

### Three implementation choices

1. **Portable application validation.** Validate against [JSON Schema 2020-12](https://json-schema.org/draft/2020-12/json-schema-validation). Set enforcement to external. Direct SQL writers bypass it. Record the validator and whether format is asserted. Resolve references offline from a pinned bundle.
2. **Core PostgreSQL checks.** Use explicit predicates for a documented subset, as in the example. Bind each native claim to an actual constraint. Reject unsupported translations, including unsupported regular expressions or array quantifiers. If only some rules are enforced, annotate the document as external and list native checks independently. A finite fixture suite establishes examples of agreement, never universal equivalence.
3. **Extension-backed checks.** Where approved, [pg_jsonschema](https://github.com/supabase/pg_jsonschema) exposes `jsonb_matches_schema(schema json, instance jsonb)`. Pin version, schema-qualified function, privileges, supported dialect and reference behavior. Embed a reviewed immutable schema literal in a CHECK and require IS TRUE. Revalidate after semantics change. This path was not executed. Avoid CHECK functions that read mutable rules from another table.

Use a domain over jsonb for a genuinely shared database-level invariant. A schema component alone carries no SQL type identity. For versioned events, require a discriminator and define disjoint branches with explicit schema versions. Keep old readers and stored rows in scope when tightening the write contract.

## Query and index design

| Need | Candidate | Qualification |
|---|---|---|
| Exact buyer lookup or ordering | B-tree on `(payload #>> '{buyer,id}')` | Same text expression and compatible collation required. Add uniqueness only if demanded |
| Containment and suitable JSONPath predicates | GIN jsonb_path_ops | Supports @>, @? and @@ for indexable conditions. Empty structures lack normal value entries |
| Top-level key existence | GIN jsonb_ops | Also supports ?, ?& and ?\|. The sample path_ops index cannot serve these operators |
| Repeated nested existence test | Expression GIN on `(payload -> 'tags')` with jsonb_ops | Index the expression receiving the operator |
| Aggregation, foreign key or stable typed API | Generated column or normalized relation | Consider storage, write amplification, invalid casts and update restrictions |

[Expression indexes](https://www.postgresql.org/docs/17/indexes-expressional.html) create dependencies on exact semantics. Index existence never guarantees a chosen plan. Check representative cardinality and EXPLAIN separately. Never infer document validation from an index.

## Import and comparison

[inspect.sql](inspect.sql) binds a schema name as $1. It reads columns, defaults, generated expressions, identity flags, ordered enum labels, constraints, index ownership and views using [system catalogs](https://www.postgresql.org/docs/17/catalogs-overview.html) and [deparsing functions](https://www.postgresql.org/docs/17/functions-info.html). It is deliberately scoped to this example. In PG17, inspect attnotnull separately from [pg_constraint](https://www.postgresql.org/docs/17/catalog-pg-constraint.html). A unique supporting index belongs to its constraint. An independent unique index remains a separate object.

Import the SQL facts first. Match declared resources by resolved identity. Mark an unrecognized predicate opaque and retain its SQL. Neither sampled rows nor arbitrary CHECK expressions reconstruct the original JSON Schema. Keep component IDs, docs, client serialization and semantic path names in the source document. Capture convalidated separately from enforcement on new writes. Use pg_depend plus expression analysis for dependency discovery and report dynamic SQL as unresolved.

| Change | Writers | Readers and stored data |
|---|---|---|
| Require memo | Older writers can fail | Check historical rows before validating |
| Permit another currency | Widens writes | Exhaustive switches and the result enum can fail |
| Rename buyer.id | Breaks old writes | Update the expression index, CHECK, view and consumer predicates together |
| Drop the GIN index | Usually same accepted values | Potential latency regression, separate from shape compatibility |
| Change view privileges or RLS | Role-dependent | Result visibility can change with identical row schemas |

## Reproduce

From this directory with Node.js, install isolated test dependencies and run the test. No server or existing database is used.

```sh
deps=$(mktemp -d)
npm install --prefix "$deps" --ignore-scripts --no-audit --no-fund ajv@8.20.0 yaml@2.9.1 @electric-sql/pglite@0.3.14
NODE_PATH="$deps/node_modules" node verify.cjs
```

Observed with embedded PostgreSQL 17.5. Five declaration documents passed structural validation. Removing the native enforcement reference failed as intended. Four accepted and eighteen rejected JSON documents matched both validators. SQL NULL failed independently. The harness also exercised a bound query, generated currency, index definitions and catalog import. It checks selected expression agreement between handwritten SQL and YAML. It does not generate DDL or prove complete round-trip fidelity.

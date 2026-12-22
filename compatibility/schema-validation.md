# DBAPI 0.1.0 validation audit

The [standalone schema](../dbapi.schema.json) passed strict Ajv compilation under JSON Schema Draft 2020-12. No unexpected failures remained after the corrections below. The [specification](../SPEC.md) was unchanged during this audit.

## What was checked

| Input | Result | Validation boundary |
|---|---:|---|
| DBAPI entry files | 72 passed | 37 provider profiles, 16 other examples, 18 proof-of-concept documents and one analytics document. Each passed as authored, composed, expanded and compacted. The CLI checked the resolved revision and the audit checked compact round trips. |
| Included files | 3 passed | Checked as components or operations in isolation and through their entry document. |
| Examples embedded in the schema | 1,445 passed at 1,255 locations | Each value was checked against its own subschema. Both root examples also passed semantic validation. Counts include repeated use of shared definitions. |
| Guides, specification and PoC Markdown | 49 passed | Six full documents and 43 structural fragments, including Flyway and Liquibase. |
| Compatibility Markdown | 290 blocks accounted for | 23 comment-only blocks, 21 historical structural passes, 16 historical rejections, 222 semantic passes with context and eight expected semantic failures. |

The compatibility audit supplies omitted owner, provider and reference context for illustrations. The [foreign key comparison](foreign-key-options.md) deliberately retains obsolete alternatives. The eight negative examples cover six missing parents (G09), a wildcard interpreted as a literal member (G07) and invalid index keys (G15). The tests require the expected errors. These examples should not be copied as complete valid documents.

## Corrections

| Location | Finding and resolution |
|---|---|
| [Schema generator](../tools/schema.cjs) | Replaced permissive declaration handling with 82 documented definitions. Covered compact and expanded records, type declarations, indexes, constraints, operation parameters, results, components, native payloads and grouped extensions. The audit checks annotations on definitions and public fields. |
| [Constraint rules](../tools/schema/constraints.cjs) | A single unnamed field could be mistaken for a constraint named `fields`. Use a property flag for the unnamed key or `primaryKey: {fields: {fields: [id]}}` for the physical name. Added positive and negative regression tests. |
| [Validator](../lib/validate.cjs) | Validate structure before and after expansion so normalization cannot hide malformed shorthand. Literal null, false and empty strings remain data where allowed. |
| [Supabase](../examples/supabase/schema.dbapi.yaml) | Added the missing policy mode to the source generator and example. |
| [Redis key pattern](simplification/README.md) | Completed the key pattern example with the template parameter and storage declaration. |
| [Architecture examples](architecture-c-options.md) and [gap examples](gap-examples.md) | Six operation examples omitted read dependencies. Added the missing links in Markdown and corresponding HTML. |

## Limits and interpretation

Use the editor schema for shape, alternatives and local combinations. Use the CLI for composition, pointer resolution, identity, ordered membership, foreign key targets and operation bindings. A fragment cannot demonstrate that its remote target exists. Embedded JSON Schemas retain their dialect. The CLI checks the supported 2020-12 schema syntax. Neither pass executes commands or certifies vendor expressions, runtime privileges or adapter completeness.

Where the specification describes a concept without a closed provider vocabulary, the implementation accepts provider strings for type kind, ordering and routing keys, membership inheritance and role assumption. Membership delegation uses a boolean `adminOption`. A `secretRef` is an opaque identifier. These are implementation choices for review. A provider adapter must check its own supported values.

The [48 discovery cases](discovery-48.md) measure a separate question. A valid declaration may contain facts that the original evidence cannot reveal. The remaining 30 cases comprise 12 name origins, four missing parents, eight incomplete property inventories and six requiredness decisions. The physical-schema scope uses 3,738 applicable pairs with a 60% PostgreSQL weight. Embedded engines covered PostgreSQL, SQLite, H2 and DuckDB. Other profiles used fixtures.

## Repeat the audit

Run from the DBAPI checkout with dependencies installed.

```sh
pnpm run build:schema
pnpm run test:schema
node tools/audit-schema.cjs --json
pnpm run test:discovery
pnpm test
```

The [file audit](../tools/audit-schema.cjs) compares the checked-in JSON to the generator. The [guide audit](../tools/audit-markdown.cjs) and [compatibility audit](audit-examples.cjs) inspect fenced snippets. The JSON command lists files and reports the location of each unexpected issue.

# Simplifying property types

Historical 0.3.0 experiment. The [0.4.0 decision](vendor-only.md) removes the logical alternatives discussed here. This probe uses frozen inputs and a copy of the original SQL generator.

| Design | PostgreSQL bigint | Named enum | Trade-off |
| --- | --- | --- | --- |
| A · Logical scalar | `type: {logical: integer, native: bigint}` | `type: "#/enums/State"` | Easy logical-only declarations. Exact storage usually needs an object. |
| B · Native scalar | `type: bigint` | `type: "#/enums/State"` | Short catalog exports. Generic readers need a provider mapping for the logical category. |
| C · Always tagged | `type: {native: bigint}` | `type: {ref: "#/enums/State"}` | Explicit grammar, more nesting for every column. |

Recommend B for migration fidelity and concise reviews. Keep **one authored field**. Expose a resolved descriptor with logical type, exact native spelling and referenced declaration to tooling. The three facts can still matter independently.

## Recommended syntax

```yaml
# PostgreSQL
id: {type: bigint}
amount: {type: "numeric(12,2)"}
state: {type: "#/enums/State"}
external_state: {type: "./shared.yaml#/enums/State"}
payload:
  type: {native: jsonb, logical: object}
  document:
    schema: "#/components/schemas/Payload"

# ClickHouse
created: {type: "DateTime('UTC')"}
tags: {type: "Array(String)"}
note: {type: "Nullable(String)", nullable: true}

# Redis
buyer:
  type: {native: bytes, logical: string}
  serialization: {encoding: utf8}

# Logical-only field, e.g. a DynamoDB non-key attribute
comment: {type: {logical: string}}
```

These are independent snippets. The document schema and validation policy remain separate. Use the existing false defaults. Keep nullable explicit when the native declaration permits null. Keep items and facets when they convey additional constraints. The experiment retains all existing facets and item declarations.

## Resolution and compatibility

1. A scalar matching a DBAPI URI reference with a JSON Pointer fragment resolves against the containing file. All other scalar strings denote exact native syntax, including spelling, quoting, precision and nested modifiers. Use the object form with native for a literal that resembles a reference. Never interpret a plain name as a local reference.
2. In object form, logical, native and ref are independently optional with at least one present. Prefer the shortest lossless form. For example, use `type: {ref: "#/enums/State", native: '"sales"."order_state"'}` when exact quoting must survive. Check consistency with the resolved name. Preserve the reference even if the native name appears unique.
3. Derive a logical category only under an unambiguous mapping for the provider and version. Keep jsonb unconstrained unless a logical contract is declared. An unknown native type survives verbatim with unresolved semantics. A logical-only integer never authorizes selecting a physical width. Flag unresolved operations that need the missing information.
4. Resolve named types with their owning namespace and actual name. A reference can replace the physical spelling only when reconstruction is exact. Reject contradictory modifiers, unresolved required references and cycles in aliases. Keep provider expressions opaque when no parser is available. Preserve existing wire serialization independently.
5. Introduce this grammar behind a new version. In 0.3.0, a lone `type: integer` is logical. In B it would be native. Never guess the document version. Support dual readers and a 0.3.0 export adapter. Normalize before diffing. Retain all named dependency edges and update pointers targeting changed descriptor fields. Leave JSON Schema, database.type and unrelated fields untouched.
6. Apply first to property descriptors and nested items. Test domains, routine signatures, sequence types and external references separately before expanding scope. Existing consumers such as the viewer and Flyway generator need a shared resolver before adopting B.

## Evidence

Run `node analytics/type-design/probe.cjs` from dbapi after installing the existing dependencies. The [probe](probe.cjs) packs property types, serializes YAML, reads it back and expands the result. It checks full structural equality against each input and regenerated SQL against the stored Flyway outputs.

| Corpus | Result |
| --- | ---: |
| Example documents across 13 providers | 15/15 |
| Flyway snapshots across PostgreSQL and ClickHouse | 4/4 |
| Generated Flyway files identical byte for byte | 8/8 |
| Native scalars | 89 |
| Named pointers | 3 |
| Logical-only objects | 2 |
| Explicit combinations | 7 |

92 of 101 property and item occurrences used a scalar. Repeated snapshots count separately. This measures the sample's syntax, not market-weighted database compatibility. The probe uses a small mapping table and local PostgreSQL enums. It does not test external type imports, arbitrary vendor grammars, all 37 engines or consumer migration. Keep the explicit object fallback whenever exact reconstruction cannot be proven.

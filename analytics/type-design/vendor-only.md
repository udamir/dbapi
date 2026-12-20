# DBAPI 0.4.0 decision · Vendor types only

[Specification](../../SPEC.md#property-descriptors) · [Examples](../../examples/README.md) · [Previous experiment](README.md) · [Flyway results](../../poc/flyway/README.md)

Use one database type per declaration. A literal is interpreted by the selected database and version. A global pointer identifies a declared database type. An absent type means the provider has no declared type for this field or discovery is incomplete. Incomplete discovery must be reported.

## Trade-offs for schema review and automation

| Task | Vendor-only declarations | Expanded generic types | Decision |
| --- | --- | --- | --- |
| Review storage changes | Reviewers see exact width, timezone, modifiers and column type. Alias changes may create noise. | Easier to compare value categories. Two distinct storage types can collapse. | Compare the raw declaration first. Suppress alias noise only with provider evidence. |
| Generate migrations | DDL can reuse an exact type expression. Dialect parsing is still needed for safe edits. | Requires forward and reverse mappings for each type and modifier. | Preserve source or catalog spelling. Treat imported SQL as untrusted until reviewed. |
| Compare providers | Identical names may mean different things. Similar types can have different names. | Shared numeric and string categories enable more comparisons. | Derive comparison metadata in the adapter. Report unknown equivalence. |
| Validate workflow inputs | Storage alone rarely describes the request. | Generic categories provide an initial shape, but still miss wire rules. | Use explicit JSON Schema and serialization. |
| Generate test values | Needs provider knowledge or a contract. | Easier for common primitives. | Prefer declared request schemas and fixtures. Do not invent a value for an unknown type. |
| Support new extensions | Exact expressions can be preserved immediately. Dependencies inside expressions may need explicit pointers. | New vocabulary or a fallback is needed. | Keep unknown expressions intact and flag missing adapter support. |
| Change vendors | Requires translation, including signedness, length units and time semantics. | More portable where mappings are provably equivalent. | Require an explicit mapping before emitting another dialect. |

## Separate storage and validation

A PostgreSQL column declares its real width. The operation declares what clients may send. A text column alone gives no evidence that the application requires an email address.

```yaml
tables:
  Customers:
    properties:
      email: {type: "varchar(255)"}
      balance: {type: "numeric(12,2)"}
      state: {type: "#/enums/State"}
      profile: {type: jsonb}
components:
  schemas:
    Email: {type: string, format: email, maxLength: 255}
```

This excerpt assumes a declared State enum. Bind a command parameter using `schema: "#/components/schemas/Email"`. Configure format validation explicitly when email enforcement matters. An application constraint belongs in the contract even if it matches the column limit today. Review the two independently if a migration widens the column.

For ClickHouse, keep `UInt64`, `Array(String)` and `LowCardinality(String)` intact. Preserve `nullable: true` alongside `Nullable(String)` under the existing nullability rule. For DynamoDB non-key values without a declared storage type, omit type and retain their serialization and command contracts. MongoDB's BSON `string` and ClickHouse's `String` are provider spellings.

## Evidence and limits

Run `npm test` from the dbapi directory. The [comparison](verify-vendor.cjs) checks the 15 example documents and four Flyway snapshots against [frozen 0.3.0 inputs](fixtures-03/). It covers 98 directly declared properties across these files, counting each snapshot separately. The split SQLite workflow is checked separately. Nested element declarations already contained in Array(String) are excluded from this count.

| Check | Result |
| --- | --- |
| Physical spellings retained as literals | 93 |
| Named pointers resolving to the former qualified spelling | 3 |
| DynamoDB application fields without physical declarations | 2 |
| Components, operations, property document links and serialization | Unchanged |
| Generated Flyway files compared with 0.3.0 | 8 of 8 byte-identical |

The live PostgreSQL and ClickHouse tests matched the original captured catalogs for fresh installations and upgrades. Their original data-history limitations remain. Run `npm run test:flyway:offline` to check current SQL and `node analytics/type-design/probe.cjs` to compare with the archived generator. The [0.4.0 matrix](../../compatibility/DBAPI-0.4.0-three-measures.xlsx) estimates coverage for 37 providers. Only the two Flyway fixtures have live round-trip results here.

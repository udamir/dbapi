# Native definitions and extensions · design options

> Historical 0.4.0 design analysis. The [adopted 0.1.0 syntax](../../../SPEC.md#native-definitions) uses a single language/value pair and extensions grouped by kind. Earlier alternatives below are retained for comparison.

[Proposal](proposal.md) · [Current 0.4.0 rules](../../../SPEC.md#native-definitions) · [All 46 findings](register.md)

**Recommendation B.** Use a named map of definitions everywhere. An extension is a named object with its own identity using the same map. One parser handles both. Only the vendor adapter interprets the payload. This is a design choice for review. The examples in the earlier proposal use A.

## Which structure?

| Option | On an existing entity | On an extension in objects | Main benefit | Main cost |
|---|---|---|---|---|
| A · Compatible | Single native descriptor or nativeFragments map | kind, extension.handler, extension.version and single native | Smallest change to 0.4.0 for single definitions | Two shapes for readers and pointers. Kind and handler can disagree |
| **B · Named map** | native.&lt;key&gt; | Qualified kind, version and native.&lt;key&gt; | Same stable paths for one or many clauses, including extension bodies | Extra key and explicit order for ordered fragments. Existing paths change |
| C · Ordered list | native[] | Qualified kind, version and native[] | Order is inherent | Inserting one member changes later JSON Pointers even with stable IDs |
| D · Single descriptor | native | Qualified kind, version and native | Compact and uniform. Existing native paths survive | Multiple independent clauses require replacing the whole definition |
| E · Unified entries | definitions.&lt;key&gt; | Same entries, distinguished by kind | One container and one iteration model | Mixes clauses with independent resources. Requires new root and ownership rules |

A–E are alternative encodings of the same two concepts. The next examples use a ClickHouse refresh fragment and a Redis search index in separate documents. Examples are excerpts. No command is executed on load.

### A · Compatible

```yaml
native:
  mode: fragment
  clause: refresh
  language: sql
  origin: source
  text: REFRESH EVERY 1 HOUR APPEND
---
objects:
  OrdersSearch:
    kind: searchIndex
    extension: {handler: redis.searchIndex, version: "1"}
    native:
      mode: complete
      language: redis
      origin: source
      text: "FT.CREATE ix ON HASH PREFIX 1 order: SCHEMA total NUMERIC"
```

For multiple clauses A replaces native with nativeFragments and optional fragmentOrder. See [the earlier example](proposal.md#multiple-clauses--x02).

### B · Named map

```yaml
native:
  Refresh:
    clause: refresh
    language: sql
    origin: source
    text: REFRESH EVERY 1 HOUR APPEND
---
objects:
  OrdersSearch:
    kind: redis.searchIndex
    version: "1"
    name: ix
    native:
      Definition:
        language: redis
        origin: source
        text: "FT.CREATE ix ON HASH PREFIX 1 order: SCHEMA total NUMERIC"
```

The key is a stable review address. It has no DSL meaning. The clause selects a grammar position. Omitting clause means a complete definition. A fragment key may be renamed without changing the insertion point. Treat an unrecognized or missing clause as an error if its payload fails the full-definition grammar.

### C · Ordered list

```yaml
native:
  - id: refresh-policy
    clause: refresh
    language: sql
    origin: source
    text: REFRESH EVERY 1 HOUR APPEND
---
objects:
  OrdersSearch:
    kind: redis.searchIndex
    version: "1"
    native:
      - language: redis
        origin: source
        text: "FT.CREATE ix ON HASH PREFIX 1 order: SCHEMA total NUMERIC"
```

### D · Single descriptor

```yaml
native:
  mode: fragment
  clause: refresh
  language: sql
  origin: source
  text: REFRESH EVERY 1 HOUR APPEND
---
objects:
  OrdersSearch:
    kind: redis.searchIndex
    version: "1"
    native:
      mode: complete
      language: redis
      origin: source
      text: "FT.CREATE ix ON HASH PREFIX 1 order: SCHEMA total NUMERIC"
```

### E · Unified entries

```yaml
definitions:
  Refresh:
    kind: fragment
    clause: refresh
    language: sql
    origin: source
    text: REFRESH EVERY 1 HOUR APPEND
---
definitions:
  OrdersSearch:
    kind: redis.searchIndex
    version: "1"
    language: redis
    origin: source
    text: "FT.CREATE ix ON HASH PREFIX 1 order: SCHEMA total NUMERIC"
```

## B · Complete field inventory

A physical DBAPI entity or named member can carry native. An extension uses objects at the document root for independent resources or inside the physical parent for owned resources. The placement conveys containment. The ordinary owner field still identifies a principal.

| Field | Cardinality or values | Meaning |
|---|---|---|
| native | Optional nonempty map on ordinary owners. Required on extension objects | One complete entry or one or more fragments. A physical extension requires one complete entry |
| nativeOrder | Optional ordered list of global pointers, required when fragment order is significant and cannot be inferred | Cover each sibling exactly once. Never depend on YAML map order |
| native.&lt;key&gt;.id | Optional document-unique string | Stable identity across key changes |
| .clause | Optional nonempty provider grammar identifier | Present for a fragment. Absent for a complete definition. No generic vendor clause enum |
| .language | Required open string | Grammar or representation, e.g. sql, json, bson, redis, cypher, edn. Resolve using database type, version, owner and extension kind |
| .origin | Required source, catalog or authored | Provenance. A provenance-only change does not cause physical DDL |
| .text | One payload | Exact source string including whitespace where significant |
| .value | One payload | Vendor-native structured value, including arrays, scalar false, empty string and explicit null |
| .bytes | One payload | Base64 string when exact binary preservation matters |
| .encoding | Required only with bytes, base64 | Transport encoding |
| .mediaType | Optional with bytes | Format hint for the adapter |
| .dependsOn | Optional global pointer list | Verified prerequisites of this entry. Union with owner dependencies and inferred dependencies |
| objects.&lt;key&gt;.kind | Required qualified string | Handler identity such as redis.searchIndex. Resolve from a trusted local registry |
| objects.&lt;key&gt;.version | Required string | Extension contract version. Database version and installed module version remain separate |
| objects.&lt;key&gt;.native | Required | Same native grammar as above. The extension supplies its own complete definition |
| objects.&lt;key&gt;.id, name, namespace, catalog | Optional | Existing stable identity, physical name and scope rules |
| objects.&lt;key&gt;.description, comment, owner, dependsOn, actions | Optional | Existing entity metadata and global references. Actions default to none |
| objects.&lt;key&gt;.objects | Optional | Separately addressable owned extensions, recursively. Never duplicate a child already managed inside an authoritative payload |

No handler field is needed in B. Resolve the qualified kind and contract version against the database context. No generic options bag carries vendor behavior. Defaulting stops at the payload boundary. Count payload keys by presence, including null. Original bytes or text take precedence when decoding would lose order, duplicate keys, numeric precision or vendor BSON types.

### Ordered fragments on an existing owner

```yaml
tables:
  Orders:
    properties:
      code:
        type: varchar(32)
        native:
          Visibility:
            language: sql
            origin: source
            clause: visibility
            text: INVISIBLE
          Description:
            language: sql
            origin: source
            clause: comment
            text: "COMMENT 'internal'"
        nativeOrder:
          - "#/tables/Orders/properties/code/native/Description"
          - "#/tables/Orders/properties/code/native/Visibility"
```

This illustrates a preserved MySQL declaration. Prefer the existing common comment when it preserves the complete meaning. The dialect adapter validates clause positions before emission. A complete definition excludes simultaneous fragments on that owner.

### Structured payload on an extension

```yaml
objects:
  CurrentLogs:
    kind: opensearch.indexAlias
    version: "1"
    name: current
    dependsOn: ["#/collections/Logs1", "./logs.yaml#/collections/Logs2"]
    native:
      Definition:
        language: json
        origin: catalog
        value:
          logs_1:
            aliases:
              current: {}
          logs_2:
            aliases:
              current: {is_write_index: true}
```

The payload uses the [OpenSearch alias grammar](https://docs.opensearch.org/latest/api-reference/alias/get-alias/). A test can inspect `#/objects/CurrentLogs/native/Definition/value/logs_2/aliases/current/is_write_index`. Strings inside payloads retain vendor semantics. Never rewrite a DSL symbol as a DBAPI pointer.

### Independent choices within any structure

| Decision | Alternatives | Recommendation for B |
|---|---|---|
| Complete versus fragment | Explicit mode, infer from clause, separate fields | Infer from clause. Validate grammar before accepting |
| Extension dispatch | Separate kind and handler, qualified kind, implicit database lookup | Qualified kind plus version. Never fetch code from a declaration |
| Payload representation | Text only, structured only, tagged union | Exactly one of text, value, bytes. No additional discriminator |
| Where to store content | Inline, external DBAPI document, raw file URI | Inline or existing DBAPI document composition with global pointers. No implicit file reads |
| Failure policy | Drop, preserve, reject | Preserve unknown grammar for review. Block generation until verified |
| Multi-part resource | Several fragments, one complete definition, several owned resources | One complete definition per extension. Split separately managed resources only when their identity and ownership are real |

### Migration and checks

1. Read 0.4.0 by its document version. Wrap complete native under Definition and a single fragment under a stable key. Preserve existing keyed fragments and rewrite fragmentOrder to nativeOrder. Remove mode only after checking clause consistency.
2. Resolve a qualified extension kind only through a known mapping. Require an explicit compatible contract version. Preserve unresolved data and report it. No implicit handler execution.
3. Rewrite known incoming global pointers including external documents in scope. Report external consumers outside scope. A stable ID helps match a rename but cannot repair an external pointer by itself.
4. Reject empty maps, multiple payloads, duplicate order entries, mixed complete and fragment entries, conflicting common projections and unsupported grammar. Preserve literal false and null. Verify that changing a sibling does not change any other member pointer.
5. Keep review, discovery and generation separate. A complete body can be preserved without a parser, but semantic member review and generation require a verified dialect adapter.

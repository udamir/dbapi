# dbapi#001 Node-free entry for @dbapi/tools: requirements

Origin: api-viewer-next#010 (DBAPI support in api-doc-viewer). The viewer must run DBAPI tooling in a browser Web Worker. `@dbapi/tools` today is Node-only: it imports node:module, util, fs, path and url, Ajv compiles the 494 KB schema at load, and the build target is node24. The helpers the viewer needs are internal. Evidence: `api-viewer-next/temp/roadmap/010-dbapi-support/work/analysis-dbapi.md` F1 and F2.

Owner decision, 2026-12-22: "prepare requirements for dbapi repo in separate design, it should be node-free, but it should not cover resolvers". This task is designed separately with `/kanban:design`, and api-viewer-next#010 depends on it. The provider/consumer link could not be recorded with `kanban link`, because the helper does not parse the nested project path `aspec-next/dbapi`.

## R-01 Node-free entry
A public entry, for example `@dbapi/tools/browser` or a separate package, with no Node built-ins (no fs, path, module, url or util) and no `createRequire`. It runs unchanged in a browser, in a Web Worker and in Node.
- AC: a test bundles the entry for the browser and fails on any Node built-in import.
- AC: the existing `.` entry and its Node API (`validateFile`, adapters) are unchanged.

## R-02 Validation without a runtime schema compile
The entry exports document validation, `validateDocument(value)`, with the same results as today. It must not compile the 494 KB JSON Schema with Ajv at load. Use a precompiled or standalone validator generated at build time, or an equivalent.
- AC: for every example in `examples/`, the results match the Node entry exactly, including errors and their pointers.
- AC: load and first-validate time and the gzip size of the entry are measured and recorded.
- AC: CSP-safe: no `new Function`/`eval` at runtime. The PoC found today's source needs `unsafe-eval` through Ajv (api-viewer-next/temp/poc-dbapi/out-a1-csp-negative.txt).
- AC: the gzip size is recorded against the PoC baseline of 203 KB for today's source bundled for a worker with assert and util aliases (poc-dbapi-load.md F1).

## R-02a Validation of a document composed by the consumer
The consumer composes split documents itself (R-05), so `validateDocument` must accept a document whose `include:` entries the consumer has already inlined. File-relative pointers (`./shared.yaml#/…`) must not fail. Either an option lets the consumer supply a lookup callback for pointers outside the document, which keeps resolution in the consumer, or such pointers are reported as unchecked rather than invalid.
- AC: the `split` example, composed by a test-side helper, validates with the same result as `validateFile` on it.
- Evidence: the PoC A5 found that pre-composing and then calling `validateDocument` fails on file-relative pointers (poc-dbapi-load.md F5).

## R-03 Compact expansion and normalization exported
The entry exports, as public and typed functions:
- `expand`: compact declarations to the full form, currently internal in `src/internal/compact.mjs`;
- `normalize`.
- AC: both are pure and have no I/O; their output equals the Node entry's on every example.

## R-04 Model metadata for consumers
The entry exports the metadata a renderer needs and the spec does not give:
- the list of declaration kinds, each with its singular name and display title (for example `tables` → `table`, "Table");
- which kinds carry properties or parameters;
- the expression fields and their default language.
- AC: the list covers every root kind in SPEC.md and every `extensions.<plural>` kind in the examples.
- AC: the metadata also gives `referencePositions` (path patterns over the expanded tree where a string is a global pointer, taken from the schema's pointer, schemaLocation and pointer-valued type positions) and `vocabulary` (the 0.1.0 schema's property names, `$defs` names and enum values). Requested by api-viewer-next#010 design § Cross-project contract C-4 (Q-09).
- The consumer contract in full is api-viewer-next/temp/roadmap/010-dbapi-support/design.md § Cross-project contract (C-1 to C-7): input to this task's design.

## R-05 Out of scope (owner)
- Resolvers. The entry does not resolve `include:` directives, file references (`./x.yaml#/…`) or `#/` pointers, and does not load files. The consumer composes and resolves documents itself, from files it already holds.
- Native adapters (`fromNative`, `toNative`, providers) and the Flyway and Liquibase packages.
- Example generation. The viewer generates examples itself.

## R-06 Packaging
- The entry is in the package `exports` with types, and ships ESM.
- `engines` and the build target allow browsers.
- Publishing happens only on the owner's instruction (standing rule 7). Until then the consumer links the workspace build, the way api-viewer-next#009 handles `@api-spec/lint` (D-23).

## Assumptions (Q-nn)
- Q-01 "Resolvers" means include, file-reference and pointer resolution. Validation, expansion and normalization stay in scope.
- Q-02 Whether the entry is a subpath of `@dbapi/tools` or a new package (for example `@dbapi/core`) is a design decision.
- Q-04 R-02a: a lookup callback the consumer supplies is not a resolver in this package, so it is in scope. The owner may rule otherwise.
- Q-03 The target is spec version 0.1.0, as in branch `rc`.

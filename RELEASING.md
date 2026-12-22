# Release checklist

The checkout stays private. Publish only the inspected tarball from `release/`. It contains the built CLI, ESM and CommonJS libraries, TypeScript declarations, specification, validation schema, README and distribution manifest. The archive includes the MIT license. It excludes development dependencies, migration fixtures, editor assets, repository scripts and local tarballs.

## Before packing

1. Confirm the npm name and version in `package.json`, registry access and the MIT copyright notice in `LICENSE`.
2. Update the installation commands and release notes. The package version identifies the software release. The `dbapi` constant in the schema identifies the document format.
3. Start from a reviewed checkout with Node.js 24 or newer and the pnpm version pinned in `packageManager`. The two local review libraries are needed only to build and test the checkout.

## Build and inspect

```sh
pnpm install --frozen-lockfile
pnpm release:pack
pnpm test:tarball
```

The pack command runs type checking, builds the bundles, tests the package entry points, executes conversion and schema regressions, builds the documentation and creates an archive and SHA-256 checksum. The archive test verifies that checksum and installs the archive in a temporary project with scripts disabled and development dependencies omitted. It tests all three adapters, the executable, JSON Schema subpath, imports and both TypeScript module modes. It needs npm registry access or cached dependencies.

For a release with adapter changes, run the engine checks described in [the guide](docs/guide.md) and [the adapter plan](docs/adapters.md). Run `pnpm test:portal` for the Chrome smoke test. Rebuild the offline viewer with `pnpm viewer` and run `pnpm test:viewer` and `pnpm test:browser`.

```sh
cd release
archive=dbapi-spec-0.1.0.tgz
shasum -a 256 -c "$archive.sha256"
tar -tzf "$archive"
tar -xOf "$archive" package/package.json
npm publish "./$archive" --access public --dry-run
```

Check the exact filename, version, contents, CLI path, registry and tag. An npm dry run does not reserve the name or establish publish permissions. Rebuild and retest after any source, license or manifest change.

## Publish after approval

From `release/`, authenticate with the intended npm account and check the registry. Run `npm whoami` and `npm config get registry`. Publish the exact tested archive with `npm publish "./$archive" --access public` only after release approval. The default npm tag is `latest`. Use a separate tag for prereleases.

Verify the published version with `npm view @dbapi/spec@0.1.0 version dist.integrity`. Match the registry integrity to the SHA-512 value printed by the packer and test installation by version in a clean project.

# Local review libraries

These are npm packs of the feature branches, included so a clean install can run before registry publication. Install with `npm ci --legacy-peer-deps`. The prototype also uses api-doc-viewer, which pins an older transitive diff engine. The VitePress review page uses the new packages directly.

To refresh, build api-smart-diff with `pnpm run build` and pack it with `npm pack --ignore-scripts`. Update the viewer workspace's file override to the new tarball, run pnpm install, rebuild the viewer and pack it the same way. Copy both packs here and install them together as local dev dependencies. Verify both lockfiles and rerun the portal smoke test. When the versions are published, remove the viewer workspace override and replace both file dependencies with their published versions.

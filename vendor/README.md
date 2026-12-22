# Local review libraries

The portal uses local npm packages for DBAPI comparison and review. Install with `pnpm install --frozen-lockfile`. The pnpm workspace pins the same local api-smart-diff build for the viewer and VitePress review page.

To refresh, build api-smart-diff with `pnpm run build` and pack it with `npm pack --ignore-scripts`. Update the viewer workspace's file override to the new tarball, run pnpm install, rebuild the viewer and pack it the same way. Copy both packs here and install both as development dependencies. Verify the pnpm lockfile and rerun the portal smoke test. When the versions are published, remove the viewer workspace override and replace both file dependencies with their published versions.

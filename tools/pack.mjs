// Publish the inspected tarball only. The development checkout remains private.
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import {
  chmodSync,
  copyFileSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { resolve, join } from "node:path";
import { tmpdir } from "node:os";
import assert from "node:assert/strict";
import source from "../package.json" with { type: "json" };
import schema from "../dbapi.schema.json" with { type: "json" };

const output = resolve("release");
const stage = mkdtempSync(join(tmpdir(), "dbapi-pack-"));
const fields = [
  "name",
  "version",
  "description",
  "license",
  "repository",
  "homepage",
  "bugs",
  "keywords",
  "engines",
  "main",
  "module",
  "types",
  "exports",
  "bin",
  "dependencies",
  "publishConfig",
];
const manifest = Object.fromEntries(fields.map((k) => [k, source[k]]));
assert.equal(schema.properties.dbapi.const, "0.1.0");
assert(!Object.values(manifest.dependencies).some((v) => /^(file|link|workspace):/.test(v)));
const files = [
  "README.md",
  "SPEC.md",
  "dbapi.schema.json",
  "dist/index.cjs",
  "dist/index.mjs",
  "dist/index.d.cts",
  "dist/index.d.mts",
  "dist/dbapi.cjs",
];
assert.equal(manifest.license, "MIT");
files.push("LICENSE");
try {
  mkdirSync(output, { recursive: true });
  mkdirSync(join(stage, "dist"));
  for (const file of files) copyFileSync(file, join(stage, file));
  chmodSync(join(stage, manifest.bin.dbapi), 0o755);
  writeFileSync(join(stage, "package.json"), JSON.stringify(manifest, null, 2) + "\n");
  const [packed] = JSON.parse(
    execFileSync("npm", ["pack", "--json", "--ignore-scripts", "--pack-destination", output], {
      cwd: stage,
      encoding: "utf8",
    }),
  );
  assert.deepEqual(packed.files.map((f) => f.path).sort(), [...files, "package.json"].sort());
  const hash = createHash("sha256")
    .update(readFileSync(join(output, packed.filename)))
    .digest("hex");
  writeFileSync(join(output, packed.filename + ".sha256"), hash + "  " + packed.filename + "\n");
  console.log(packed.id, packed.filename, packed.size, "bytes", packed.integrity);
} finally {
  rmSync(stage, { recursive: true, force: true });
}

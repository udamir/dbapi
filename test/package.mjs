import assert from "node:assert/strict";
import { readFileSync, mkdtempSync, rmSync } from "node:fs";
import { createRequire } from "node:module";
import { execFileSync } from "node:child_process";
import { join } from "node:path";
import { tmpdir } from "node:os";
import * as esm from "@dbapi/spec";
const cjs = createRequire(import.meta.url)("@dbapi/spec");
const dir = mkdtempSync(join(tmpdir(), "dbapi-package-"));
const cli = (...args) =>
  execFileSync(process.execPath, ["bin/dbapi.cjs", ...args], { encoding: "utf8" });
try {
  for (const api of [esm, cjs]) assert.equal("compare" in api, false);
  assert.doesNotMatch(cli("--help"), /dbapi compare/);
  for (const [provider, file] of [
    ["postgresql", "enum.sql"],
    ["clickhouse", "materialized.sql"],
    ["redis", "redis.redis"],
    ["redis", "inventory.lua"],
  ]) {
    const source = "docs/samples/" + file;
    const doc = join(dir, file + ".yaml");
    const full = join(dir, file + ".json");
    cli("from-native", provider, source, "-o", doc);
    cli("normalize", doc, "--json", "-o", full);
    const restored = cli("to-native", full);
    for (const api of [esm, cjs]) {
      const original = api.fromNative(provider, readFileSync(source, "utf8"));
      assert.deepEqual(api.normalize(original), JSON.parse(readFileSync(full, "utf8")));
      assert.equal(api.toNative(original), restored);
      assert.deepEqual(api.normalize(api.fromNative(provider, restored)), api.normalize(original));
    }
  }
  console.log("CLI, ESM and CommonJS agree for all three adapters");
} finally {
  rmSync(dir, { recursive: true, force: true });
}

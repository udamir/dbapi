import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";

const dest = resolve("release");
mkdirSync(dest, { recursive: true });
const sums = [];
for (const id of ["spec", "jsonschema", "tools", "flyway", "liquibase"]) {
  const dir = "packages/" + id;
  const manifest = JSON.parse(readFileSync(dir + "/package.json", "utf8"));
  execFileSync("pnpm", ["--dir", dir, "pack", "--pack-destination", dest], { stdio: "inherit" });
  const name = "dbapi-" + id + "-" + manifest.version + ".tgz";
  const file = resolve(dest, name);
  const files = execFileSync("tar", ["-tzf", file], { encoding: "utf8" }).trim().split("\n");
  for (const required of [
    "package/LICENSE",
    "package/README.md",
    "package/package.json",
    "package/" + manifest.main.slice(2),
  ]) {
    assert(files.includes(required), name + " missing " + required);
  }
  assert(!files.some((f) => /\/(temp|test|node_modules|src|bin)\/|\.tgz$/.test(f)));
  const packed = execFileSync("tar", ["-xOf", file, "package/package.json"], { encoding: "utf8" });
  assert.equal(JSON.parse(packed).name, manifest.name);
  assert.doesNotMatch(packed, /workspace:|file:|link:/);
  sums.push(createHash("sha256").update(readFileSync(file)).digest("hex") + "  " + name);
}
writeFileSync(resolve(dest, "SHA256SUMS"), sums.join("\n") + "\n");

import { execFileSync } from "node:child_process";
import { join, resolve } from "node:path";
import { tmpdir } from "node:os";
import { mkdtempSync, writeFileSync, readFileSync, rmSync } from "node:fs";
import { createHash } from "node:crypto";
import assert from "node:assert/strict";
import source from "../package.json" with { type: "json" };

const { name, version } = source;
const file = name.replace(/^@/, "").replace("/", "-") + "-" + version + ".tgz";
const archive = resolve("release", file);
assert.equal(
  createHash("sha256").update(readFileSync(archive)).digest("hex"),
  readFileSync(archive + ".sha256", "utf8").split(" ")[0],
);
const cwd = mkdtempSync(join(tmpdir(), "dbapi-consumer-"));
const run = (bin, ...args) =>
  execFileSync(bin, args, {
    cwd,
    encoding: "utf8",
    timeout: 120000,
    env: { ...process.env, NODE_PATH: "" },
  });
const write = (file, body) => writeFileSync(join(cwd, file), body);
const cli = (...args) => run(join(cwd, "node_modules/.bin/dbapi"), ...args);
try {
  write("package.json", '{"name":"consumer","private":true}');
  run(
    "npm",
    "install",
    "--no-audit",
    "--no-fund",
    "--ignore-scripts",
    "--omit=dev",
    "--fetch-retries=1",
    archive,
  );
  const pkg = JSON.parse(readFileSync(join(cwd, "node_modules", name, "package.json"), "utf8"));
  assert.equal(pkg.version, version);
  assert.equal(pkg.license, "MIT");
  const spec = readFileSync("SPEC.md", "utf8");
  assert.equal(
    run(
      process.execPath,
      "--input-type=module",
      "-e",
      `import {readFileSync} from "node:fs"; process.stdout.write(readFileSync(new URL(import.meta.resolve("${name}/SPEC.md"))))`,
    ),
    spec,
  );
  assert.equal(
    run(
      process.execPath,
      "--input-type=commonjs",
      "-e",
      `process.stdout.write(require("node:fs").readFileSync(require.resolve("${name}/SPEC.md")))`,
    ),
    spec,
  );
  assert.deepEqual(
    readFileSync(join(cwd, "node_modules", name, "LICENSE")),
    readFileSync("LICENSE"),
  );
  for (const key of ["scripts", "devDependencies", "private"]) assert(!Object.hasOwn(pkg, key));
  assert(!JSON.stringify(pkg).includes("file:"));
  for (const [provider, sample] of [
    ["postgresql", "enum.sql"],
    ["clickhouse", "materialized.sql"],
    ["redis", "redis.redis"],
    ["redis", "inventory.lua"],
  ]) {
    const input = resolve("docs/samples", sample);
    const doc = cli("from-native", provider, input);
    write("doc.yaml", doc);
    const result = JSON.parse(cli("validate", "doc.yaml", "--json"));
    assert.equal(result[0].valid, true);
    const full = cli("normalize", "doc.yaml", "--json");
    write("full.json", full);
    write("native.txt", cli("to-native", "full.json"));
    assert.equal(cli("from-native", provider, "native.txt"), doc);
  }
  const smoke = `
 const input = "CREATE TABLE items (id bigint PRIMARY KEY)"
 const doc=api.fromNative("postgresql",input)
 if(api.toNative(api.normalize(doc))!==api.toNative(doc))throw Error("round trip failed")
 if(schema.properties.dbapi.const!==doc.dbapi)throw Error("schema version mismatch")
 `;
  run(
    process.execPath,
    "--input-type=module",
    "-e",
    `import * as api from "${name}"; import schema from "${name}/schema" with {type:"json"};` +
      smoke,
  );
  run(
    process.execPath,
    "--input-type=commonjs",
    "-e",
    `const api=require("${name}"), schema=require("${name}/schema");` + smoke,
  );
  for (const ext of ["mts", "cts"])
    write(
      "types." + ext,
      `
 import {fromNative,toNative,normalize,type Document,type Provider} from "${name}"
 const provider:Provider = "postgresql"
 const doc:Document = fromNative(provider, "CREATE TABLE foo (id int)")
 const ddl:string = toNative(normalize(doc))
 // @ts-expect-error Only the three registered adapter names are accepted.
 fromNative("other", ddl)
 `,
    );
  run(
    resolve("node_modules/.bin/tsc"),
    "--ignoreConfig",
    "--strict",
    "--noEmit",
    "--module",
    "nodenext",
    "--target",
    "es2024",
    "types.mts",
    "types.cts",
  );
  console.log(file, "passed clean-install CLI, ESM, CJS, JSON Schema and TypeScript checks");
} finally {
  rmSync(cwd, { recursive: true, force: true });
}

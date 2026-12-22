import { execFileSync } from "node:child_process";
import { mkdtempSync, writeFileSync, rmSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { resolve, join } from "node:path";
import { createHash } from "node:crypto";
import assert from "node:assert/strict";

const archives = readFileSync("release/SHA256SUMS", "utf8")
  .trim()
  .split("\n")
  .map((line) => {
    const [hash, name] = line.split("  ");
    assert.match(name, /^dbapi-[a-z]+-[\d.]+\.tgz$/);
    const path = resolve("release", name);
    assert.equal(createHash("sha256").update(readFileSync(path)).digest("hex"), hash);
    return path;
  });
assert.equal(archives.length, 5);
const cwd = mkdtempSync(join(tmpdir(), "dbapi-consumer-"));
const run = (bin, args) => execFileSync(bin, args, { cwd, stdio: "inherit" });
try {
  writeFileSync(join(cwd, "package.json"), '{"private":true}');
  run("npm", [
    "install",
    "--no-audit",
    "--no-fund",
    "--ignore-scripts",
    "--omit=dev",
    "--fetch-retries=1",
    ...archives,
  ]);
  const sample = `
 import {validateDocument,fromNative,toNative,normalize} from "@dbapi/tools";
 import {toFlyway} from "@dbapi/flyway";
 import {toLiquibase} from "@dbapi/liquibase";
 const doc = validateDocument(fromNative("postgresql","CREATE TABLE orders (id bigint PRIMARY KEY);"));
 if (!normalize(doc).tables || !toNative(doc).includes("orders") || !toLiquibase(doc).yaml.includes("orders") || !Object.values(toFlyway(doc).files).join("").includes("orders")) throw Error("conversion failed");
 `;
  for (const ext of ["mts", "cts"]) writeFileSync(join(cwd, "types." + ext), sample);
  run(resolve("node_modules/.bin/tsc"), [
    "--ignoreConfig",
    "--strict",
    "--noEmit",
    "--module",
    "nodenext",
    "--target",
    "es2024",
    "types.mts",
    "types.cts",
  ]);
  run(process.execPath, ["--input-type=module", "-e", sample]);
  run(process.execPath, [
    "--input-type=commonjs",
    "-e",
    `
 const assert=require("node:assert/strict"), fs=require("node:fs");
 const tools=require("@dbapi/tools"), fw=require("@dbapi/flyway");
 assert(require("@dbapi/jsonschema").$schema);
 assert(fs.statSync(require.resolve("@dbapi/spec/SPEC.md")).size);
 const doc=tools.validateFile(require.resolve("@dbapi/spec/examples/postgresql/schema.dbapi.yaml"));
 assert(doc.tables.orders);
 tools.validateFile(require.resolve("@dbapi/spec/examples/split/dbapi.yaml"));
 const catalog=fs.readFileSync(require.resolve("@dbapi/spec/examples/README.md"),"utf8");
 const profiles=[...catalog.matchAll(/\\]\\((\\w+\\/schema\\.dbapi\\.yaml)\\)/g)];
 assert.equal(profiles.length,37);
 for(const [,file] of profiles) tools.validateFile(require.resolve("@dbapi/spec/examples/"+file));
 fs.mkdirSync("scripts");
 fs.writeFileSync("scripts/V1__schema.sql","CREATE TABLE orders (id bigint PRIMARY KEY);");
 fw.fromFlyway("scripts",{engine:"postgresql",mode:"static"}).then(({document})=>{
 assert(require("@dbapi/liquibase").toLiquibase(document).yaml.includes("orders"));
 assert(tools.toNative(document).includes("orders"));
 });
 `,
  ]);
  console.log("Verified five installed packages with ESM, CommonJS and TypeScript.");
} finally {
  rmSync(cwd, { recursive: true, force: true });
}

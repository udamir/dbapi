import { copyFileSync, globSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

// Keep the published example imports stable while authoring everything at the workspace root.
const source = fileURLToPath(new URL("../../examples/", import.meta.url));
const output = fileURLToPath(new URL("./dist/examples/", import.meta.url));
rmSync(output, { recursive: true, force: true });
mkdirSync(output, { recursive: true });
for (const file of globSync(["*/schema.dbapi.yaml", "split/**/*.yaml"], { cwd: source })) {
  const target = join(output, file);
  mkdirSync(dirname(target), { recursive: true });
  copyFileSync(join(source, file), target);
}
const catalog = readFileSync(join(source, "README.md"), "utf8");
writeFileSync(
  join(output, "README.md"),
  catalog.replace("../packages/spec/SPEC.md", "../../SPEC.md"),
);

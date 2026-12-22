// Re-run the exact original path/provider pairs. A passing negative control is not a discovery pass.
const fs = require("node:fs"),
  assert = require("node:assert/strict");
const { execFileSync } = require("node:child_process");
const cases = require("./discovery-baseline.json");
const tap = execFileSync(
  process.execPath,
  [
    "--test",
    "--test-reporter=tap",
    "test/unique-discovery.test.cjs",
    "test/g09.test.cjs",
    "test/dynamic-discovery.test.cjs",
  ],
  { cwd: __dirname + "/..", encoding: "utf8" },
);
const tests = tap
  .split("\n")
  .filter((l) => /^ok \d+ - /.test(l))
  .map((l) => l.replace(/^ok \d+ - /, ""));
const results = cases.map(([rule, provider, path], i) => {
  const title = rule + " " + provider + (rule === "W15" ? " " + path : "");
  assert.equal(tests.filter((n) => n === title).length, 1, title);
  let basis = "DDL and catalog fixtures",
    reason,
    assistance;
  if (rule === "G10") {
    reason =
      "Stable keys across reordered tuples, reserved names, repeated members and prior assignments.";
    if (provider === "Microsoft Access")
      reason =
        "Named DDL control plus synthetic unnamed driver tuples passed the allocator. Anonymous Access DDL is outside this test.";
    assistance = "No additional evidence needed for deterministic allocation.";
  } else if (rule === "G05") {
    if (provider === "SQLite") {
      reason = "Stored table SQL distinguishes a named constraint from an internal index.";
      basis = "SQLite in memory";
    } else if (provider === "Oracle Database 21c" || provider === "Microsoft SQL Server") {
      reason =
        "Catalog origin is explicit in " +
        (provider.startsWith("Oracle") ? "GENERATED." : "is_system_named.");
      basis = "Native metadata fixture";
    } else {
      reason = "A physical identifier alone cannot establish source authorship.";
      if (provider === "DuckDB")
        reason = "Synthetic constraint labels lose authored names and can collide.";
      if (provider === "Microsoft Access")
        reason = "Named SQL is supported. A catalog name alone does not establish its provenance.";
    }
    assistance = "Matching source DDL verifies origin. Conflicting evidence blocks reconciliation.";
  } else if (rule === "G09") {
    basis =
      provider === "SQLite"
        ? "SQLite in memory"
        : provider === "PostgreSQL 17"
          ? "PGlite"
          : "PostgreSQL profile fixture";
    reason = "The original child fragment lacks the parent primary key.";
    assistance =
      "A parent from the same revision resolves ordered pairs. Incorrect revision or arity is rejected.";
  } else {
    basis = "Native metadata fixture";
    reason = path.endsWith("required")
      ? "Sample frequency cannot establish mandatory presence."
      : "Observed fields alone cannot establish the complete inventory.";
    assistance =
      "Catalog supplies proven facts. A matching approved declaration verifies the member contract.";
  }
  const rating =
    rule === "G10" ||
    (rule === "G05" && ["SQLite", "Oracle Database 21c", "Microsoft SQL Server"].includes(provider))
      ? "Fit native"
      : "Not fit";
  return { id: String(i + 1).padStart(2, "0"), rule, provider, path, rating, basis, reason, assistance };
});
assert.equal(new Set(results.map((r) => r.provider + r.path)).size, 48);
const out = __dirname + "/discovery-results.json";
const json = JSON.stringify(results, null, 2) + "\n";
if (process.argv.includes("--write")) fs.writeFileSync(out, json);
else
  assert.equal(
    fs.readFileSync(out, "utf8"),
    json,
    "Discovery results changed. Review the evidence and regenerate.",
  );
console.log(
  results.length,
  "checks exercised,",
  results.filter((r) => r.rating === "Fit native").length,
  "now fit. Additional controls:",
  tests.length - results.length,
);

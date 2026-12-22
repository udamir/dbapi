const fs = require("node:fs"),
  path = require("node:path");
const assert = require("node:assert/strict");
// Deliberately narrow offline subset. Reject ambiguous ordering and callbacks.
function flywaySql(dir) {
  const versions = new Map(),
    repeat = new Map();
  for (const f of fs.readdirSync(dir)) {
    const v = /^V(\d+(?:[._]\d+)*)__.+\.sql$/.exec(f);
    const r = /^R__(.+)\.sql$/.exec(f);
    assert(v || r, "Unsupported Flyway input " + f);
    const key = v
      ? v[1]
          .split(/[._]/)
          .map((s) => BigInt(s).toString())
          .join(".")
          .replace(/(?:\.0)+$/, "")
      : r[1].replaceAll("_", " ");
    const map = v ? versions : repeat;
    assert(!map.has(key), "Duplicate migration " + key);
    assert(fs.lstatSync(path.join(dir, f)).isFile(), "Expected regular file " + f);
    map.set(key, fs.readFileSync(path.join(dir, f), "utf8"));
  }
  assert(versions.size, "Expected versioned migrations");
  const sorted = [...versions.keys()].sort((a, b) => {
    const x = a.split("."),
      y = b.split(".");
    for (let i = 0; i < Math.max(x.length, y.length); i++) {
      const d = BigInt(x[i] || 0) - BigInt(y[i] || 0);
      if (d) return d > 0n ? 1 : -1;
    }
    return 0;
  });
  const sql = [
    ...sorted.map((k) => versions.get(k)),
    ...[...repeat.keys()].sort().map((k) => repeat.get(k)),
  ].join("\n;\n");
  assert(!sql.includes("${"), "Unresolved Flyway placeholder");
  return sql;
}
module.exports = { flywaySql };

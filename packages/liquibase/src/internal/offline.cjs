const fs = require("node:fs"),
  path = require("node:path"),
  os = require("node:os");
const { execFileSync } = require("node:child_process");
const assert = require("node:assert/strict");

function render(engine, file, contexts, classpath, java) {
  assert(classpath, "Set LB_CP to the absolute Liquibase classpath");
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "dbapi-lb-"));
  try {
    const output = execFileSync(
      java,
      [
        "-cp",
        classpath,
        "liquibase.integration.commandline.LiquibaseCommandLine",
        "--url=offline:" + engine + "?changeLogFile=" + path.join(tmp, "changes.csv"),
        "--changelog-file=" + path.basename(file),
        "update-sql",
        ...(contexts ? ["--context-filter=" + contexts] : []),
      ],
      {
        stdio: ["ignore", "pipe", "pipe"],
        cwd: path.dirname(path.resolve(file)),
        encoding: "utf8",
        timeout: 120000,
        maxBuffer: 32 * 1024 * 1024,
      },
    );
    const start = output.search(/^-- Changeset /m);
    assert(start >= 0, "No changesets in offline plan");
    return output.slice(start);
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
}
module.exports = { render };

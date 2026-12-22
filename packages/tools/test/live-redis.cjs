// Run only the bundled, reviewed fixtures. Never connect to a user database.
const assert = require("node:assert/strict");
const { spawn, execFileSync } = require("node:child_process");
const { readFileSync, mkdtempSync, existsSync, rmSync } = require("node:fs");
const { resolve, join } = require("node:path");
const { setTimeout: delay } = require("node:timers/promises");
const { once } = require("node:events");
const { fromNative, toNative } = require("../dist/index.cjs");
assert(
  process.env.REDIS_HOME,
  "Set REDIS_HOME to a Redis distribution with Search and JSON modules",
);
const home = resolve(process.env.REDIS_HOME);
const fixture = (name) => readFileSync(join(__dirname, "../../../docs/samples", name), "utf8");
const indexes = fixture("redis.redis"),
  library = fixture("inventory.lua");
const generated = (source) => toNative(fromNative("redis", source));
async function replay(ddl, lua) {
  const dir = mkdtempSync("/tmp/dbapi-fixture-");
  const socket = join(dir, "redis.sock");
  const server = spawn(
    join(home, "bin/redis-server"),
    [
      "--port",
      "0",
      "--unixsocket",
      socket,
      "--unixsocketperm",
      "700",
      "--save",
      "",
      "--appendonly",
      "no",
      "--loadmodule",
      join(home, "lib/redis/modules/rejson.so"),
      "--loadmodule",
      join(home, "lib/redis/modules/redisearch.so"),
    ],
    { cwd: dir },
  );
  let log = "";
  for (const stream of [server.stdout, server.stderr]) stream.on("data", (chunk) => (log += chunk));
  const closed = once(server, "close");
  const call = (...args) =>
    execFileSync(join(home, "bin/redis-cli"), ["-s", socket, "--raw", "-e", ...args], {
      encoding: "utf8",
      timeout: 5000,
    }).trim();
  try {
    for (let i = 0; i < 200 && !existsSync(socket) && server.exitCode === null; i++)
      await delay(25);
    assert(existsSync(socket), log);
    assert.equal(call("PING"), "PONG");
    for (const line of ddl.trim().split("\n")) assert.equal(call(...line.split(/\s+/)), "OK");
    assert.equal(call("FUNCTION", "LOAD", lua), "inventory");
    assert.equal(call("FCALL", "ping_inventory", "0"), "ready");
    assert.match(call("FUNCTION", "LIST"), /ping_inventory/);
    call("HSET", "order:1", "sku", "abc", "price", "10", "title", "coat");
    call("HSET", "other:1", "sku", "abc", "price", "10", "title", "coat");
    call("JSON.SET", "product:1", "$", '{"sku":"abc","title":"coat"}');
    const result = [];
    for (const [index, prefix] of [
      ["orders", "order:"],
      ["catalog", "product:"],
    ]) {
      const info = call("FT.INFO", index);
      assert(info.includes(prefix) && info.includes("sku"), info);
      const hits = call("FT.SEARCH", index, "@sku:{abc}", "NOCONTENT");
      assert.equal(hits, "1\n" + prefix + "1");
      result.push(info.split("index_definition\n")[1].split("\nnum_docs")[0], hits);
    }
    return result;
  } finally {
    if (server.exitCode === null) server.kill("SIGTERM");
    await closed;
    rmSync(dir, { recursive: true, force: true });
  }
}
async function run() {
  const baseline = await replay(indexes, library);
  assert.deepEqual(await replay(generated(indexes), generated(library)), baseline);
  console.log(
    "Redis FT.INFO, HASH/JSON search, prefix filtering and Lua library execution passed on two isolated servers",
  );
}
run().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});

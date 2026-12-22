// Isolated local servers only. Never accept a database URL from the caller.
const fs = require("node:fs"),
  path = require("node:path"),
  os = require("node:os");
const { spawn, execFileSync } = require("node:child_process");
const net = require("node:net");
const { Client } = require("pg");
const delay = (ms) => new Promise((r) => setTimeout(r, ms));
async function freePort() {
  const listener = net.createServer();
  await new Promise((ok, fail) => listener.once("error", fail).listen(0, "127.0.0.1", ok));
  const port = listener.address().port;
  await new Promise((ok) => listener.close(ok));
  return port;
}
async function isolated(engine, task) {
  const pg = engine === "postgresql";
  const port = await freePort(),
    host = "127.0.0.1";
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "dbapi-replay-"));
  const user = pg ? "postgres" : "default",
    database = pg ? "postgres" : "default";
  const endpoint = host + ":" + port;
  const env = Object.fromEntries(
    Object.entries(process.env).filter(([k]) =>
      ["PATH", "JAVA_HOME", "LANG", "TMPDIR", "TZ"].includes(k),
    ),
  );
  env.HOME = dir;
  const opts = { cwd: dir, env, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] };
  const log = fs.openSync(path.join(dir, "server.log"), "w");
  let child, client;
  try {
    if (pg) {
      execFileSync(
        "initdb",
        ["-D", "data", "-U", user, "-A", "trust", "--no-locale", "-E", "UTF8"],
        { ...opts, timeout: 60000 },
      );
      child = spawn("postgres", ["-D", "data", "-h", host, "-p", String(port), "-k", ""], {
        ...opts,
        stdio: ["ignore", log, log],
      });
    } else {
      // Separate paths on the temporary filesystem model the storage volumes
      // of the retention example. Existing tables keep the default policy.
      const cold = path.join(dir, "cold");
      fs.mkdirSync(cold);
      const diskPath = cold.replaceAll("&", "&amp;").replaceAll("<", "&lt;");
      const xml =
        "<clickhouse><logger><level>warning</level><console>1</console></logger>" +
        "<listen_host>127.0.0.1</listen_host><http_port>" +
        port +
        "</http_port><path>./data/</path><tmp_path>./tmp/</tmp_path>" +
        "<storage_configuration><disks><archive><path>" +
        diskPath +
        "/</path></archive></disks>" +
        "<policies><hot_cold><volumes><hot><disk>default</disk></hot><cold><disk>archive</disk></cold></volumes></hot_cold></policies></storage_configuration>" +
        "<users_config>users.xml</users_config><mark_cache_size>67108864</mark_cache_size><max_server_memory_usage>2147483648</max_server_memory_usage></clickhouse>";
      fs.writeFileSync(path.join(dir, "config.xml"), xml);
      fs.writeFileSync(
        path.join(dir, "users.xml"),
        "<clickhouse><profiles><default/></profiles><users><default><password></password><networks><ip>127.0.0.1</ip></networks><profile>default</profile><quota>default</quota></default></users><quotas><default/></quotas></clickhouse>",
      );
      child = spawn("clickhouse", ["server", "--config-file=config.xml"], {
        ...opts,
        stdio: ["ignore", log, log],
      });
    }
    let failure;
    child.once("error", (e) => {
      failure = e;
    });
    const ch = async (sql, parameters = {}) => {
      const url = new URL("http://" + endpoint + "/");
      for (const [key, value] of Object.entries(parameters))
        url.searchParams.set("param_" + key, value);
      const res = await fetch(url, {
        method: "POST",
        body: sql,
        signal: AbortSignal.timeout(15000),
      });
      const data = await res.text();
      if (!res.ok) throw Error(data.slice(0, 800));
      return data;
    };
    for (let i = 0; ; i++) {
      if (failure || child.exitCode !== null || child.signalCode)
        throw failure || Error("Server startup failed");
      try {
        if (pg) {
          client = new Client({
            host,
            port,
            user,
            database,
            ssl: false,
            connectionTimeoutMillis: 1000,
            statement_timeout: 60000,
          });
          await client.connect();
        } else await ch("SELECT 1");
        break;
      } catch (e) {
        if (client) await client.end().catch(() => {});
        if (i > 120) throw e;
        await delay(150);
      }
    }
    const query = pg
      ? async (sql) => (await client.query(sql)).rows
      : async (sql, params) => JSON.parse(await ch(sql + " FORMAT JSON", params)).data;
    function flyway(location, ...commands) {
      const url =
        "jdbc:" +
        engine +
        "://" +
        endpoint +
        "/" +
        database +
        (pg ? "" : "?clickhouse.jdbc.v1=true&compress=0");
      const args = [
        "-url=" + url,
        "-user=" + user,
        "-password=",
        "-locations=filesystem:" + path.resolve(location),
        "-cleanDisabled=true",
        "-validateMigrationNaming=true",
        "-placeholderReplacement=false",
        "-outputType=json",
        ...commands,
      ];
      try {
        const out = execFileSync("flyway", args, { ...opts, timeout: 60000 });
        return JSON.parse(out);
      } catch (e) {
        throw Error([e.message, e.stdout, e.stderr].join("\n").slice(-2000));
      }
    }
    return await task({ query, execute: pg ? (sql) => client.query(sql) : ch, flyway, dir });
  } finally {
    fs.closeSync(log);
    if (client) await client.end().catch(() => {});
    if (child?.pid && child.exitCode === null && !child.signalCode) {
      const stopped = new Promise((ok) => child.once("exit", ok));
      child.kill(pg ? "SIGINT" : "SIGTERM");
      const timer = setTimeout(() => child.kill("SIGKILL"), 15000);
      await stopped;
      clearTimeout(timer);
    }
    fs.rmSync(dir, { recursive: true, force: true });
  }
}
module.exports = { isolated };

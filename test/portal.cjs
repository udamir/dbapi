const assert = require("node:assert/strict");
const path = require("node:path");
const { parse, stringify } = require("yaml");
const { compact, expand } = require("../tools/compact.mjs");
const { chromium } = require("playwright");
const dir = path.resolve(__dirname, "../docs/.vitepress/dist");
(async () => {
  const browser = await chromium.launch({ channel: "chrome" });
  const errors = [];
  try {
    const page = await browser.newPage({ viewport: { width: 1250, height: 840 } });
    page.setDefaultTimeout(7500);
    page.on("pageerror", (err) => {
      errors.push(err.message);
      console.error(err.message);
    });
    await page.route("**/*", (route) => {
      const url = new URL(route.request().url());
      const file = path.resolve(dir, "." + url.pathname);
      if (url.origin !== "https://dbapi.test" || !file.startsWith(dir + path.sep))
        return route.abort();
      return route.fulfill({ path: file });
    });
    const select = (name, value) => page.getByLabel(name, { exact: true }).selectOption(value);
    await page.goto("https://dbapi.test/examples.html#clickhouse");
    const example = page.getByLabel("Example YAML");
    await page.waitForFunction(() => document.querySelector('[aria-label="Database example"]')?.value === "clickhouse");
    assert.equal(await page.locator('[aria-label="Database example"] option').count(), 37);
    assert.match(await example.inputValue(), /type: clickhouse/);
    await select("Declaration form","expanded");
    assert.equal(parse(await example.inputValue()).materializedViews.totals.materialization.refresh, "onInsert");
    await select("Declaration form","compact");
    assert.equal(parse(await example.inputValue()).materializedViews.totals.refresh, "onInsert");
    for (const id of await page.locator('[aria-label="Database example"] option').allTextContents()) {
      await select("Database example", id);
      const short = parse(await example.inputValue());
      await select("Declaration form","expanded");
      const full = parse(await example.inputValue());
      assert.equal(full.database.type, short.database.type ?? short.database);
      assert.deepEqual(expand(short), expand(compact(full)), id);
      await select("Declaration form","compact");
    }
    await select("Database example", "postgresql");
    assert.match(await example.inputValue(), /orders_pk:/);
    assert.deepEqual(parse(await example.inputValue()).enums.order_state, ["new", "paid"]);
    await select("Declaration form","expanded");
    assert.deepEqual(parse(await example.inputValue()).enums.order_state.enum, ["new", "paid"]);
    await page.getByRole("button", {name: /^tables/}).click();
    assert.equal(await example.evaluate(el=>el.value.slice(el.selectionStart,el.selectionEnd)), "tables");
    const [download] = await Promise.all([page.waitForEvent("download"),page.getByText("Download YAML").click()]);
    assert.equal(download.suggestedFilename(), "postgresql.dbapi.yaml");
    await page.setViewportSize({ width: 390, height: 850 });
    assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    await page.setViewportSize({ width: 1280, height: 920 });
    await page.goto("https://dbapi.test/playground.html");
    const sql = page.getByLabel("SQL", { exact: true }),
      yaml = page.getByLabel("DBAPI", { exact: true });
    for (const db of ["postgresql", "clickhouse"]) {
      await select("Dialect", db);
      assert.equal(parse(await yaml.inputValue()).database, db);
      await page.getByText("Expand",{exact:true}).click();
      const expanded = parse(await yaml.inputValue());
      assert.equal(expanded.database.type, db);
      const owner = db === "postgresql" ? expanded.tables.orders : expanded.tables.events;
      if (db === "postgresql") {
        const orders = owner;
        const fk = orders.properties.customer_id.foreignKeys["customers"];
        assert.equal(fk.references ?? fk, "#/tables/customers/properties/id");
        assert.equal(orders.properties.total.default, 0);
        assert.match(orders.properties.created_at.$default, /now\(\)/i);
      }
      owner.properties.customer_id.name = "client_id";
      await yaml.fill(stringify(expanded));
      await page.getByText("Compact",{exact:true}).click();
      assert.equal(parse(await yaml.inputValue()).database,db);
      await page.getByText("DBAPI → SQL", { exact: true }).click();
      assert.match(await sql.inputValue(), /\sclient_id\s/);
      assert.doesNotMatch(await sql.inputValue(), /"client_id"/);
      if (db === "postgresql")
        assert.match(await sql.inputValue(), /ADD FOREIGN KEY \(client_id\) REFERENCES shop\.customers \(id\)/);
      if (db === "postgresql") {
        await page.getByText("Load composite key example").click();
        const table = parse(await yaml.inputValue()).tables.orders;
        assert.deepEqual(table.properties.tenant.foreignKeys.customer_fk.references, [
          {tenant: "#/tables/customers/properties/tenant"},
          {customer: "#/tables/customers/properties/id"},
        ]);
        assert.equal(table.constraints.checks.nonnegative.$ext, "NOT VALID");
        await page.getByText("DBAPI → SQL", { exact: true }).click();
        assert.match(await sql.inputValue(), /ON DELETE SET NULL \(customer\)/);
        assert.match(await sql.inputValue(), /INCLUDE \(total\) WHERE customer IS NOT NULL/);
      } else {
        const events = parse(await yaml.inputValue()).tables.events;
        assert.equal(events.storage.$ext, "ENGINE = MergeTree");
        assert.deepEqual(events.partitioning.$terms, ["toYYYYMM(created_at)"]);
      }
      await sql.fill("DROP TABLE orders;");
      await page.getByText("SQL → DBAPI", { exact: true }).click();
      await page.locator(".issue").waitFor();
      await page.getByText("Reset example", { exact: true }).click();
    }
    await select("Dialect", "redis");
    assert.equal(parse(await yaml.inputValue()).database.type, "redis");
    await page.getByText("DBAPI → Redis", {exact:true}).click();
    assert.match(await page.getByLabel("Redis", {exact:true}).inputValue(), /FT.CREATE orders/);
    await page.getByText("Redis → DBAPI", {exact:true}).click();
    assert.equal(parse(await yaml.inputValue()).keyPatterns["order:"].storageType, "hash");
    await page.goto("https://dbapi.test/review.html");
    for (const db of ["postgresql", "clickhouse", "lbPostgresql", "lbClickhouse"]) {
      await select("Sample", db);
      await page.locator(".cm-editor").first().waitFor();
      await page.locator('[aria-label="Declaration"] option').nth(1).waitFor({ state: "attached" });
      await select("Declaration", "#/tables/orders");
      await select("Severity", "risky");
      await page.getByText("Next →", { exact: true }).click();
      await select("Layout", "inline");
      await page.waitForFunction(() => document.querySelectorAll(".cm-editor").length === 1);
      assert.equal(await page.locator(".bench .issue").count(), 0);
      await select("Severity", "");
    }
    await page.getByText("Edit revisions").click();
    await page.getByLabel("Before", {exact:true}).fill("dbapi: 0.1.0\ndatabase: postgresql\ntables: {orders: {properties: {id: bigint}}}");
    await page.getByLabel("After", {exact:true}).fill("dbapi: 0.1.0\ndatabase: {type: postgresql}\ntables: {orders: {name: orders, additionalProperties: false, properties: {id: {type: bigint}}}}");
    await page.getByRole("button",{name:"Compare",exact:true}).click();
    await page.locator('[aria-label="Declaration"] option').nth(1).waitFor({ state: "attached" });
    assert.match(await page.getByLabel("Severity").textContent(),/All changes \(0\)/);
    await page.setViewportSize({ width: 390, height: 850 });
    assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    assert.deepEqual(errors, []);
    console.log(
      "37 profiles, three converters, error recovery, worker review, navigation, filters and mobile layout passed",
    );
  } finally {
    await browser.close();
  }
})().catch((err) => {
  console.error(err);
  process.exitCode = 1;
});

const assert = require("node:assert/strict");
const path = require("node:path");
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
    await page.goto("https://dbapi.test/playground.html");
    const sql = page.getByLabel("SQL", { exact: true }),
      yaml = page.getByLabel("DBAPI", { exact: true });
    for (const db of ["postgresql", "clickhouse"]) {
      await select("Dialect", db);
      assert.match(await yaml.inputValue(), new RegExp("type: " + db));
      if (db === "postgresql") {
        assert.match(await yaml.inputValue(), /foreignKeys:\s+shop\.customers:\s+references:/);
        assert.match(await yaml.inputValue(), /references: "#\/tables\/shop.customers\/properties\/id"/);
      }
      await yaml.fill(
        (await yaml.inputValue()).replace("customer_id:", "customer_id:\n        name: client_id"),
      );
      await page.getByText("DBAPI → SQL", { exact: true }).click();
      assert.match(await sql.inputValue(), /\sclient_id\s/);
      assert.doesNotMatch(await sql.inputValue(), /"client_id"/);
      if (db === "postgresql")
        assert.match(await sql.inputValue(), /ADD FOREIGN KEY \(client_id\) REFERENCES shop\.customers \(id\)/);
      await sql.fill("DROP TABLE orders;");
      await page.getByText("SQL → DBAPI", { exact: true }).click();
      await page.locator(".issue").waitFor();
      await page.getByText("Reset example", { exact: true }).click();
    }
    await page.goto("https://dbapi.test/review.html");
    for (const db of ["postgresql", "clickhouse"]) {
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
    await page.setViewportSize({ width: 390, height: 850 });
    assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    assert.deepEqual(errors, []);
    console.log(
      "Both converters, error recovery, worker review, navigation, filters and mobile layout passed",
    );
  } finally {
    await browser.close();
  }
})().catch((err) => {
  console.error(err);
  process.exitCode = 1;
});

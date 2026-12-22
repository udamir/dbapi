const test = require("node:test");
const assert = require("node:assert/strict");
const { discoverDynamic } = require("../src/internal/dynamic-discovery.cjs");
const { validateDocument } = require("../src/internal/validate.cjs");
const { expand } = require("../src/internal/compact.mjs");
const { scenario, fixtures } = require("./fixtures/w15.cjs");

for (const [profile, id] of fixtures) {
  const group = ["influxdb", "hbase"].includes(id) ? "tables" : "collections";
  for (const path of [
    group + ".*.properties",
    ...(group === "collections" ? ["collections.*.properties.*.required"] : []),
  ]) {
    test("W15 " + profile + " " + path, (t) => {
      const { inventory, key, target, sample, catalog, approved, required } = scenario(id);
      const before = structuredClone(inventory);
      const unknown = discoverDynamic(inventory, [sample]);
      assert.equal(unknown.exact, false);
      assert.equal(unknown.document, null);
      assert(
        unknown.diagnostics.some(
          (x) => x.code === "CLOSURE_UNKNOWN" && x.path === target + "/additionalProperties",
        ),
      );
      assert(!JSON.stringify(unknown).includes("private sample"));
      const partial = discoverDynamic(inventory, [sample, catalog]);
      assert.equal(partial.exact, false);
      assert(partial.diagnostics.some((x) => x.code === "INCOMPLETE_MEMBERS"));
      validateDocument(partial.document);
      const owner = expand(partial.document)[group][key];
      assert.equal(owner.additionalProperties, true);
      const native = id === "influxdb" ? ["site", "temp", "humidity"] : required;
      assert.deepEqual(Object.keys(owner.properties ?? {}), native);
      const restored = discoverDynamic(inventory, [sample, catalog, approved]);
      assert.equal(restored.exact, true, JSON.stringify(restored.diagnostics));
      validateDocument(restored.document);
      const result = expand(restored.document)[group][key];
      const expected = expand(approved.value)[group][key];
      assert.deepEqual(result.properties, expected.properties);
      assert.equal(result.additionalProperties, true);
      assert(!Object.hasOwn(result.properties, "sampleOnly"));
      assert.deepEqual(inventory, before);
      assert.deepEqual(restored.evidence[0].nativeFields, native);
      if (path.endsWith(".required")) {
        const requiredKeys = (o) =>
          Object.keys(o.properties ?? {}).filter((k) => o.properties[k].required);
        assert.deepEqual(requiredKeys(owner), required);
        assert.deepEqual(requiredKeys(result), required);
        // Explicit approved presence is distinguishable from the same
        // observed field. It never asserts provider-wide enforcement.
        const candidate = Object.keys(result.properties).find((k) => !required.includes(k));
        const next = structuredClone(approved);
        next.value = expand(next.value);
        next.value[group][key].properties[candidate].required = true;
        const update = discoverDynamic(inventory, [catalog, next]);
        assert.equal(update.exact, true);
        assert.deepEqual(requiredKeys(expand(update.document)[group][key]), [...required, candidate]);
      }
      t.diagnostic(
        JSON.stringify({
          path,
          sampleOnly: "blocked",
          catalogOnly: "partial",
          assisted: "verified",
          ...restored.evidence[0],
        }),
      );
    });
  }
}
test("Dynamic discovery rejects mismatched sources, revisions, names and stale fields", () => {
  const { inventory, catalog, approved } = scenario("dynamodb");
  for (const change of [
    (x) => (x.revision = "historical"),
    (x) => (x.value.database.type = "cosmosdb"),
    (x) => (x.value.collections.orders.name = "stale"),
    (x) => (x.value.collections.orders.properties.tenant.type = "N"),
    (x) => delete x.value.collections.orders.properties.tenant.required,
  ]) {
    const stale = structuredClone(approved);
    change(stale);
    const result = discoverDynamic(inventory, [catalog, stale]);
    assert.equal(result.document, null);
    assert.equal(result.exact, false);
  }
  inventory.collections.orders.properties = { unseen: "S" };
  const result = discoverDynamic(inventory, [catalog, approved]);
  assert.equal(result.document, null);
  assert(result.diagnostics.some((d) => d.code === "UNRECONCILED_FIELD"));
});
test("Dynamic discovery differentiates closed approval from absent metadata", () => {
  const { inventory, catalog, approved } = scenario("firestore");
  delete approved.value.collections.orders.additionalProperties;
  const closed = discoverDynamic(inventory, [catalog, approved]);
  assert.equal(closed.exact, true);
  assert.equal(closed.evidence[0].additionalProperties, false);
  assert(!("additionalProperties" in closed.document.collections.orders));
  const unknown = discoverDynamic(inventory, [approved]);
  assert.equal(unknown.document, null);
  assert.equal(unknown.exact, false);
});

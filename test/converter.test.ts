import { readFileSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { describe, it, expect } from "vite-plus/test";
import { fromNative, toNative, normalize, providers, type Provider } from "../src/index.ts";
const sample = (name: string) => readFileSync("docs/samples/" + name, "utf8");
const cli = (...args: string[]) =>
  execFileSync(process.execPath, ["bin/dbapi.cjs", ...args], { encoding: "utf8" });

describe("native adapters", () => {
  it("selects only released providers", () => {
    expect(providers).toEqual(["postgresql", "clickhouse", "redis"]);
    for (const k of ["mysql", "__proto__", "constructor"])
      expect(() => fromNative(k as Provider, "CREATE TABLE t(id int)")).toThrow(
        /Unsupported provider/,
      );
  });
  const cases: [Provider, string][] = [
    ["postgresql", "postgresql.sql"],
    ["postgresql", "composite.sql"],
    ["postgresql", "enum.sql"],
    ["clickhouse", "clickhouse.sql"],
    ["clickhouse", "materialized.sql"],
    ["redis", "redis.redis"],
    ["redis", "inventory.lua"],
  ];
  for (const [provider, file] of cases)
    it("round trips " + file + " including normalized generation", () => {
      const doc = fromNative(provider, sample(file)),
        full = normalize(doc);
      const native = toNative(doc);
      expect(toNative(full)).toBe(native);
      expect(normalize(fromNative(provider, native))).toEqual(full);
      expect(normalize(full)).toEqual(full);
      expect(JSON.parse(cli("from-native", provider, "docs/samples/" + file, "--json"))).toEqual(
        doc,
      );
    });
  it("emits type pointers and quotes literal labels correctly", () => {
    const doc = fromNative("postgresql", sample("enum.sql"));
    expect(doc).toHaveProperty("tables.orders.properties.state.type", "#/enums/order_state");
    expect(toNative(doc)).toContain("'can''t ship'");
    expect(() => fromNative("postgresql", "CREATE TYPE x AS ENUM ('a','a')")).toThrow(/Duplicate/);
  });
  it("detects loss and refuses non-physical metadata rather than dropping it", () => {
    const doc = fromNative("postgresql", sample("postgresql.sql"));
    expect(() => toNative({ ...doc, info: { title: "source", version: "1" } })).toThrow(/#\/info/);
    expect(() => toNative({ ...doc, unknown: true })).toThrow();
    expect(() =>
      toNative({ dbapi: "0.1.0", database: "postgresql", tables: { empty: {} } }),
    ).toThrow();
  });
  it("preserves distinct column types during normalization", () => {
    const doc = fromNative("postgresql", "CREATE TABLE orders (id bigint PRIMARY KEY)");
    const changed = fromNative("postgresql", "CREATE TABLE orders (id integer PRIMARY KEY)");
    expect(normalize(doc)).not.toEqual(normalize(changed));
  });
});
describe("Redis declaration boundaries", () => {
  for (const s of [
    'FT.CREATE products ON HASH PREFIX 1 "item name:" SCHEMA "full name" TEXT WEIGHT 2 price NUMERIC SORTABLE',
    "FT.CREATE tags ON JSON PREFIX 2 a: b: SCHEMA $.type AS kind TAG",
    "FT.CREATE vectors SCHEMA v VECTOR HNSW 6 TYPE FLOAT32 DIM 128 DISTANCE_METRIC COSINE",
    'FT.CREATE idx PREFIX 1 x: LANGUAGE english SCHEMA sku TAG SEPARATOR ","',
    "FT.CREATE __proto__ ON HASH PREFIX 1 constructor SCHEMA id TAG",
  ])
    it("keeps " + s, () => {
      const doc = fromNative("redis", s);
      expect(fromNative("redis", toNative(doc))).toEqual(doc);
    });
  for (const s of [
    "SET x 1",
    "FT.CREATE idx SCHEMA",
    "FT.CREATE i PREFIX 2 a: SCHEMA name TAG",
    "FT.CREATE i SCHEMA x TAG x TEXT",
    "FT.CREATE i SCHEMA x VECTOR HNSW 6 TYPE FLOAT32",
    "FT.CREATE i SCHEMA x TAG\nDEL user",
  ])
    it("rejects " + s, () => expect(() => fromNative("redis", s)).toThrow());
});

it("treats a provider default language and single field order consistently", () => {
  const doc = {
    dbapi: "0.1.0",
    database: "postgresql",
    tables: { events: { properties: { created: { type: "timestamp", $default: "now()" } } } },
  };
  const generated = fromNative("postgresql", toNative(doc));
  expect(normalize({ ...generated, database: { type: "postgresql", language: "sql" } })).toEqual(
    normalize(doc),
  );
});

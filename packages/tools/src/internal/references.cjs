// Local-file implementation of the DBAPI composition profile.
const assert = require("node:assert/strict");
const fs = require("node:fs"),
  path = require("node:path"),
  Y = require("yaml");
const { pathToFileURL, fileURLToPath } = require("node:url");
const { escape, normalizeConstraints } = require("./constraints.cjs");
function resolve(root, fragment) {
  assert(
    typeof fragment === "string" && /^#(?:\/[^#\s]*)?$/.test(fragment),
    "Expected a URI fragment: " + fragment,
  );
  const pointer = decodeURIComponent(fragment.slice(1));
  if (!pointer) return root;
  assert(!/~(?![01])/.test(pointer), "Invalid JSON Pointer " + fragment);
  return pointer
    .slice(1)
    .split("/")
    .reduce((value, token) => {
      const key = token.replaceAll("~1", "/").replaceAll("~0", "~");
      if (Array.isArray(value)) assert(/^(0|[1-9][0-9]*)$/.test(key), "Invalid array index");
      assert(
        value !== null && typeof value === "object" && Object.hasOwn(value, key),
        "Unresolved " + fragment,
      );
      return value[key];
    }, root);
}
function load(entry, workspace = path.dirname(entry)) {
  const boundary = fs.realpathSync(workspace);
  const cache = new Map(),
    active = new Set();
  function local(file) {
    const real = fs.realpathSync(file);
    const rel = path.relative(boundary, real);
    assert(
      !path.isAbsolute(rel) && rel !== ".." && !rel.startsWith(".." + path.sep),
      "Outside workspace",
    );
    return real;
  }
  function fileAt(base, ref) {
    assert(
      typeof ref === "string" && ref.length && !/^[a-z][a-z0-9+.-]*:|^\/|[?#\\]/i.test(ref),
      "Expected relative file",
    );
    return local(fileURLToPath(new URL(ref, pathToFileURL(base))));
  }
  let composed;
  function read(file) {
    if (cache.has(file)) return cache.get(file);
    assert(!active.has(file), "Circular include at " + file);
    active.add(file);
    try {
      const data = Y.parse(fs.readFileSync(file, "utf8"), { maxAliasCount: 0 });
      // Restrict includes to declaration maps. Never interpret a literal field in a request.
      const groups = Object.entries(data ?? {})
        .filter(([key]) => !["database", "dbapi", "info", "components", "extensions"].includes(key))
        .map(([, v]) => v);
      if (data?.dbapi)
        for (const group of [
          ...groups,
          data.components?.schemas,
          ...Object.values(data.extensions ?? {}),
        ]) {
          for (const [key, value] of Object.entries(group || {})) {
            if (
              value &&
              typeof value === "object" &&
              Object.hasOwn(value, "include") &&
              typeof value.include === "string"
            ) {
              assert.equal(Object.keys(value).length, 1, "An include cannot have siblings");
              group[key] = structuredClone(read(fileAt(file, value.include)));
            }
          }
        }
      if (data && typeof data === "object" && typeof data.include === "string") {
        assert.equal(Object.keys(data).length, 1, "An include cannot have siblings");
        return read(fileAt(file, data.include));
      }
      if (file === main) composed = data;
      const document = data?.dbapi ? require("./compact.mjs").expand(data) : data;
      cache.set(file, document);
      return document;
    } finally {
      active.delete(file);
    }
  }
  const main = local(entry),
    document = read(main);
  const result = {
    document,
    composed: composed ?? document,
    lookup(ref, root = document) {
      const hash = ref.indexOf("#");
      if (hash === 0) return resolve(root, ref);
      const target = read(fileAt(main, hash < 0 ? ref : ref.slice(0, hash)));
      return hash < 0 ? target : resolve(target, ref.slice(hash));
    },
  };
  for (const kind of Object.values(document?.extensions ?? {}))
    for (const item of Object.values(kind)) {
      if (item.target) result.lookup(item.target);
      for (const ref of item.dependsOn ?? []) result.lookup(ref);
    }
  return result;
}
module.exports = { escape, resolve, load, normalizeConstraints };

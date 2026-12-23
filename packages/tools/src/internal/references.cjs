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
  const directive = (value, key) =>
    value !== null &&
    typeof value === "object" &&
    !Array.isArray(value) &&
    Object.hasOwn(value, key) &&
    typeof value[key] === "string";
  // Compose a file. With `declarations`, the file supplies a declaration and a root $ref is a directive.
  // Returns the composed data with the physical file that holds its root.
  function compose(file, declarations) {
    const key = (declarations ? "d:" : "s:") + file;
    if (cache.has(key)) return cache.get(key);
    assert(!active.has(file), "Circular include at " + file);
    active.add(file);
    try {
      const data = Y.parse(fs.readFileSync(file, "utf8"), { maxAliasCount: 0 });
      // Restrict directives to declaration maps. Never interpret a literal field in a request.
      // Component schemas accept include only: a JSON Schema $ref keeps its own meaning.
      const groups = Object.entries(data ?? {})
        .filter(([key]) => !["database", "dbapi", "info", "components", "extensions"].includes(key))
        .map(([, v]) => v);
      if (data?.dbapi) {
        for (const group of [...groups, ...Object.values(data.extensions ?? {})])
          for (const [key, value] of Object.entries(group || {}))
            if (directive(value, "include") || directive(value, "$ref"))
              group[key] = insert(file, value);
        for (const [key, value] of Object.entries(data.components?.schemas || {}))
          if (directive(value, "include")) data.components.schemas[key] = insert(file, value, false);
      }
      const result =
        directive(data, "include") || (declarations && directive(data, "$ref"))
          ? locate(file, data, declarations)
          : { data, file };
      cache.set(key, result);
      return result;
    } finally {
      active.delete(file);
    }
  }
  // Replace an include or $ref directive found in `base` with the content it names.
  function insert(base, value, declarations = true) {
    return locate(base, value, declarations).data;
  }
  function locate(base, value, declarations) {
    if (directive(value, "include")) {
      assert.equal(Object.keys(value).length, 1, "An include cannot have siblings");
      const target = fileAt(base, value.include),
        content = compose(target, declarations);
      return { data: structuredClone(expanded(content.data)), file: content.file };
    }
    assert.equal(Object.keys(value).length, 1, "A $ref directive cannot have siblings");
    const hash = value.$ref.indexOf("#");
    assert(hash !== 0, "A $ref directive requires a file. Use a global pointer within a document");
    const target = fileAt(base, hash < 0 ? value.$ref : value.$ref.slice(0, hash)),
      fragment = hash < 0 ? "#" : value.$ref.slice(hash);
    const id = "r:" + target + fragment;
    assert(!active.has(id), "Circular $ref at " + target + fragment);
    active.add(id);
    try {
      const content = compose(target, true);
      const data = resolve(content.data, fragment);
      if (directive(data, "include") || directive(data, "$ref"))
        return locate(content.file, data, true);
      return { data: structuredClone(data), file: content.file };
    } finally {
      active.delete(id);
    }
  }
  const documents = new WeakMap();
  function expanded(data) {
    if (!data?.dbapi) return data;
    if (!documents.has(data)) documents.set(data, require("./compact.mjs").expand(data));
    return documents.get(data);
  }
  function read(file) {
    const { data } = compose(file, false);
    if (file === main && !composed) composed = data;
    return expanded(data);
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

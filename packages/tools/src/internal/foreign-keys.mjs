// Internal catalog projection. The public property syntax is handled by links.mjs.
// A compiled key is transient. Only property declarations are serialized.
const escape = (s) => encodeURIComponent(s.replaceAll("~", "~0").replaceAll("/", "~1"));
const pointer =
  /^([^#\s]*#\/(?:tables|foreignTables|collections|nodeTypes|edgeTypes)\/[^/#\s]+)\/properties\/[^/#\s]+$/;
const actions = new Set(["CASCADE", "RESTRICT", "NO ACTION", "SET NULL", "SET DEFAULT"]);
const allowed = new Set([
  "id",
  "fieldOrder",
  "targetOrder",
  "implicit",
  "onUpdate",
  "onDelete",
  "match",
  "deleteFields",
  "deferrable",
  "initially",
  "validation",
  "extension",
  "comment",
  "description",
  "dependsOn",
]);
function check(ok, message) {
  if (!ok) throw Error(message);
}
function owner(ref) {
  const match = typeof ref === "string" && pointer.exec(ref);
  check(match, "Expected global foreign key property pointer");
  return match[1];
}
function propertyMap(table, root) {
  return new Map(
    Object.entries(table.properties ?? {}).map(([key, p]) => [
      root + "/properties/" + escape(key),
      p,
    ]),
  );
}
function ordered(table, properties, fields) {
  const order = table.propertyOrder ?? [...properties.keys()];
  const subset = order.filter((ref) => fields.has(ref));
  check(
    subset.length === fields.size && new Set(subset).size === fields.size,
    "Invalid propertyOrder for foreign key",
  );
  return subset;
}

function targetKey(target) {
  return decodeURIComponent(target.split("/").at(-1)).replaceAll("~1", "/").replaceAll("~0", "~");
}
// Only the target key and canonical collision suffixes denote anonymous mappings.
function implicit(key, target) {
  const base = targetKey(target);
  return (
    key === base ||
    (key.startsWith(base + "~") && /^(?:[2-9]|[1-9]\d+)$/.test(key.slice(base.length + 1)))
  );
}

export function attachForeignKey(table, fields, targets, options = {}, reservedNames = new Set()) {
  check(fields.length && fields.length === targets.length, "Foreign key arity mismatch");
  const properties = propertyMap(table, owner(fields[0]));
  const { name, ...metadata } = options;
  const natural = ordered(table, properties, new Set(fields));
  const repeated = natural.length !== fields.length;
  const target = owner(targets[0]);
  check(
    targets.every((p) => owner(p) === target),
    "Mixed foreign key targets",
  );
  check(
    fields.every((p) => properties.has(p)),
    "Unknown local foreign key property",
  );
  const used = new Set();
  for (const p of properties.values())
    for (const key of Object.keys(p.foreignKeys ?? {})) used.add(key);
  let key = name;
  if (name === undefined) {
    const base = targetKey(target);
    key = base;
    let suffix = 2;
    while (used.has(key) || reservedNames.has(key)) key = base + "~" + suffix++;
  } else {
    check(
      typeof name === "string" && name.length && !used.has(name),
      "Duplicate or empty foreign key name " + name,
    );
    if (implicit(name, target)) metadata.name = name;
  }
  if (repeated) metadata.targetOrder = [...targets];
  if (repeated || natural.some((p, i) => p !== fields[i])) metadata.fieldOrder = [...fields];
  fields.forEach((p, i) => {
    const declarations = (properties.get(p).foreignKeys ??= {});
    Object.defineProperty(declarations, key, {
      value: { references: targets[i], ...(i === 0 ? metadata : {}) },
      enumerable: true,
      writable: true,
      configurable: true,
    });
  });
}

// Render in declaration order. Compare by key so reordering independent
// declarations never changes a migration plan. Member order remains significant.
export function foreignKeys(table, root) {
  return [...foreignKeyMap(table, root).values()];
}

export function foreignKeyMap(table, root) {
  const properties = propertyMap(table, root);
  const groups = new Map();
  const order = new Set([...(table.propertyOrder ?? []), ...properties.keys()]);
  for (const field of order) {
    const p = properties.get(field);
    // A partial inventory can retain order entries for omitted properties.
    // Full document validation checks propertyOrder separately.
    if (!properties.has(field)) continue;
    check(!Object.hasOwn(p, "foreignKey"), field + " use foreignKeys");
    if (!Object.hasOwn(p, "foreignKeys")) continue;
    check(
      p.foreignKeys &&
        typeof p.foreignKeys === "object" &&
        !Array.isArray(p.foreignKeys) &&
        Object.keys(p.foreignKeys).length,
      field + " expected nonempty foreignKeys map",
    );
    for (const [key, entry] of Object.entries(p.foreignKeys)) {
      check(
        key.length && entry && typeof entry === "object" && !Array.isArray(entry),
        field + " invalid foreign key",
      );
      const { name, references, ...options } = entry;
      if (name !== undefined)
        check(typeof name === "string" && name.length, field + " invalid foreign key name");
      for (const option of Object.keys(options))
        check(allowed.has(option), field + " unsupported foreign key field " + option);
      const members = groups.get(key) ?? new Map();
      members.set(field, entry);
      groups.set(key, members);
    }
  }
  const names = new Set();
  const compiled = new Map();
  for (const [key, members] of groups) {
    const natural = ordered(table, properties, members);
    const declared = [...members.values()].find((m) => Object.hasOwn(m, "fieldOrder"));
    const fields = declared ? declared.fieldOrder : natural;
    check(
      Array.isArray(fields) &&
        (fields.length === members.size || declared?.targetOrder?.length === fields.length) &&
        new Set(fields).size === members.size &&
        fields.every((f) => members.has(f)),
      root + " invalid foreign key fieldOrder",
    );
    const { references, fieldOrder, targetOrder, ...options } = members.get(fields[0]);
    const target = owner(references);
    if (!implicit(key, target)) options.name ??= key;
    if (options.name !== undefined) {
      check(
        !names.has(options.name),
        root + " duplicate physical foreign key name " + options.name,
      );
      names.add(options.name);
    }
    const targets = fields.map((field, i) => {
      const member = members.get(field);
      if (field !== fields[0])
        check(
          Object.keys(member).every((k) => k === "references"),
          field + " foreign key options belong on the first member",
        );
      const ref = targetOrder?.[i] ?? member.references;
      check(owner(ref) === target, field + " mixed foreign key targets");
      return ref;
    });
    check(new Set(targets).size === targets.length, root + " duplicate foreign key target");
    for (const key of ["onDelete", "onUpdate"])
      if (options[key] !== undefined) check(actions.has(options[key]), root + " invalid " + key);
    if (options.match !== undefined)
      check(["simple", "full", "partial"].includes(options.match), root + " invalid match");
    if (options.initially !== undefined)
      check(
        options.deferrable === true && ["deferred", "immediate"].includes(options.initially),
        root + " invalid foreign key deferral",
      );
    const deleted = options.deleteFields;
    if (deleted !== undefined)
      check(
        ["SET NULL", "SET DEFAULT"].includes(options.onDelete) &&
          Array.isArray(deleted) &&
          deleted.length &&
          new Set(deleted).size === deleted.length &&
          deleted.every((ref) => members.has(ref)),
        root + " invalid foreign key deleteFields",
      );
    compiled.set(key, { ...options, fields, targets, target });
  }
  return compiled;
}

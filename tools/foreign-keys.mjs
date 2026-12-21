// Shared by the browser SQL adapter, catalog readers and Node validators.
// A compiled key is transient. Only property declarations are serialized.
const escape = (s) => encodeURIComponent(s.replaceAll("~", "~0").replaceAll("/", "~1"));
const pointer = /^([^#\s]*#\/(?:tables|foreignTables|collections|nodeTypes|edgeTypes)\/[^/#\s]+)\/properties\/[^/#\s]+$/;
const actions = new Set(["CASCADE", "RESTRICT", "NO ACTION", "SET NULL", "SET DEFAULT"]);
const allowed = new Set([
  "name", "group", "id", "fieldOrder", "onUpdate", "onDelete", "match", "deleteFields",
  "deferrable", "initially", "validation", "extension", "comment", "description", "dependsOn",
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
  return new Map(Object.entries(table.properties ?? {}).map(([key, p]) => [
    root + "/properties/" + escape(key), p,
  ]));
}
function ordered(table, properties, fields) {
  const order = table.propertyOrder ?? [...properties.keys()];
  const subset = order.filter((ref) => fields.has(ref));
  check(subset.length === fields.size && new Set(subset).size === fields.size, "Invalid propertyOrder for foreign key");
  return subset;
}

export function attachForeignKey(table, fields, targets, options = {}) {
  check(fields.length && fields.length === targets.length, "Foreign key arity mismatch");
  const properties = propertyMap(table, owner(fields[0]));
  const optionsCopy = { ...options };
  const membership = {};
  if (options.name !== undefined) membership.name = options.name;
  else if (fields.length > 1 || options.group !== undefined) {
    const groups = new Set();
    for (const p of properties.values()) for (const f of p.foreignKeys ?? []) groups.add(f.group);
    let i = 1;
    while (groups.has("fk_" + i)) i++;
    membership.group = options.group ?? "fk_" + i;
  }
  const natural = ordered(table, properties, new Set(fields));
  check(natural.length === fields.length, "Duplicate foreign key property");
  const target = owner(targets[0]);
  check(targets.every((p) => owner(p) === target), "Mixed foreign key targets");
  check(fields.every((p) => properties.has(p)), "Unknown local foreign key property");
  if (natural.some((p, i) => p !== fields[i])) optionsCopy.fieldOrder = [...fields];
  fields.forEach((p, i) => {
    (properties.get(p).foreignKeys ??= []).push({
      ...membership, references: targets[i], ...(i === 0 ? optionsCopy : {}),
    });
  });
}

export function foreignKeys(table, root) {
  const properties = propertyMap(table, root);
  const groups = new Map();
  for (const [field, p] of properties) {
    check(!Object.hasOwn(p, "foreignKey"), field + " use foreignKeys");
    if (!Object.hasOwn(p, "foreignKeys")) continue;
    check(Array.isArray(p.foreignKeys) && p.foreignKeys.length, field + " expected nonempty foreignKeys array");
    for (const entry of p.foreignKeys) {
      check(entry && typeof entry === "object" && !Array.isArray(entry), field + " invalid foreign key");
      const { name, group, references, ...options } = entry;
      check(name === undefined || group === undefined, field + " use name or group");
      for (const v of [name, group]) if (v !== undefined)
        check(typeof v === "string" && v.trim(), field + " invalid foreign key identity");
      for (const key of Object.keys(options)) check(allowed.has(key), field + " unsupported foreign key field " + key);
      const key = name !== undefined ? "name:" + name : group !== undefined ? "group:" + group : Symbol();
      const members = groups.get(key) ?? new Map();
      check(!members.has(field), field + " duplicate foreign key member");
      members.set(field, entry);
      groups.set(key, members);
    }
  }
  return [...groups.values()].map((members) => {
    const natural = ordered(table, properties, members);
    const declared = [...members.values()].find((m) => Object.hasOwn(m, "fieldOrder"));
    const fields = declared ? declared.fieldOrder : natural;
    check(Array.isArray(fields) && fields.length === members.size &&
      new Set(fields).size === members.size && fields.every((f) => members.has(f)), root + " invalid foreign key fieldOrder");
    const { references, fieldOrder, ...options } = members.get(fields[0]);
    const target = owner(references);
    const targets = fields.map((field, i) => {
      const member = members.get(field);
      if (i) check(Object.keys(member).every((k) => ["name", "group", "references"].includes(k)),
        field + " foreign key options belong on the first member");
      check(owner(member.references) === target, field + " mixed foreign key targets");
      return member.references;
    });
    check(new Set(targets).size === targets.length, root + " duplicate foreign key target");
    for (const key of ["onDelete", "onUpdate"]) if (options[key] !== undefined)
      check(actions.has(options[key]), root + " invalid " + key);
    if (options.match !== undefined) check(["simple", "full", "partial"].includes(options.match), root + " invalid match");
    if (options.initially !== undefined)
      check(options.deferrable === true && ["deferred", "immediate"].includes(options.initially), root + " invalid foreign key deferral");
    const deleted = options.deleteFields;
    if (deleted !== undefined) check(["SET NULL", "SET DEFAULT"].includes(options.onDelete) &&
      Array.isArray(deleted) && deleted.length && new Set(deleted).size === deleted.length &&
      deleted.every((ref) => members.has(ref)), root + " invalid foreign key deleteFields");
    return { ...options, fields, targets, target };
  });
}

import { derived, constraintList } from "./format.mjs";
import { expand } from "./compact.mjs";

const decode = (s) => decodeURIComponent(s).replaceAll("~1", "/").replaceAll("~0", "~");
const ensure = (value, msg) => {
  if (!value) throw Error(msg);
};
const encode = (s) => encodeURIComponent(s.replaceAll("~", "~0").replaceAll("/", "~1"));
const pgProfiles = new Set(["postgresql", "supabase", "timescaledb"]);

// An omitted target list always selects the primary key. A unique index
// covering the same fields cannot substitute for an ineligible primary key.
function implicitFields(parent, provider) {
  const keys = constraintList(parent).filter(([, kind]) => kind === "primaryKey");
  ensure(keys.length === 1, "Missing primary key or ambiguous primary key");
  const [, , key] = keys[0];
  if (pgProfiles.has(provider)) ensure(!key.deferrable, "Ineligible deferrable primary key");
  ensure(
    Array.isArray(key.fields) && new Set(key.fields).size === key.fields.length,
    "Invalid primary key",
  );
  return key.fields;
}

// Revision is an input provenance token, independent of server and API versions.
export function checkRevision(revision, source) {
  ensure(typeof revision === "string" && revision.trim(), "Expected an explicit source revision");
  ensure(source?.revision === revision, "Dependency revision mismatch for " + revision);
}

// Compose only referenced local parents from caller-supplied DBAPI snapshots.
// Never dereference remote files or use a live catalog as a historical fallback.
export function resolveImplicitParents(input, options = {}) {
  const { revision, dependencies = [], draft = false, diagnostics = [] } = options;
  ensure(
    typeof draft === "boolean" && (!draft || Array.isArray(options.diagnostics)),
    "A draft requires a diagnostics array",
  );
  const document = expand(input);
  const db = document.database;
  ensure(document.dbapi === "0.1.0" && db?.type, "Expected a DBAPI 0.1.0 document");
  const sources = dependencies.map((source) => {
    checkRevision(revision, source);
    const doc = expand(source.document);
    ensure(
      doc?.dbapi === document.dbapi && doc.database?.type === db.type,
      "Dependency provider mismatch",
    );
    for (const field of ["name", "catalog", "defaultNamespace"])
      ensure(doc.database[field] === db[field], "Dependency scope mismatch for " + field);
    return doc.tables ?? {};
  });
  const tables = document.tables ?? {};
  const queue = Object.keys(tables);
  for (const table of queue) {
    const root = "#/tables/" + encode(table);
    for (const [field, property] of Object.entries(tables[table].properties ?? {})) {
      for (const [key, fk] of Object.entries(property.foreignKeys ?? {})) {
        const target = typeof fk === "string" ? fk : fk.references;
        if (typeof target !== "string" || !/^#\/tables\/[^/]+$/.test(target)) continue;
        const name = decode(target.split("/").at(-1));
        const pointer = root + "/properties/" + encode(field) + "/foreignKeys/" + encode(key);
        const fact = { revision, pointer, target };
        if (!Object.hasOwn(tables, name)) {
          const matches = sources.filter((source) => Object.hasOwn(source, name));
          if (matches.length > 1) {
            const reason = "Ambiguous parent " + target;
            diagnostics.push({ ...fact, status: "invalid", reason });
            throw Error(reason);
          }
          if (!matches.length) {
            const reason = "Unresolved implicit foreign key target " + target;
            diagnostics.push({ ...fact, status: "pending", reason });
            ensure(draft, reason);
            continue;
          }
          Object.defineProperty(tables, name, {
            value: matches[0][name],
            enumerable: true,
            writable: true,
            configurable: true,
          });
          queue.push(name);
        }
        try {
          const [resolved] = links(tables[table], root, () => tables[name], db.type, {
            field,
            key,
          });
          const pairs = resolved.fields.map((source, i) => ({ [source]: resolved.targets[i] }));
          diagnostics.push({ ...fact, status: "resolved", pairs });
        } catch (error) {
          diagnostics.push({ ...fact, status: "invalid", reason: error.message });
          throw error;
        }
      }
    }
  }
  return document;
}
export function links(owner, root, lookup, provider, only) {
  const result = [];
  for (const [column, p] of Object.entries(owner.properties))
    for (const [key, value] of Object.entries(p.foreignKeys ?? {})) {
      if (only && (column !== only.field || key !== only.key)) continue;
      const {
        references,
        fields: explicit,
        ...options
      } = typeof value === "string" ? { references: value } : value;
      const pairs = Array.isArray(references)
        ? references.map((pair) => {
            ensure(
              pair &&
                typeof pair === "object" &&
                !Array.isArray(pair) &&
                Object.keys(pair).length === 1,
              "Expected single-entry mapping",
            );
            return Object.entries(pair)[0];
          })
        : null;
      ensure(!pairs || pairs.length >= 2, "Expected composite mapping");
      const fields = pairs ? pairs.map(([s]) => s) : (explicit ?? [column]);
      ensure(
        fields[0] === column && fields.every((s) => Object.hasOwn(owner.properties, s)),
        "Invalid foreign key source " + column,
      );
      let target,
        implicit = false;
      let targets = (pairs ? pairs.map(([, v]) => v) : [references]).map((v) => {
        ensure(typeof v === "string" && v, "Expected foreign key reference");
        const match = v.match(
          /^([^#\s]*#\/(?:tables|foreignTables|collections|nodeTypes|edgeTypes)\/[^/]+)(?:\/properties\/([^/]+))?$/,
        );
        ensure(match || !v.includes("#/"), "Invalid foreign key reference " + v);
        const parent = match?.[1] ?? root;
        ensure(!target || target === parent, "Mixed foreign key targets");
        target = parent;
        if (!match) return v;
        if (!match[2]) {
          ensure(!pairs, "Expected target property");
          implicit = true;
          return;
        }
        ensure(parent !== root, "Use local property name for self-reference");
        return decode(match[2]);
      });
      const parent = lookup(target);
      ensure(parent?.properties, "Unknown foreign key target " + target);
      ensure(
        !explicit || (implicit && fields.length > 1),
        "fields require implicit composite target",
      );
      if (implicit) targets = implicitFields(parent, provider);
      ensure(targets?.length === fields.length, "Missing primary key or mismatched arity");
      ensure(
        targets.every((n) => Object.hasOwn(parent.properties, n)),
        "Unknown referenced property",
      );
      if (pgProfiles.has(provider)) {
        ensure(new Set(targets).size === fields.length, "Duplicate referenced property");
        const matches = (names) =>
          names?.length === targets.length && targets.every((n) => names.includes(n));
        const key = constraintList(parent).some(
          ([, kind, c]) =>
            ["primaryKey", "unique"].includes(kind) && !c.deferrable && matches(c.fields),
        );
        const index = Object.values(parent.indexes ?? {}).some(
          (i) =>
            i.unique &&
            !("$where" in i) &&
            matches(i.keys?.map((t) => (typeof t === "string" ? t : t.field))),
        );
        ensure(key || index, "Expected an eligible referenced primary or unique key on " + target);
      }
      if (options.deleteFields)
        ensure(
          ["SET NULL", "SET DEFAULT"].includes(options.onDelete) &&
            options.deleteFields.every((f) => fields.includes(f)),
          "Invalid deleteFields",
        );
      ensure(!options.initially || options.deferrable, "Invalid timing");
      if (!derived(key, decode(target.split("/").at(-1)))) options.name ??= key;
      result.push({ ...options, fields, targets, target, implicit });
    }
  return result;
}

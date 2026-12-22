const { escape } = require("../../../tools/src/internal/references.cjs");
const { attachForeignKey } = require("../../../tools/src/internal/foreign-keys.mjs");
const { compact } = require("../../../tools/src/internal/flags.cjs");
const ptr = (...path) => "#/" + path.map(escape).join("/");
const field = (table, name) => ptr("tables", table, "properties", name);
const map = () => Object.create(null);
const native = () => ({ mode: "native" });
function put(parent, group, name, value) {
  const members = (parent[group] ??= map());
  if (Object.hasOwn(members, name)) throw Error("Duplicate " + group + " " + name);
  members[name] = value;
}
function logical(type) {
  if (/^Array\(|\[\]$/.test(type)) return "array";
  if (/^(bigint|smallint|integer|U?Int\d+)$/i.test(type)) return "integer";
  if (/^(numeric|decimal|float|double|real)/i.test(type)) return "number";
  if (/^(text|character|varchar|String|Date|timestamp|uuid|LowCardinality\(String\))/i.test(type))
    return "string";
  if (/^bool/i.test(type)) return "boolean";
}
function convert(provider, catalog, namespace = "sales") {
  const pg = provider === "postgresql";
  const doc = { database: { type: provider, defaultNamespace: namespace } };
  if (catalog.version) doc.database.version = catalog.version;
  const issues = [];
  function gap(code, path, message) {
    issues.push({ code, path, message });
  }
  gap(
    "CONTRACT",
    "#",
    "No stable IDs, wire serialization, enabled actions or operation contracts inferred.",
  );
  const groups = map();
  for (const e of catalog.enums || []) {
    const values = ((doc.enums ??= map())[e.name] ??= {
      name: e.name,
      values: map(),
      options: { order: [] },
    });
    values.values[e.label] = { value: e.label };
    values.options.order.push(e.label);
  }
  for (const o of catalog.objects) {
    if (!pg && o.name.startsWith(".inner_id.")) continue;
    const group = pg
      ? { v: "views", m: "materializedViews" }[o.kind]
      : { View: "views", MaterializedView: "materializedViews" }[o.engine];
    groups[o.name] = group || "tables";
    const entity = { name: o.name, properties: map(), actions: [] };
    if (pg && o.owner) entity.owner = { principal: o.owner };
    if (o.description != null) entity.comment = o.description;
    put(doc, groups[o.name], o.name, entity);
    const path = ptr(groups[o.name], o.name);
    if (group) {
      entity.query = o.query || o.as_select;
      gap(
        "VIEW",
        path,
        pg
          ? "Catalog nullability is conservative. Dependencies cover local relations only."
          : "Only simple " +
              namespace +
              " FROM/JOIN names are inferred. Verify refresh and target semantics.",
      );
    }
    if (pg && ["p", "f"].includes(o.kind))
      gap(
        "TABLE_KIND",
        path,
        "Partition or foreign table configuration needs additional extraction.",
      );
    if (!pg) {
      require("../../../tools/src/internal/clickhouse.cjs").storage(entity, o, group);
      if (!group) {
        gap("ENGINE", path, "Verify engine defaults. Layout does not establish uniqueness.");
        // Only accept one terminal, simple comparison.
        const check = o.create_table_query.match(
          /, CONSTRAINT (\w+) CHECK (\w+ (?:>=|=|<=|>|<) -?\d+)\) ENGINE/,
        );
        if (check)
          put(entity, "constraints", check[1], {
            kind: "check",
            expression: check[2],
            validation: native(),
          });
        if ((o.create_table_query.match(/\bCONSTRAINT\b/g) || []).length > Number(!!check))
          gap("CHECK", path, "Unmapped CHECK omitted. Review catalog evidence.");
      }
    }
  }
  for (const s of catalog.security ?? []) {
    if (s.invoker) doc.views[s.name].security = "invoker";
    if (s.forced) throw Error("Forced row security requires additional extraction on " + s.name);
    if (s.enabled) doc.tables[s.name].rowSecurity = { mode: "enabled" };
  }
  for (const p of catalog.policies ?? []) {
    if (
      p.cmd !== "SELECT" ||
      p.permissive !== "PERMISSIVE" ||
      p.roles.length !== 1 ||
      p.roles[0] !== "public" ||
      !p.qual ||
      p.with_check
    )
      throw Error("Unsupported row policy " + p.name);
    put(doc.tables[p.owner], "policies", p.name, {
      command: "select",
      mode: "permissive",
      roles: [{ principal: "PUBLIC" }],
      $using: p.qual,
    });
  }
  for (const f of catalog.routines ?? []) {
    const args = f.names ?? [];
    if (
      !f.body ||
      args.length !== f.types.length ||
      args.some((n) => !n) ||
      !/^\s*SELECT\s/i.test(f.body)
    )
      throw Error("Unsupported routine signature or implementation " + f.name);
    put(doc, "functions", f.name, {
      name: f.name,
      parameters: Object.fromEntries(args.map((n, i) => [n, { type: f.types[i], mode: "in" }])),
      parameterOrder: args,
      returns: { type: f.result, cardinality: "one" },
      security: "invoker",
      volatility: { i: "immutable", s: "stable", v: "volatile" }[f.volatility],
      $body: f.body,
    });
  }
  for (const c of catalog.columns) {
    const group = groups[c.owner];
    if (!group) continue;
    const path = ptr(group, c.owner, "properties", c.name);
    const t = c.type.replace(/^Nullable\((.*)\)$/, "$1");
    const p = { nativeType: c.type, nullable: pg ? !c.mandatory : t !== c.type };
    if (c.enum_type && Object.hasOwn(doc.enums || {}, c.typename)) {
      p.type = "string";
      p.typeRef = ptr("enums", c.typename);
    } else if (
      t === "jsonb" &&
      c.mandatory &&
      catalog.constraints.some(
        (k) =>
          k.owner === c.owner &&
          k.validated &&
          k.expression === "(jsonb_typeof(" + c.name + ") = 'object'::text)",
      )
    ) {
      p.type = "object";
      gap(
        "JSON_SCHEMA",
        path,
        "Validated top-level object only. Nested keys and document schema are unknown.",
      );
    } else if (logical(t)) p.type = logical(t);
    else gap("TYPE", path, "Native type only. Supply logical shape and validation for " + t + ".");
    if (p.type === "array") gap("ELEMENT", path, "Element type retained only in nativeType.");
    if (c.description != null) p.comment = c.description;
    if (c.identity_kind) {
      p.generation = {
        kind: "identity",
        mode: c.identity_kind === "a" ? "always" : "byDefault",
        ...c.identity_settings,
      };
      if (!p.generation.cycle) delete p.generation.cycle;
    }
    if (c.generated || ["MATERIALIZED", "ALIAS"].includes(c.default_kind)) {
      p.options = {
        generation: c.default_kind || "stored",
        expression: c.expression || c.default_expression,
      };
    } else if (c.expression || c.default_kind === "DEFAULT") {
      const source = c.expression || c.default_expression;
      // Only remove an ordinary quoted string's cast when the column type
      // supplies it. Preserve casts for JSONB, functions and arbitrary SQL.
      const match = /^'((?:[^'\\]|'')*)'(?:::(.+))?$/.exec(source);
      const safe =
        match && (!match[2] || (match[2] === c.type && (c.enum_type || c.type === "text")));
      p.default = safe ? { literal: match[1].replaceAll("''", "'") } : { expression: source };
    }
    if (c.compression_codec) (p.options ??= {}).codec = c.compression_codec;
    put(doc[group][c.owner], "properties", c.name, p);
    (doc[group][c.owner].propertyOrder ??= []).push(path);
  }
  for (const k of catalog.constraints || []) {
    const owner = doc.tables[k.owner],
      fields = (k.fields || []).map((n) => field(k.owner, n));
    if (k.kind === "f") {
      if (!k.target) throw Error("Foreign key outside " + namespace + ": " + k.definition);
      const modes = {
        a: "NO ACTION",
        r: "RESTRICT",
        c: "CASCADE",
        n: "SET NULL",
        d: "SET DEFAULT",
      };
      const options = {
        name: k.name,
        validation: { mode: "native", state: k.validated ? "validated" : "unvalidated" },
        onDelete: modes[k.delete_action],
        onUpdate: modes[k.update_action],
        match: { s: "simple", f: "full", p: "partial" }[k.match_type],
      };
      if (k.deferrable_flag)
        Object.assign(options, {
          deferrable: true,
          initially: k.deferred ? "deferred" : "immediate",
        });
      if (k.delete_fields) options.deleteFields = k.delete_fields.map((n) => field(k.owner, n));
      attachForeignKey(
        owner,
        fields,
        k.targets.map((n) => field(k.target, n)),
        options,
      );
      continue;
    }
    const kind = { p: "primaryKey", u: "unique", c: "check" }[k.kind];
    if (!kind) {
      gap("CONSTRAINT", ptr("tables", k.owner), k.definition);
      continue;
    }
    const c = {
      kind,
      fields,
      validation: native(),
      deferrable: k.deferrable_flag,
      options: { validated: k.validated },
    };
    if (k.kind === "u")
      gap(
        "UNIQUE_NAME_ORIGIN",
        ptr("tables", k.owner, "constraints", "unique", k.name),
        "Catalog name preserved. Authorship is unknown without matching original DDL.",
      );
    if (k.expression) c.expression = k.expression;
    if (k.deferrable_flag) c.initially = k.deferred ? "deferred" : "immediate";
    if (k.nulls_equal) c.nullsNotDistinct = true;
    if (k.covered) c.include = k.covered.map((n) => field(k.owner, n));
    put(owner, "constraints", k.name, c);
  }
  for (const i of catalog.indexes) {
    const owner = doc[groups[i.owner]][i.owner];
    const path = ptr(groups[i.owner], i.owner, "indexes", i.name);
    if (!pg) {
      const term = Object.hasOwn(owner.properties, i.expr)
        ? { field: field(i.owner, i.expr) }
        : { expression: i.expr };
      put(owner, "indexes", i.name, {
        method: i.type_full,
        keys: [term],
        options: { granularity: i.granularity },
      });
      gap("SKIP", path, "Data skipping index. No uniqueness or point lookup guarantee.");
      continue;
    }
    const keys = i.keys.map((k) => ({
      ...(k.field ? { field: field(i.owner, k.field) } : { expression: k.expression }),
      options: { opclass: k.opclass },
    }));
    const index = { method: i.method, keys, unique: i.is_unique };
    if (i.included) index.include = i.included.map((n) => field(i.owner, n));
    if (i.nulls_equal) index.nullsNotDistinct = true;
    if (i.method === "btree")
      i.keys.forEach((k, j) => {
        if (k.descending) keys[j].direction = "desc";
        if (k.first != null && k.first !== !!k.descending)
          keys[j].nulls = k.first ? "first" : "last";
      });
    if (i.predicate) index.where = i.predicate;
    if (i.predicate || i.keys.some((k) => !k.field))
      gap(
        "EXPRESSION",
        path,
        "Predicate and expression retained as SQL. JSON paths are not proven properties.",
      );
    put(owner, "indexes", i.name, index);
  }
  for (const group of ["views", "materializedViews"])
    for (const v of Object.values(doc[group] || {})) {
      const deps = pg
        ? catalog.dependencies.filter((d) => d.owner === v.name).map((d) => d.target)
        : [
            ...v.query.matchAll(new RegExp("\\b(?:FROM|JOIN)\\s+" + namespace + "\\.(\\w+)", "gi")),
          ].map((m) => m[1]);
      v.dependsOn = [...new Set(deps.filter((n) => groups[n]).map((n) => ptr(groups[n], n)))];
      for (const d of catalog.routineDependencies ?? [])
        if (d.owner === v.name) v.dependsOn.push(ptr("functions", d.target));
    }
  return { doc: compact(doc), issues };
}
module.exports = convert;

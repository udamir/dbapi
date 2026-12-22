// Shared by the browser SQL importer and scoped catalog discovery. Field order
// is significant. Object insertion order and the host locale are irrelevant.
export function compareText(a, b) {
  const x = Array.from(a),
    y = Array.from(b);
  for (let i = 0; i < Math.min(x.length, y.length); i++) {
    const diff = x[i].codePointAt(0) - y[i].codePointAt(0);
    if (diff) return diff;
  }
  return x.length - y.length;
}

export function canonical(v) {
  if (Array.isArray(v)) return "[" + v.map(canonical).join(",") + "]";
  if (v && typeof v === "object")
    return (
      "{" +
      Object.keys(v)
        .sort(compareText)
        .map((k) => JSON.stringify(k) + ":" + canonical(v[k]))
        .join(",") +
      "}"
    );
  return JSON.stringify(v);
}

export function signature({ fields, opt = {} }) {
  const options = { ...opt };
  for (const k of ["deferrable", "nullsNotDistinct"]) if (options[k] === false) delete options[k];
  if (options.initially === "immediate") delete options.initially;
  return canonical([fields, options]);
}

export function derived(name, base) {
  return (
    name === base ||
    (name.startsWith(base + "~") && /^(?:[2-9]|[1-9]\d+)$/.test(name.slice(base.length + 1)))
  );
}

function compare(a, b) {
  for (let i = 0; i < Math.min(a.fields.length, b.fields.length); i++) {
    const diff = compareText(a.fields[i], b.fields[i]);
    if (diff) return diff;
  }
  return a.fields.length - b.fields.length || compareText(signature(a), signature(b));
}

// Accept only anonymous composites. The caller has already reserved every
// named constraint on the owner, including foreign keys. Return one entry per
// occurrence, even if a provider reports the same tuple more than once.
export function allocateUnique(rows, reserved = new Set(), prior = {}) {
  const sorted = [...rows].sort(compare);
  const old = new Map(),
    counts = new Map();
  for (const [k, v] of Object.entries(prior)) {
    const { fields, name, ...opt } = Array.isArray(v) ? { fields: v } : v;
    if (name || !fields || !derived(k, fields.join("_"))) continue;
    const id = signature({ fields, opt });
    old.set(id, old.has(id) ? null : k);
  }
  for (const row of sorted) counts.set(signature(row), (counts.get(signature(row)) ?? 0) + 1);
  // Claim all surviving assignments before allocating any new suffix.
  const result = sorted.map((row) => {
    const id = signature(row),
      key = old.get(id);
    if (key && counts.get(id) === 1 && !reserved.has(key)) {
      reserved.add(key);
      return { ...row, key };
    }
    return { ...row, key: null };
  });
  const next = new Map();
  for (const row of result) {
    if (row.key) continue;
    const base = row.fields.join("_");
    let key = base,
      i = next.get(base) ?? 2;
    while (reserved.has(key)) key = base + "~" + i++;
    reserved.add(key);
    next.set(base, i);
    row.key = key;
  }
  return result;
}

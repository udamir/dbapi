import { ensure, entries, list, object, payload, text, type RecordValue } from "../common.ts";

// Redis CLI lines use quoted UTF-8 arguments. Never pass these strings to a shell.
function tokens(line: string): string[] {
  const parts: string[] = [];
  const token = /\s+|"(?:[^"\\]|\\["\\])*"|'(?:[^'\\]|\\')*'|[^\s"'\\]+/gy;
  let pos = 0;
  while (pos < line.length) {
    token.lastIndex = pos;
    const raw = token.exec(line)?.[0];
    ensure(raw, "Unsupported Redis escape or quote");
    pos += raw.length;
    if (!raw.trim()) continue;
    ensure(pos === line.length || /\s/.test(line[pos]), "Expected whitespace between arguments");
    parts.push(/^['"]/.test(raw) ? raw.slice(1, -1).replace(/\\(.)/g, "$1") : raw);
  }
  return parts;
}
const quote = (arg: string) => (/^[a-zA-Z0-9_:./$@*[\]-]+$/.test(arg) ? arg : JSON.stringify(arg));
const render = (args: string[]) => args.map(quote).join(" ");
function parse(args: string[]) {
  let i = 0;
  const pop = () => text(args[i++], "Redis argument");
  const take = (s: string) => args[i]?.toUpperCase() === s && ++i;
  const count = () => {
    const n = pop();
    ensure(/^[1-9]\d*$/.test(n) && Number(n) <= args.length - i, "Invalid Redis argument count");
    return Number(n);
  };
  ensure(take("FT.CREATE"), "Only FT.CREATE declarations are supported");
  const name = pop();
  const kind = take("ON") ? pop().toLowerCase() : "hash";
  ensure(kind === "hash" || kind === "json", "Expected ON HASH or ON JSON");
  const prefixes = take("PREFIX") ? Array.from({ length: count() }, pop) : [""];
  ensure(new Set(prefixes).size === prefixes.length, "Duplicate Redis prefix");
  ensure(
    prefixes.every((p) => !/[{}\r\n]/.test(p)),
    "Ambiguous key template",
  );
  const settings: string[] = [];
  const options = new Set<string>();
  while (!take("SCHEMA")) {
    const k = pop().toUpperCase();
    ensure(!options.has(k), "Duplicate search option " + k);
    options.add(k);
    settings.push(k);
    if (["LANGUAGE", "LANGUAGE_FIELD", "SCORE_FIELD", "PAYLOAD_FIELD"].includes(k))
      settings.push(pop());
    else
      ensure(
        ["NOOFFSETS", "NOHL", "NOFIELDS", "NOFREQS", "MAXTEXTFIELDS"].includes(k),
        "Unsupported search option " + k,
      );
  }
  const fields: string[] = [];
  const aliases = new Set<string>();
  while (i < args.length) {
    const start = i;
    const field = pop();
    const alias = take("AS") ? pop() : field;
    ensure(!aliases.has(alias), "Duplicate search field " + alias);
    aliases.add(alias);
    const type = pop().toUpperCase();
    ensure(
      ["TAG", "TEXT", "NUMERIC", "GEO", "VECTOR"].includes(type),
      "Unsupported search type " + type,
    );
    if (type === "VECTOR") {
      ensure(take("FLAT") || take("HNSW"), "Unsupported vector algorithm");
      const n = count(),
        end = i + n;
      ensure(n % 2 === 0, "Expected vector option pairs");
      const vector = new Map<string, string>();
      while (i < end) {
        const key = pop().toUpperCase();
        ensure(!vector.has(key), "Duplicate vector option");
        vector.set(key, pop());
      }
      ensure(
        vector.has("TYPE") &&
          vector.has("DISTANCE_METRIC") &&
          /^[1-9]\d*$/.test(vector.get("DIM") ?? ""),
        "Expected TYPE, DIM and DISTANCE_METRIC",
      );
    }
    const flags = new Set<string>();
    while (i < args.length) {
      const option = args[i].toUpperCase();
      if (
        ![
          "SORTABLE",
          "NOINDEX",
          "NOSTEM",
          "CASESENSITIVE",
          "SEPARATOR",
          "WEIGHT",
          "WITHSUFFIXTRIE",
          "INDEXEMPTY",
          "INDEXMISSING",
        ].includes(option)
      )
        break;
      ensure(!flags.has(option), "Duplicate field modifier");
      flags.add(option);
      i++;
      if (option === "SORTABLE") take("UNF");
      if (option === "SEPARATOR" || option === "CASESENSITIVE") {
        ensure(type === "TAG", "Expected TAG");
        if (option === "SEPARATOR")
          ensure(new TextEncoder().encode(pop()).length === 1, "Expected a one-byte separator");
      }
      if (option === "WEIGHT" || option === "NOSTEM") {
        ensure(type === "TEXT", "Expected TEXT");
        if (option === "WEIGHT") ensure(/^\d+(?:\.\d+)?$/.test(pop()), "Invalid WEIGHT");
      }
    }
    fields.push(render(args.slice(start, i)));
  }
  ensure(fields.length, "Missing search schema");
  return { name, kind, prefixes, fields, settings };
}

function pattern(prefix: string) {
  return prefix || "*";
}
function pointer(key: string) {
  return "#/keyPatterns/" + encodeURIComponent(key.replaceAll("~", "~0").replaceAll("/", "~1"));
}
export function read(input: unknown) {
  const source = text(input, "Redis CLI text");
  if (source.startsWith("#!")) {
    const header = /^#!lua name=([A-Za-z0-9_]+)\r?\n/.exec(source);
    ensure(
      header && source.slice(header[0].length).trim(),
      "Expected Redis Lua library header and source",
    );
    return {
      dbapi: "0.1.0",
      database: { type: "redis", language: "resp" },
      extensions: {
        functionLibraries: {
          [header[1]]: { $definition: { language: "lua", expression: source } },
        },
      },
    };
  }
  const patterns = new Map<string, RecordValue>(),
    shared = new Map<string, unknown>(),
    names = new Set<string>();
  for (const line of source.split(/\r?\n/)) {
    if (!line.trim()) continue;
    ensure(!/[\x00-\x08\x0b-\x1f]/.test(line), "Unsupported Redis control character");
    const args = tokens(line);
    const { name, kind, prefixes, fields, settings } = parse(args);
    ensure(!names.has(name), "Duplicate Redis index " + name);
    names.add(name);
    const dependsOn = prefixes.map((prefix) => {
      const key = pattern(prefix);
      const template = prefix + "{suffix}";
      if (!patterns.has(key))
        patterns.set(key, {
          address: template,
          parameters: { suffix: { type: "bytes", required: true } },
          storageType: kind,
          additionalProperties: true,
        });
      const owner = patterns.get(key)!;
      ensure(
        owner.address === template && owner.storageType === kind,
        "Conflicting prefix storage or template",
      );
      if (prefixes.length === 1) {
        owner.indexes = {
          ...object(owner.indexes ?? {}),
          [name]: {
            method: "FT.CREATE",
            $keys: fields,
            ...(settings.length ? { $ext: render(settings) } : {}),
          },
        };
      }
      return pointer(key);
    });
    if (prefixes.length > 1) shared.set(name, { dependsOn, $definition: render(args) });
  }
  return {
    dbapi: "0.1.0",
    database: { type: "redis", language: "resp" },
    keyPatterns: Object.fromEntries(patterns),
    ...(shared.size ? { extensions: { searchIndexes: Object.fromEntries(shared) } } : {}),
  };
}
export function write(d: RecordValue): string {
  const extensions = object(d.extensions ?? {});
  if (extensions.functionLibraries) {
    const libraries = entries(extensions.functionLibraries);
    ensure(
      libraries.length === 1 && !d.keyPatterns && Object.keys(extensions).length === 1,
      "Generate each Redis Lua library separately",
    );
    const [key, lib] = libraries[0];
    const source = text(payload(lib.$definition, "lua"));
    ensure(source.split(/\r?\n/, 1)[0] === "#!lua name=" + key, "Redis library identity mismatch");
    return source;
  }
  const lines: string[] = [];
  for (const [, p] of entries(d.keyPatterns)) {
    const template = text(object(p.address).template);
    ensure(template.endsWith("{suffix}"), "Expected a Redis prefix followed by {suffix}");
    const prefix = template.slice(0, -8);
    if (p.indexes)
      for (const [name, index] of entries(p.indexes)) {
        ensure(index.method === "FT.CREATE", "Unsupported Redis index method");
        const terms = list(payload(index.$keys, "resp")).flatMap((term) => tokens(text(term)));
        lines.push(
          render([
            "FT.CREATE",
            name,
            "ON",
            text(p.storageType).toUpperCase(),
            ...(prefix ? ["PREFIX", "1", prefix] : []),
            ...(index.$ext ? tokens(text(payload(index.$ext, "resp"))) : []),
            "SCHEMA",
            ...terms,
          ]),
        );
      }
  }
  if (d.extensions)
    for (const [key, ext] of entries(extensions.searchIndexes)) {
      const command = text(payload(ext.$definition, "resp"));
      ensure(!/[\r\n]/.test(command), "Expected one FT.CREATE");
      const args = tokens(command);
      const { name, prefixes } = parse(args);
      ensure(name === key && prefixes.length > 1, "Expected a matching multi-prefix Redis index");
      ensure(
        JSON.stringify(prefixes.map((p) => pointer(pattern(p)))) === JSON.stringify(ext.dependsOn),
        "Redis index dependencies differ from PREFIX",
      );
      lines.push(render(args));
    }
  ensure(lines.length, "Redis key contracts alone have no native DDL");
  return lines.join("\n");
}

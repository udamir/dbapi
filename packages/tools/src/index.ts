import { isDeepStrictEqual } from "node:util";
import validation from "./internal/validate.cjs";
import { expand } from "./internal/compact.mjs";
import { normalize } from "./normalize.ts";
import { ensure, object, text, type RecordValue } from "./common.ts";
import * as postgresql from "./adapters/postgresql.ts";
import * as clickhouse from "./adapters/clickhouse.ts";
import * as redis from "./adapters/redis.ts";

export { normalize };
export type { RecordValue };
interface Adapter {
  read(native: string): unknown;
  write(document: RecordValue): string;
}
export const providers = Object.freeze(["postgresql", "clickhouse", "redis"] as const);
export type Provider = (typeof providers)[number];
const adapters: Record<Provider, Adapter> = { postgresql, clickhouse, redis };
export interface Document extends RecordValue {
  dbapi: "0.1.0";
  database: string | ({ type: string } & RecordValue);
}
export class ConversionError extends Error {
  readonly code:
    | "UNSUPPORTED_PROVIDER"
    | "INVALID_NATIVE"
    | "INVALID_DOCUMENT"
    | "GENERATION_FAILED"
    | "LOSSY_CONVERSION";
  readonly path?: string;
  constructor(
    code: ConversionError["code"],
    message: string,
    options?: ErrorOptions & { path?: string },
  ) {
    super(message, options);
    this.name = "ConversionError";
    this.code = code;
    this.path = options?.path;
  }
}
function attempt<T>(code: ConversionError["code"], fn: () => T): T {
  try {
    return fn();
  } catch (cause) {
    if (cause instanceof ConversionError) throw cause;
    throw new ConversionError(code, cause instanceof Error ? cause.message : String(cause), {
      cause,
    });
  }
}
function adapter(provider: string): Adapter {
  if (!Object.hasOwn(adapters, provider))
    throw new ConversionError(
      "UNSUPPORTED_PROVIDER",
      "Unsupported provider " + provider + ". Choose " + providers.join(", "),
    );
  return adapters[provider as Provider];
}
/** Validate a composed DBAPI document. Throws ConversionError on the first invalid revision. */
export function validateDocument(input: unknown): Document {
  return attempt("INVALID_DOCUMENT", () => {
    const doc = object(input, "DBAPI document");
    validation.validateDocument(doc);
    return doc as Document;
  });
}
/** Load YAML or JSON with $ref directives and references confined to the workspace. */
export function validateFile(file: string, workspace?: string): Document {
  return attempt("INVALID_DOCUMENT", () => validation.validateFile(file, workspace) as Document);
}

function providerOf(d: Document) {
  return typeof d.database === "string" ? d.database : d.database.type;
}

/** Parse native declarations without connecting to a database or executing commands. */
export function fromNative(provider: Provider, source: string): Document {
  const handler = adapter(provider);
  return attempt("INVALID_NATIVE", () => {
    const doc = validateDocument(handler.read(text(source, "native declarations")));
    ensure(providerOf(doc) === provider, "Unexpected provider returned by adapter");
    return doc;
  });
}

function firstDifference(a: unknown, b: unknown, path = "#"): string | undefined {
  if (Object.is(a, b)) return;
  if (
    !a ||
    !b ||
    typeof a !== "object" ||
    typeof b !== "object" ||
    Array.isArray(a) !== Array.isArray(b)
  )
    return path;
  for (const k of new Set([...Object.keys(a), ...Object.keys(b)])) {
    const child = path + "/" + encodeURIComponent(k.replaceAll("~", "~0").replaceAll("/", "~1"));
    if (!Object.hasOwn(a, k) || !Object.hasOwn(b, k)) return child;
    const delta = firstDifference(Reflect.get(a, k), Reflect.get(b, k), child);
    if (delta) return delta;
  }
}

/** Generate a native declaration only when a second parse reproduces the normalized input. */
export function toNative(input: unknown): string {
  const doc = validateDocument(input),
    provider = providerOf(doc),
    handler = adapter(provider);
  return attempt("GENERATION_FAILED", () => {
    const output = text(handler.write(expand(doc)), "generated declaration");
    const restored = validateDocument(handler.read(output));
    const expected = normalize(doc),
      actual = normalize(restored);
    if (!isDeepStrictEqual(expected, actual)) {
      const path = firstDifference(expected, actual) ?? "#";
      throw new ConversionError("LOSSY_CONVERSION", "Native output changes " + path, { path });
    }
    return output;
  });
}

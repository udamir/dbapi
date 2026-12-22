export type RecordValue = Record<string, unknown>;
export function ensure(condition: unknown, message: string): asserts condition {
  if (!condition) throw new Error(message);
}
export function object(value: unknown, label = "object"): RecordValue {
  ensure(value !== null && typeof value === "object" && !Array.isArray(value), "Expected " + label);
  return value as RecordValue;
}
export function list(value: unknown, label = "array"): unknown[] {
  ensure(Array.isArray(value) && value.length, "Expected nonempty " + label);
  return value;
}
export function text(value: unknown, label = "string"): string {
  ensure(
    typeof value === "string" && value.trim() && !value.includes("\0"),
    "Expected nonempty " + label,
  );
  return value;
}
export function entries(value: unknown) {
  const result = Object.entries(object(value));
  ensure(result.length, "Empty declaration map");
  return result.map(([k, v]) => [k, object(v, k)] as const);
}
export function payload(value: unknown, lang: string) {
  if (
    value &&
    typeof value === "object" &&
    "expression" in value &&
    "language" in value &&
    Object.keys(value).length === 2
  ) {
    ensure(value.language === lang, "Unexpected expression language");
    return value.expression;
  }
  return value;
}

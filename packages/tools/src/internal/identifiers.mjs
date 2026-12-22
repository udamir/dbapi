// PostgreSQL pg_get_keywords() categories R and T cannot be bare column names.
const pgKeywords = new Set(
  (
    "all analyse analyze and any array as asc asymmetric both case cast check collate column constraint create " +
    "current_catalog current_date current_role current_time current_timestamp current_user default deferrable desc " +
    "distinct do else end except false fetch for foreign from grant group having in initially intersect into lateral " +
    "leading limit localtime localtimestamp not null offset on only or order placing primary references returning " +
    "select session_user some symmetric system_user table then to trailing true union unique user using variadic " +
    "when where window with authorization binary collation concurrently cross current_schema freeze full ilike " +
    "inner is isnull join left like natural notnull outer overlaps right similar tablesample verbose"
  ).split(" "),
);

export function identifier(name, pg) {
  if (typeof name !== "string" || !name || name.includes("\0")) throw Error("Invalid identifier");
  if (pg ? /^[a-z_][a-z0-9_$]*$/.test(name) && !pgKeywords.has(name) : /^[A-Za-z_]\w*$/.test(name))
    return name;
  return '"' + name.replaceAll('"', '""') + '"';
}

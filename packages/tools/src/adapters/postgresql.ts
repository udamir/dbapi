import { fromSql, toSql } from "../internal/sql.mjs";
import { text, type RecordValue } from "../common.ts";
export const read = (input: unknown) => fromSql(text(input, "postgresql SQL"), "postgresql");
export const write = (d: RecordValue): string => toSql(d);

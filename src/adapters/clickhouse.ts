import { fromSql, toSql } from "../../lib/sql.mjs";
import { text, type RecordValue } from "../common.ts";
export const read = (input: unknown) => fromSql(text(input, "clickhouse SQL"), "clickhouse");
export const write = (d: RecordValue): string => toSql(d);

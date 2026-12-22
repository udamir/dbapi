import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { stringify } from "yaml";
import { fromNative, validateDocument } from "@dbapi/tools";
import { replaySql, toFlyway, type Engine, type ImportResult } from "@dbapi/flyway";
import { statements } from "../../tools/src/internal/sql.mjs";
import offline from "./internal/offline.cjs";
import planner from "./internal/plan.cjs";

export interface RenderOptions {
  engine: Engine;
  trusted: true;
  contexts?: string;
  classpath?: string;
  java?: string;
}
export type LiquibaseOptions = RenderOptions &
  ({ mode?: "catalog"; namespace: string } | { mode: "static" });
export interface GenerationOptions {
  previous?: unknown;
  approvals?: string[];
  verifiedScopes?: string[];
}
export interface Issue {
  path: string;
  reason: string;
}
export interface ChangeSet {
  id: string;
  author: string;
  dbms: Engine;
  runInTransaction?: boolean;
  changes: Array<{ sql: { splitStatements: false; sql: string } }>;
}
export interface Changelog {
  databaseChangeLog: Array<{ changeSet: ChangeSet }>;
}
export interface LiquibaseOutput {
  changelog: Changelog;
  yaml: string;
  notes: Issue[];
}
export class BlockedMigration extends Error {
  readonly blockers: Issue[];
  constructor(blockers: Issue[]) {
    super(blockers.map((b) => b.path + " " + b.reason).join("\n"));
    this.name = "BlockedMigration";
    this.blockers = blockers;
  }
}

/** Invoke the Liquibase offline update-sql command. Changelogs and their plugins must be trusted. */
export function liquibaseSql(changelog: string, options: RenderOptions): string {
  assert(options.trusted === true, "Review the changelog and plugins before setting trusted: true");
  const {
    engine,
    contexts,
    classpath = process.env.LB_CP,
    java = process.env.JAVA || "java",
  } = options;
  assert(engine === "postgresql" || engine === "clickhouse", "Expected postgresql or clickhouse");
  return offline.render(engine, changelog, contexts, classpath, java);
}

export async function fromLiquibase(
  changelog: string,
  options: LiquibaseOptions,
): Promise<ImportResult> {
  assert(
    options.mode === undefined || ["static", "catalog"].includes(options.mode),
    "Unknown import mode",
  );
  if (options.mode !== "static")
    assert.match(options.namespace, /^[a-z_][a-z0-9_]*$/, "Provide a simple lowercase namespace");
  const sql = liquibaseSql(changelog, options);
  if (options.mode === "static") {
    const document = fromNative(options.engine, sql);
    return {
      document,
      diagnostics: [],
      coverage: { status: "partial", scope: "input DDL", visibility: "static" },
    };
  }
  return replaySql(sql, options);
}

/** Return a complete changelog or throw before publishing any partial plan. */
export function toLiquibase(input: unknown, options: GenerationOptions = {}): LiquibaseOutput {
  const document = validateDocument(input);
  for (const list of [options.approvals, options.verifiedScopes]) {
    assert(
      list === undefined || (Array.isArray(list) && list.every((p) => typeof p === "string")),
      "Expected an array of approval or scope pointers",
    );
  }
  const engine = typeof document.database === "string" ? document.database : document.database.type;
  assert(engine === "postgresql" || engine === "clickhouse", "Expected postgresql or clickhouse");
  let changelog: Changelog;
  let notes: Issue[];
  if (options.previous !== undefined) {
    validateDocument(options.previous);
    const plan = planner.plan(
      options.previous,
      document,
      options.approvals ?? [],
      options.verifiedScopes ?? [],
    );
    if (plan.blockers.length) throw new BlockedMigration(plan.blockers);
    assert(plan.changelog);
    changelog = plan.changelog as Changelog;
    notes = plan.notes;
  } else {
    const { files, reviews } = toFlyway(document);
    const commands = Object.values(files).flatMap((sql) => statements(sql));
    changelog = {
      databaseChangeLog: commands.map((sql, index) => {
        const digest = createHash("sha256")
          .update(JSON.stringify([engine, index, sql]))
          .digest("hex")
          .slice(0, 16);
        return {
          changeSet: {
            id: "schema-" + digest,
            author: "dbapi",
            dbms: engine,
            ...(engine === "clickhouse" ? { runInTransaction: false } : {}),
            changes: [{ sql: { splitStatements: false, sql } }],
          },
        };
      }),
    };
    notes = reviews.map((review) => ({ path: "#", reason: String(review.message ?? review.kind) }));
  }
  return { changelog, yaml: stringify(changelog, { lineWidth: 0 }), notes };
}

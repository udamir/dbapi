import assert from "node:assert/strict";
import { resolve } from "node:path";
import { fromNative, toNative, validateDocument, type Document } from "@dbapi/tools";
import { statements } from "../../tools/src/internal/sql.mjs";
import offline from "./internal/offline.cjs";
import sandbox from "./internal/isolated.cjs";
import discovery from "./internal/discover.cjs";
import generator from "./internal/generate.cjs";

export type Engine = "postgresql" | "clickhouse";
export interface ReplayOptions {
  engine: Engine;
  trusted: true;
  namespace: string;
}
export type FlywayOptions =
  | (ReplayOptions & { mode?: "catalog" })
  | { engine: Engine; mode: "static"; trusted?: boolean };
export interface Diagnostic {
  code: string;
  path: string;
  message: string;
}
export interface ImportResult {
  document: Document;
  diagnostics: Diagnostic[];
  coverage: { status: "partial"; scope: string; visibility: "catalogReader" | "static" };
  catalog?: Record<string, unknown>;
}
export interface GenerationOptions {
  previous?: unknown;
  approvals?: string[];
  /** Override the next Flyway version. The default is 1 for a fresh schema and 2 for an upgrade. */
  version?: string;
}
export interface FlywayOutput {
  files: Record<string, string>;
  reviews: Array<{ kind: string; [key: string]: unknown }>;
}

function checkEngine(engine: Engine) {
  assert(engine === "postgresql" || engine === "clickhouse", "Expected postgresql or clickhouse");
}

/** Read one flat directory of versioned and repeatable SQL files without starting Flyway. */
export function flywaySql(directory: string): string {
  return offline.flywaySql(directory);
}

interface Server {
  execute(sql: string): Promise<unknown>;
  query(sql: string): Promise<unknown[]>;
  flyway(directory: string, command: "migrate"): { targetSchemaVersion?: string };
}

async function replay(
  options: ReplayOptions,
  apply: (server: Server) => Promise<void>,
  flywayHistory = false,
): Promise<ImportResult> {
  const { engine, namespace } = options;
  checkEngine(engine);
  assert(options.trusted === true, "Review the migrations before setting trusted: true");
  assert.match(
    namespace,
    /^[a-z_][a-z0-9_]*$/,
    "Provide a simple lowercase namespace for catalog replay",
  );
  return sandbox.isolated(engine, async (server: Server) => {
    await apply(server);
    const { doc, catalog, warnings, coverage } = await discovery.discover(
      engine,
      server.query,
      flywayHistory,
      namespace,
    );
    validateDocument(doc);
    return { document: doc, diagnostics: warnings, coverage, catalog };
  });
}

/** Apply reviewed SQL to a disposable local server and discover a single namespace. */
export async function replaySql(sql: string, options: ReplayOptions): Promise<ImportResult> {
  assert(typeof sql === "string" && sql.trim(), "Expected nonempty migration SQL");
  return replay(options, async (server) => {
    if (options.engine === "postgresql") await server.execute(sql);
    else for (const statement of statements(sql)) await server.execute(statement);
  });
}

export async function fromFlyway(directory: string, options: FlywayOptions): Promise<ImportResult> {
  checkEngine(options.engine);
  if (options.mode === "static") {
    const document = fromNative(options.engine, flywaySql(directory));
    return {
      document,
      diagnostics: [],
      coverage: { status: "partial", scope: "input DDL", visibility: "static" },
    };
  }
  assert(options.mode === undefined || options.mode === "catalog", "Unknown import mode");
  return replay(
    options,
    async ({ flyway }) => {
      const run = flyway(resolve(directory), "migrate");
      assert(run.targetSchemaVersion != null, "Expected a versioned migration");
    },
    true,
  );
}

/** Generate files in memory. Catalog deltas reject changes outside the reviewed profile. */
export function toFlyway(input: unknown, options: GenerationOptions = {}): FlywayOutput {
  const document = validateDocument(input);
  assert(
    options.approvals === undefined ||
      (Array.isArray(options.approvals) && options.approvals.every((p) => typeof p === "string")),
    "Expected an array of approval pointers",
  );
  const database = document.database;
  const engine = typeof database === "string" ? database : database.type;
  assert(engine === "postgresql" || engine === "clickhouse", "Expected postgresql or clickhouse");
  const upgrade = options.previous !== undefined;
  if (upgrade) validateDocument(options.previous);
  const version = options.version ?? (upgrade ? "2" : "1");
  assert(
    typeof version === "string" && /^\d+(?:[._]\d+)*$/.test(version),
    "Invalid Flyway version",
  );
  const key = upgrade ? "upgrade" : "schema";
  const filename = "V" + version + "__" + key + ".sql";
  if (typeof database === "string" || !database.defaultNamespace) {
    assert(!upgrade, "Upgrades require a single defaultNamespace");
    return { files: { [filename]: toNative(document) }, reviews: [] };
  }
  const { files, reviews } = generator.generate(
    document,
    options.previous,
    options.approvals ?? [],
  );
  const initial = upgrade ? "V2__upgrade.sql" : "V1__schema.sql";
  const output: Record<string, string> = {};
  for (const [file, text] of Object.entries(files as Record<string, string>)) {
    output[file === initial ? filename : file] = text;
  }
  return { files: output, reviews };
}

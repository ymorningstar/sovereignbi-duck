import * as duckdb from "@duckdb/duckdb-wasm";
import mvpWasmUrl from "@duckdb/duckdb-wasm/dist/duckdb-mvp.wasm?url";
import mvpWorkerUrl from "@duckdb/duckdb-wasm/dist/duckdb-browser-mvp.worker.js?url";

export const MAX_FILE_BYTES = 64 * 1024 * 1024;
export const MAX_CSV_BYTES = MAX_FILE_BYTES;
export const VIEW_NAME = "data";
export const COHORT_VIEW = "subscriptions";

export type FileFormat = "csv" | "parquet";

export interface SnapshotInfo {
  columns: string[];
  types: Record<string, string>;
  rowCount: number;
  format: FileFormat;
}

export type Row = Record<string, unknown>;

type ArrowTable = {
  numRows: number;
  schema: { fields: { name: string }[] };
  getChildAt: (index: number) => { get: (row: number) => unknown } | null;
};

function normalize(value: unknown): unknown {
  if (value === null || value === undefined) return null;
  if (typeof value === "bigint") {
    return value >= BigInt(Number.MIN_SAFE_INTEGER) && value <= BigInt(Number.MAX_SAFE_INTEGER)
      ? Number(value)
      : value.toString();
  }
  if (value instanceof Date) return value.toISOString();
  if (typeof value === "object" && "toString" in value) return String(value);
  return value;
}

function tableToRows(table: ArrowTable): Row[] {
  const fields = table.schema.fields.map((field) => field.name);
  const children = fields.map((_, index) => table.getChildAt(index));
  const rows: Row[] = [];
  for (let rowIndex = 0; rowIndex < table.numRows; rowIndex += 1) {
    const row: Row = {};
    for (let column = 0; column < fields.length; column += 1) {
      row[fields[column]!] = normalize(children[column]?.get(rowIndex) ?? null);
    }
    rows.push(row);
  }
  return rows;
}

export class BiEngine {
  private database: Promise<duckdb.AsyncDuckDB> | null = null;
  private revision = 0;
  private file: string | null = null;

  private getDatabase(): Promise<duckdb.AsyncDuckDB> {
    if (this.database === null) {
      this.database = this.createDatabase().catch((error: unknown) => {
        this.database = null;
        throw error;
      });
    }
    return this.database;
  }

  private async createDatabase(): Promise<duckdb.AsyncDuckDB> {
    const absoluteWorker = new URL(mvpWorkerUrl, window.location.href).href;
    const shimUrl = URL.createObjectURL(
      new Blob([`importScripts(${JSON.stringify(absoluteWorker)});`], { type: "text/javascript" }),
    );
    const worker = new Worker(shimUrl);
    const logger = new duckdb.ConsoleLogger(duckdb.LogLevel.WARNING);
    const database = new duckdb.AsyncDuckDB(logger, worker);
    const absoluteModule = new URL(mvpWasmUrl, window.location.href).href;
    try {
      await database.instantiate(absoluteModule, null);
    } finally {
      URL.revokeObjectURL(shimUrl);
    }
    return database;
  }

  async loadFile(payload: string | Uint8Array, format: FileFormat = "csv"): Promise<SnapshotInfo> {
    const size =
      typeof payload === "string" ? new TextEncoder().encode(payload).byteLength : payload.byteLength;
    if (size > MAX_FILE_BYTES) {
      throw new Error(`Snapshot exceeds the ${MAX_FILE_BYTES / (1024 * 1024)} MB limit.`);
    }
    if (format !== "csv" && format !== "parquet") {
      throw new Error(`Unsupported file format: ${String(format)}.`);
    }
    const database = await this.getDatabase();
    const previousFile = this.file;
    const fileName = `sovereignbi-${this.revision}.${format}`;
    this.revision += 1;
    if (format === "csv") {
      if (typeof payload !== "string") {
        throw new Error("CSV snapshots must be registered as text.");
      }
      await database.registerFileText(fileName, payload);
    } else {
      if (!(payload instanceof Uint8Array)) {
        throw new Error("Parquet snapshots must be registered as binary buffers.");
      }
      await database.registerFileBuffer(fileName, payload);
    }
    const connection = await database.connect();
    try {
      const source =
        format === "csv"
          ? `read_csv_auto('${fileName}', header = true, sample_size = 20480)`
          : `read_parquet('${fileName}')`;
      await connection.query(
        `CREATE OR REPLACE VIEW ${VIEW_NAME} AS SELECT * FROM ${source}`,
      );
      // The cohort panels keep their original view name; in exploration mode this
      // view simply exists with whatever columns the file happened to contain.
      await connection.query(
        `CREATE OR REPLACE VIEW ${COHORT_VIEW} AS SELECT * FROM ${VIEW_NAME}`,
      );
      this.file = fileName;
      const described = tableToRows(
        (await connection.query(`DESCRIBE SELECT * FROM ${VIEW_NAME}`)) as ArrowTable,
      );
      const types: Record<string, string> = {};
      for (const row of described) {
        types[String(row.column_name)] = String(row.column_type);
      }
      const counted = tableToRows(
        (await connection.query(`SELECT COUNT(*) AS n FROM ${VIEW_NAME}`)) as ArrowTable,
      );
      if (previousFile !== null) {
        try {
          await database.dropFile(previousFile);
        } catch {
          // Leave the old file in place rather than breaking the active view.
        }
      }
      return {
        columns: described.map((row) => String(row.column_name)),
        types,
        rowCount: Number(counted[0]?.n ?? 0),
        format,
      };
    } finally {
      await connection.close();
    }
  }

  async loadCsv(csv: string): Promise<SnapshotInfo> {
    return this.loadFile(csv, "csv");
  }

  async query(sql: string): Promise<Row[]> {
    if (typeof sql !== "string" || sql.trim() === "") {
      throw new Error("SQL must be a non-empty string.");
    }
    const database = await this.getDatabase();
    const connection = await database.connect();
    try {
      return tableToRows((await connection.query(sql)) as ArrowTable);
    } finally {
      await connection.close();
    }
  }
}

let singleton: BiEngine | null = null;

export function getEngine(): BiEngine {
  if (singleton === null) singleton = new BiEngine();
  return singleton;
}

export function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

import "server-only";

export type Row = Record<string, unknown>;

export type Statement = [text: string, params?: unknown[]];

export interface Db {
  batch(steps: Statement[]): Promise<Row[][]>;
  query<T = Row>(text: string, params?: unknown[]): Promise<T[]>;
}

declare global {
  var __x30db: Promise<Db> | undefined;
}

async function connect(): Promise<Db> {
  const url = process.env.DATABASE_URL;
  if (url) {
    const { neonDb } = await import("./neon");
    const db = neonDb(url);
    // Optional one-deployment cutover. The first request after promotion runs
    // the same transactional migration as db:setup, including existing timers.
    if (process.env.X30_LEGACY_START) {
      const [old] = await db.query("select to_regclass('public.users') is not null as present");
      if (old.present) {
        const { schema } = await import("./schema");
        await db.batch(schema(process.env.X30_LEGACY_START, process.env.X30_LEGACY_FIRST));
      }
    }
    return db;
  }
  if (process.env.NODE_ENV === "production") {
    throw new Error("DATABASE_URL is not set");
  }
  const { createDevDb } = await import("./dev-db");
  return createDevDb();
}

export function getDb(): Promise<Db> {
  if (!globalThis.__x30db) {
    globalThis.__x30db = connect().catch((err) => {
      globalThis.__x30db = undefined;
      throw err;
    });
  }
  return globalThis.__x30db;
}

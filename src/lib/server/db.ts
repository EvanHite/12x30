import "server-only";

export type Row = Record<string, unknown>;

export interface Db {
  query<T = Row>(text: string, params?: unknown[]): Promise<T[]>;
}

declare global {
  var __x30db: Promise<Db> | undefined;
}

async function connect(): Promise<Db> {
  const url = process.env.DATABASE_URL;
  if (url) {
    const { neon } = await import("@neondatabase/serverless");
    const sql = neon(url);
    return {
      query: async <T,>(text: string, params: unknown[] = []) => (await sql.query(text, params)) as T[],
    };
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

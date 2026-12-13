import { neon } from "@neondatabase/serverless";
import type { Db } from "./db";

export function neonDb(url: string): Db {
  const sql = neon(url);
  return {
    query: async <T,>(text: string, params: unknown[] = []) => (await sql.query(text, params)) as T[],
    batch: (steps) => sql.transaction(steps.map(([query, args]) => sql.query(query, args ?? []))),
  };
}

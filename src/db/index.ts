import "server-only";
import { mkdirSync } from "node:fs";
import { dirname } from "node:path";
import Database from "better-sqlite3";
import { drizzle } from "drizzle-orm/better-sqlite3";
import { migrate } from "drizzle-orm/better-sqlite3/migrator";
import * as schema from "./schema";

function open() {
  const file = process.env.DATABASE_PATH || "data/tralo.db";
  if (file !== ":memory:") mkdirSync(dirname(file), { recursive: true });
  const sqlite = new Database(file);
  sqlite.pragma("busy_timeout = 5000");
  sqlite.pragma("journal_mode = WAL");
  sqlite.pragma("foreign_keys = ON");
  return drizzle(sqlite, { schema });
}

export type Db = ReturnType<typeof open>;

// Reuse one connection when the dev server reloads files.
const store = globalThis as unknown as { traloDb?: Db };
export const db = (store.traloDb ??= open());

export function runMigrations() {
  migrate(db, { migrationsFolder: "drizzle" });
}

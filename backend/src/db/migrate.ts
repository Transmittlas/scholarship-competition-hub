import { readdir, readFile } from "node:fs/promises";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { loadConfig } from "../config";
import { createDb } from "./db";
import type { Db } from "./db";

const migrationsDir: string = join(fileURLToPath(new URL(".", import.meta.url)), "..", "..", "migrations");

export async function migrate(db: Db): Promise<readonly string[]> {
  await db.query("create table if not exists schema_migrations (name text primary key, applied_at timestamptz not null default now())");
  const files: readonly string[] = (await readdir(migrationsDir)).filter((name: string): boolean => name.endsWith(".sql")).toSorted();
  const applied: string[] = [];
  for (const name of files) {
    const done = await db.query("select 1 from schema_migrations where name = $1", [name]);
    if (done.rowCount) continue;
    const sql: string = await readFile(join(migrationsDir, name), "utf8");
    await db.tx(async (client): Promise<void> => {
      await client.query(sql);
      await client.query("insert into schema_migrations (name) values ($1)", [name]);
    });
    applied.push(name);
  }
  return applied;
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const config = loadConfig();
  const db: Db = createDb(config.databaseUrl, config.production);
  migrate(db).then((applied: readonly string[]): void => { console.log(applied.length ? `Applied: ${applied.join(", ")}` : "Database is up to date."); })
    .finally((): Promise<void> => db.close());
}

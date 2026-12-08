import "server-only";
import { mkdirSync } from "node:fs";
import path from "node:path";
import { drizzle as drizzlePg } from "drizzle-orm/node-postgres";
import { migrate as migratePg } from "drizzle-orm/node-postgres/migrator";
import { drizzle as drizzlePglite } from "drizzle-orm/pglite";
import { migrate as migratePglite } from "drizzle-orm/pglite/migrator";
import { Pool } from "pg";
import * as schema from "./schema";
import { fillDescriptionTranslations, seedProgramIfEmpty } from "./seed";

/**
 * DATABASE_URL=postgres://...  -> PostgreSQL (production).
 * DATABASE_URL unset or pglite:<dir> -> embedded PGlite (local development, no Docker).
 */
function connect() {
  const url = process.env.DATABASE_URL ?? "pglite:./.data/pglite";
  if (url.startsWith("postgres")) {
    const pool = new Pool({ connectionString: url, max: Number(process.env.DB_POOL_MAX ?? 10) });
    const db = drizzlePg(pool, { schema });
    // Several app replicas start together: one runs the migrations, the others wait on the lock
    // and then find nothing left to do (without it, two would ALTER the same table at once).
    const ready = (async () => {
      const client = await pool.connect();
      try {
        await client.query("select pg_advisory_lock(hashtext('bpf:migrate'))");
        await migratePg(drizzlePg(client), { migrationsFolder: path.join(process.cwd(), "drizzle") });
      } finally {
        await client.query("select pg_advisory_unlock(hashtext('bpf:migrate'))").catch(() => {});
        client.release();
      }
    })();
    return { db: db as unknown as AppDb, ready };
  }
  const dir = url.slice("pglite:".length) || "memory://";
  if (!dir.includes("://")) mkdirSync(dir, { recursive: true });
  const db = drizzlePglite(dir, { schema });
  const ready = migratePglite(db, { migrationsFolder: path.join(process.cwd(), "drizzle") });
  return { db: db as unknown as AppDb, ready };
}

export type AppDb = ReturnType<typeof drizzlePg<typeof schema>>;

const globalForDb = globalThis as unknown as { __bpfDb?: { db: AppDb; ready: Promise<void> } };

function instance() {
  if (!globalForDb.__bpfDb) {
    const { db, ready } = connect();
    const prepared = ready.then(() => seedProgramIfEmpty(db)).then(() => fillDescriptionTranslations(db));
    globalForDb.__bpfDb = { db, ready: prepared };
    // A failed start (database down) must not stick: the next request tries again.
    prepared.catch(() => {
      if (globalForDb.__bpfDb?.ready === prepared) globalForDb.__bpfDb = undefined;
    });
  }
  return globalForDb.__bpfDb;
}

/** The database, after migrations (and the first-run programme seed) have run. */
export async function getDb(): Promise<AppDb> {
  const { db, ready } = instance();
  await ready;
  return db;
}

export { schema };

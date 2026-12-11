/**
 * Database access.
 *
 * Two connections:
 *  - `systemDb`  (DATABASE_URL, table owner): platform tables, auth, migrations, worker bookkeeping.
 *  - `withWorkspace()` (APP_DATABASE_URL, role mgrs_app): every tenant read/write. Row-level
 *    security makes the database itself refuse rows from another workspace (PRD PLT-04).
 */
import { Pool } from "pg";
import { drizzle, type NodePgDatabase } from "drizzle-orm/node-postgres";
import { sql } from "drizzle-orm";
import * as schema from "./schema";

type Db = NodePgDatabase<typeof schema>;

const globalForDb = globalThis as unknown as { systemPool?: Pool; appPool?: Pool };

function requireEnv(name: string): string {
  const v = process.env[name];
  if (!v) throw new Error(`Missing environment variable ${name}`);
  return v;
}

export function systemPool(): Pool {
  globalForDb.systemPool ??= new Pool({ connectionString: requireEnv("DATABASE_URL"), max: 5 });
  return globalForDb.systemPool;
}

export function appPool(): Pool {
  globalForDb.appPool ??= new Pool({ connectionString: requireEnv("APP_DATABASE_URL"), max: 10 });
  return globalForDb.appPool;
}

export const systemDb = (): Db => drizzle(systemPool(), { schema });

export type TenantTx = Parameters<Parameters<Db["transaction"]>[0]>[0];

/** Run `fn` inside a transaction scoped to one workspace. All tenant queries go through here. */
export async function withWorkspace<T>(workspaceId: string, fn: (tx: TenantTx) => Promise<T>): Promise<T> {
  if (!/^[0-9a-f-]{36}$/i.test(workspaceId)) throw new Error("Invalid workspace id");
  const db = drizzle(appPool(), { schema });
  return db.transaction(async (tx) => {
    await tx.execute(sql`select set_config('app.workspace_id', ${workspaceId}, true)`);
    return fn(tx);
  });
}

export async function closePools() {
  await globalForDb.systemPool?.end();
  await globalForDb.appPool?.end();
  globalForDb.systemPool = undefined;
  globalForDb.appPool = undefined;
}

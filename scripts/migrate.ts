/**
 * Runs schema migrations, then (re)applies the app role and row-level security policies.
 * Safe to run on every deploy.
 */
import "dotenv/config";
import { Pool } from "pg";
import { drizzle } from "drizzle-orm/node-postgres";
import { migrate } from "drizzle-orm/node-postgres/migrator";
import { TENANT_TABLES } from "../src/db/schema";

async function main() {
  const url = process.env.DATABASE_URL;
  const appPassword = process.env.APP_DB_PASSWORD;
  if (!url || !appPassword) throw new Error("DATABASE_URL and APP_DB_PASSWORD are required");

  const pool = new Pool({ connectionString: url });
  await migrate(drizzle(pool), { migrationsFolder: "./drizzle" });

  const c = await pool.connect();
  try {
    await c.query("begin");
    const pw = appPassword.replace(/'/g, "''");
    await c.query(`
      do $$ begin
        if not exists (select 1 from pg_roles where rolname = 'mgrs_app') then
          create role mgrs_app login password '${pw}' nobypassrls;
        else
          alter role mgrs_app login password '${pw}' nobypassrls;
        end if;
      end $$;`);
    await c.query(`grant usage on schema public to mgrs_app`);
    await c.query(`grant select, insert, update, delete on all tables in schema public to mgrs_app`);
    await c.query(`grant usage, select on all sequences in schema public to mgrs_app`);

    for (const t of TENANT_TABLES) {
      await c.query(`alter table "${t}" enable row level security`);
      await c.query(`alter table "${t}" force row level security`);
      await c.query(`drop policy if exists tenant_isolation on "${t}"`);
      await c.query(`
        create policy tenant_isolation on "${t}" to mgrs_app
          using (workspace_id = nullif(current_setting('app.workspace_id', true), '')::uuid)
          with check (workspace_id = nullif(current_setting('app.workspace_id', true), '')::uuid)`);
      // The table owner (system connection) keeps full access for platform jobs.
      await c.query(`drop policy if exists owner_all on "${t}"`);
      await c.query(`create policy owner_all on "${t}" to current_user using (true) with check (true)`);
    }
    await c.query("commit");
    console.log(`Migrations applied; RLS enforced on ${TENANT_TABLES.length} tables.`);
  } catch (e) {
    await c.query("rollback");
    throw e;
  } finally {
    c.release();
    await pool.end();
  }
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});

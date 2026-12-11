import { execSync } from "node:child_process";

/** Point tests at a separate database and apply migrations + RLS to it. */
export default function setup() {
  process.env.DATABASE_URL = process.env.TEST_DATABASE_URL ?? "postgres://postgres@localhost:5432/mgrs_test?host=/tmp";
  process.env.APP_DB_PASSWORD = process.env.APP_DB_PASSWORD ?? "local-dev-password";
  process.env.APP_DATABASE_URL =
    process.env.TEST_APP_DATABASE_URL ?? `postgres://mgrs_app:${process.env.APP_DB_PASSWORD}@localhost:5432/mgrs_test?host=/tmp`;
  execSync("npx tsx scripts/migrate.ts", { stdio: "inherit", env: { ...process.env, DOTENV_CONFIG_PATH: "/dev/null" } });
}

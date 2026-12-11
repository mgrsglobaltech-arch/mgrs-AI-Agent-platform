/**
 * Worker service (PRD section 04): runs background jobs — Playbook steps, timers, retries,
 * provider calls, AI jobs, Meta backfill. Deployed as a separate Railway service from the same code.
 * Week 1: queue + health job. Step handlers arrive with the Engine (weeks 3–5).
 */
import "dotenv/config";
import { PgBoss } from "pg-boss";

export const QUEUES = {
  heartbeat: "system.heartbeat",
  processInbound: "intake.process_inbound",
  runStep: "engine.run_step",
  metaBackfill: "intake.meta_backfill",
} as const;

async function main() {
  const boss = new PgBoss({ connectionString: process.env.DATABASE_URL!, schema: "pgboss" });
  boss.on("error", (e) => console.error(JSON.stringify({ level: "error", msg: "pg-boss error", error: String(e) })));
  await boss.start();
  for (const q of Object.values(QUEUES)) await boss.createQueue(q);

  await boss.work(QUEUES.heartbeat, async () => {
    console.log(JSON.stringify({ level: "info", msg: "worker heartbeat", at: new Date().toISOString() }));
  });
  await boss.schedule(QUEUES.heartbeat, "*/5 * * * *");

  console.log(JSON.stringify({ level: "info", msg: "worker started", queues: Object.values(QUEUES) }));
  const stop = async () => { await boss.stop({ graceful: true }); process.exit(0); };
  process.on("SIGTERM", stop);
  process.on("SIGINT", stop);
}

main().catch((e) => { console.error(e); process.exit(1); });

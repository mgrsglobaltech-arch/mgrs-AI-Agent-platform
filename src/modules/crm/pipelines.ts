/**
 * Pipelines (PRD CRM-01, PBK-01, PBK-03). A pipeline is a goal (a project, a position,
 * a campaign) worked by a Playbook. Creating one from a preset is the same code for every industry.
 */
import { randomBytes } from "node:crypto";
import { desc, eq, max, sql } from "drizzle-orm";
import { withWorkspace, type TenantTx } from "@/db/client";
import { auditLog, opportunity, pipeline, playbook, playbookVersion } from "@/db/schema";
import { PRESETS, type PresetId } from "@/modules/playbook/presets";
import { validatePlaybook, type ValidationIssue } from "@/modules/playbook/validator";
import type { PlaybookSpec } from "@/modules/playbook/schema";

export class PlaybookInvalidError extends Error {
  constructor(public issues: ValidationIssue[]) { super("Playbook has problems"); }
}

async function publishVersion(tx: TenantTx, workspaceId: string, playbookId: string, specInput: unknown, userId: string) {
  // Draft publish skips workspace checks (templates/resources) until those modules exist.
  const result = validatePlaybook(specInput);
  if (!result.ok) throw new PlaybookInvalidError(result.issues);
  const [{ n }] = await tx.select({ n: max(playbookVersion.number) }).from(playbookVersion).where(eq(playbookVersion.playbookId, playbookId));
  const [v] = await tx.insert(playbookVersion).values({
    workspaceId, playbookId, number: (n ?? 0) + 1, spec: result.spec as unknown as Record<string, unknown>, publishedBy: userId,
  }).returning();
  // VOI-02: voice agent sync is added with the OmniDimension adapter (weeks 3–5).
  return v;
}

export async function createPipelineFromPreset(input: {
  workspaceId: string; userId: string; name: string; presetId: PresetId; companyName: string;
}) {
  const preset = PRESETS[input.presetId];
  if (!preset) throw new Error("Unknown preset");
  const spec = structuredClone(preset.spec) as unknown as PlaybookSpec & { agent: { company_name: string } };
  spec.agent.company_name = input.companyName;

  return withWorkspace(input.workspaceId, async (tx) => {
    const [pb] = await tx.insert(playbook).values({
      workspaceId: input.workspaceId, name: `${input.name} playbook`, draftSpec: spec as unknown as Record<string, unknown>,
    }).returning();
    const version = await publishVersion(tx, input.workspaceId, pb.id, spec, input.userId);
    const [pl] = await tx.insert(pipeline).values({
      workspaceId: input.workspaceId, playbookId: pb.id, name: input.name,
      goalType: (version.spec as unknown as PlaybookSpec).goal.type,
      goalTarget: (version.spec as unknown as PlaybookSpec).goal.target ?? null,
      status: "active", intakeKey: randomBytes(18).toString("base64url"),
    }).returning();
    await tx.insert(auditLog).values({
      workspaceId: input.workspaceId, actorUserId: input.userId, action: "pipeline.create",
      target: pl.id, after: { name: pl.name, preset: input.presetId, playbookVersion: version.number },
    });
    return pl;
  });
}

export async function listPipelines(workspaceId: string) {
  return withWorkspace(workspaceId, (tx) =>
    tx.select({
      id: pipeline.id, name: pipeline.name, status: pipeline.status, goalType: pipeline.goalType,
      goalTarget: pipeline.goalTarget, createdAt: pipeline.createdAt,
      opportunities: sql<number>`(select count(*)::int from ${opportunity} o where o.pipeline_id = ${pipeline.id})`,
    }).from(pipeline).orderBy(desc(pipeline.createdAt)),
  );
}

export async function getPipeline(workspaceId: string, id: string) {
  if (!/^[0-9a-f-]{36}$/i.test(id)) return null;
  return withWorkspace(workspaceId, async (tx) => {
    const [pl] = await tx.select().from(pipeline).where(eq(pipeline.id, id));
    if (!pl) return null;
    const [v] = await tx.select().from(playbookVersion)
      .where(eq(playbookVersion.playbookId, pl.playbookId)).orderBy(desc(playbookVersion.number)).limit(1);
    return { pipeline: pl, version: v, spec: v.spec as unknown as PlaybookSpec };
  });
}

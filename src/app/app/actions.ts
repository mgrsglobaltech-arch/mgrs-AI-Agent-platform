"use server";

import { redirect } from "next/navigation";
import { requireWorkspaceUser } from "@/lib/current-user";
import { can } from "@/modules/platform/auth";
import { createPipelineFromPreset, PlaybookInvalidError } from "@/modules/crm/pipelines";
import { PRESETS, type PresetId } from "@/modules/playbook/presets";

export type CreateState = { error?: string; values?: { name: string; preset: string } };

export async function createPipelineAction(_: CreateState, form: FormData): Promise<CreateState> {
  const user = await requireWorkspaceUser();
  if (!can(user, "playbook.publish")) return { error: "Only the Owner can create pipelines." };
  const name = String(form.get("name") ?? "").trim();
  const presetId = String(form.get("preset") ?? "") as PresetId;
  const values = { name, preset: presetId };
  if (name.length < 2) return { error: "Give the pipeline a name (e.g. Kokapet Villas).", values };
  if (!(presetId in PRESETS)) return { error: "Choose a starting template.", values };
  let id: string;
  try {
    const pl = await createPipelineFromPreset({
      workspaceId: user.workspaceId, userId: user.userId, name, presetId, companyName: user.workspaceName ?? "Our company",
    });
    id = pl.id;
  } catch (e) {
    if (e instanceof PlaybookInvalidError) return { error: e.issues.map((i) => i.message).join("; "), values };
    console.error(e);
    return { error: "Could not create the pipeline. Please try again.", values };
  }
  redirect(`/app/pipelines/${id}`);
}

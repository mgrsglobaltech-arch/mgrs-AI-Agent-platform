import Link from "next/link";
import { requireWorkspaceUser } from "@/lib/current-user";
import { listPipelines } from "@/modules/crm/pipelines";
import { PRESETS } from "@/modules/playbook/presets";
import { can } from "@/modules/platform/auth";
import { CreatePipelineForm } from "./create-form";

export default async function PipelinesPage() {
  const user = await requireWorkspaceUser();
  const pipelines = await listPipelines(user.workspaceId);
  return (
    <div className="space-y-6">
      <div>
        <div className="kicker">Pipelines</div>
        <h1 className="mt-1 text-2xl font-bold">Projects, positions and campaigns</h1>
      </div>
      {can(user, "playbook.publish") && (
        <CreatePipelineForm presets={Object.entries(PRESETS).map(([id, p]) => ({ id, name: p.name }))} />
      )}
      <div className="overflow-hidden rounded-xl border border-line">
        <table className="w-full text-sm">
          <thead className="bg-panel-2 text-left text-muted">
            <tr><th className="p-3">Name</th><th className="p-3">Goal</th><th className="p-3">Status</th><th className="p-3 text-right">Leads</th></tr>
          </thead>
          <tbody>
            {pipelines.map((p) => (
              <tr key={p.id} className="border-t border-line hover:bg-panel">
                <td className="p-3"><Link className="font-medium hover:text-brand-2" href={`/app/pipelines/${p.id}`}>{p.name}</Link></td>
                <td className="p-3 text-muted">{p.goalType === "target" ? `Target: ${p.goalTarget}` : p.goalType}</td>
                <td className="p-3"><span className="rounded-full bg-panel-2 px-2 py-0.5 text-xs">{p.status}</span></td>
                <td className="p-3 text-right">{p.opportunities}</td>
              </tr>
            ))}
            {pipelines.length === 0 && <tr><td colSpan={4} className="p-6 text-center text-muted">No pipelines yet.</td></tr>}
          </tbody>
        </table>
      </div>
    </div>
  );
}

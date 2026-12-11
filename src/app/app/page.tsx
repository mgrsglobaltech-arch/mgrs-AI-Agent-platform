import Link from "next/link";
import { requireWorkspaceUser } from "@/lib/current-user";
import { listPipelines } from "@/modules/crm/pipelines";

export default async function Dashboard() {
  const user = await requireWorkspaceUser();
  const pipelines = await listPipelines(user.workspaceId);
  const total = pipelines.reduce((s, p) => s + p.opportunities, 0);
  const stats = [
    { label: "Active pipelines", value: pipelines.filter((p) => p.status === "active").length },
    { label: "Leads", value: total },
    { label: "Calls made", value: "—" },
    { label: "Qualified", value: "—" },
  ];
  return (
    <div>
      <div className="kicker">Dashboard</div>
      <h1 className="mt-1 mb-6 text-2xl font-bold">Welcome, {user.name.split(" ")[0]}</h1>
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        {stats.map((s) => (
          <div key={s.label} className="card">
            <div className="text-xs text-muted">{s.label}</div>
            <div className="mt-1 text-2xl font-bold">{s.value}</div>
          </div>
        ))}
      </div>
      {pipelines.length === 0 && (
        <div className="card mt-6">
          <h2 className="font-semibold">Start with your first pipeline</h2>
          <p className="mt-1 text-sm text-muted">A pipeline is a project, a job position or a campaign. Pick a template and you can change everything later.</p>
          <Link href="/app/pipelines" className="btn mt-4">Create a pipeline</Link>
        </div>
      )}
      <p className="mt-6 text-xs text-muted">Call and qualification numbers appear once calling is connected (build weeks 3–5).</p>
    </div>
  );
}

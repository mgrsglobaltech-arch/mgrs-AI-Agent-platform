import { notFound } from "next/navigation";
import { requireWorkspaceUser } from "@/lib/current-user";
import { getPipeline } from "@/modules/crm/pipelines";

export default async function PipelineDetail({ params }: PageProps<"/app/pipelines/[id]">) {
  const { id } = await params;
  const user = await requireWorkspaceUser();
  const data = await getPipeline(user.workspaceId, id);
  if (!data) notFound();
  const { pipeline, version, spec } = data;
  const actions = (d: string | string[]) => (Array.isArray(d) ? d : [d]).join(" → ");
  return (
    <div className="space-y-6">
      <div>
        <div className="kicker">{spec.labels.pipeline}</div>
        <h1 className="mt-1 text-2xl font-bold">{pipeline.name}</h1>
        <p className="text-sm text-muted">Playbook version {version.number} · {spec.labels.contact_plural ?? spec.labels.contact} · {spec.policy.purpose} calls {spec.policy.hours.start}–{spec.policy.hours.end}</p>
      </div>

      <div className="grid gap-4 md:grid-cols-2">
        <section className="card">
          <h2 className="mb-3 font-semibold">Questions the AI asks</h2>
          <ul className="space-y-2 text-sm">
            {spec.fields.filter((f) => f.ask).map((f) => (
              <li key={f.key}><span className="font-medium">{f.label}</span>{f.question && <span className="text-muted"> — “{f.question}”</span>}</li>
            ))}
          </ul>
        </section>
        <section className="card">
          <h2 className="mb-3 font-semibold">How {spec.labels.contact_plural?.toLowerCase() ?? "leads"} are scored</h2>
          <dl className="space-y-2 text-sm">
            {(["positive", "warm", "negative"] as const).map((k) => (
              <div key={k}><dt className="font-medium">{spec.labels.outcomes[k]}</dt><dd className="font-mono text-xs text-muted">{spec.scoring[k]}</dd></div>
            ))}
          </dl>
        </section>
        <section className="card">
          <h2 className="mb-3 font-semibold">Stages</h2>
          <div className="flex flex-wrap gap-2 text-xs">
            {spec.stages.map((s) => (
              <span key={s.name} className={`rounded-full px-2 py-1 ${s.type === "won" ? "bg-green-900/50" : s.type === "lost" ? "bg-red-900/40" : "bg-panel-2"}`}>{s.name}</span>
            ))}
          </div>
        </section>
        <section className="card">
          <h2 className="mb-3 font-semibold">Automation steps</h2>
          <ol className="space-y-2 text-sm">
            {spec.steps.map((s, i) => (
              <li key={i}><span className="font-mono text-xs text-brand-2">{s.on}</span> <span className="text-muted">→</span> {actions(s.do)}{s.then && <span className="text-muted"> then {s.then}</span>}</li>
            ))}
          </ol>
        </section>
      </div>

      <section className="card">
        <h2 className="mb-1 font-semibold">Lead intake address</h2>
        <p className="mb-2 text-sm text-muted">Website forms and other systems send leads here (built in weeks 2–3). Keep it private.</p>
        <code className="block overflow-x-auto rounded-lg bg-panel-2 p-3 text-xs">POST /api/intake/form/{pipeline.intakeKey}</code>
      </section>
    </div>
  );
}

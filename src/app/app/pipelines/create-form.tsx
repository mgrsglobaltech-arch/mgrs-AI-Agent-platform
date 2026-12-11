"use client";

import { useActionState } from "react";
import { createPipelineAction } from "../actions";

export function CreatePipelineForm({ presets }: { presets: { id: string; name: string }[] }) {
  const [state, action, pending] = useActionState(createPipelineAction, {});
  return (
    <form action={action} className="card grid gap-4 md:grid-cols-[1fr_1fr_auto] md:items-end">
      <label className="text-sm">
        <span className="mb-1 block text-muted">Pipeline name</span>
        <input className="input" name="name" placeholder="e.g. Kokapet Villas, React Developer ×3" required defaultValue={state.values?.name} />
      </label>
      <label className="text-sm">
        <span className="mb-1 block text-muted">Start from template</span>
        <select className="input" name="preset" defaultValue={state.values?.preset ?? presets[0]?.id}>
          {presets.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
        </select>
      </label>
      <button className="btn" disabled={pending}>{pending ? "Creating…" : "Create"}</button>
      {state.error && <p role="alert" className="text-sm text-red-400 md:col-span-3">{state.error}</p>}
    </form>
  );
}

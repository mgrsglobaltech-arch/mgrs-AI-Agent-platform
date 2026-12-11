"use client";

import { useActionState } from "react";
import Link from "next/link";
import type { FormState } from "@/app/(auth)/actions";

type Field = { name: string; label: string; type?: string; autoComplete?: string };

export function AuthForm(props: {
  title: string; subtitle: string; submit: string; fields: Field[];
  action: (s: FormState, f: FormData) => Promise<FormState>;
  footer: { text: string; href: string; link: string };
}) {
  const [state, formAction, pending] = useActionState(props.action, {});
  return (
    <main className="flex min-h-screen items-center justify-center p-6">
      <div className="w-full max-w-sm">
        <div className="mb-8 flex items-center gap-2 font-bold tracking-[0.18em]">
          <span className="inline-block h-3 w-3 rotate-45 bg-brand" /> MGRS GLOBAL
        </div>
        <h1 className="text-2xl font-bold">{props.title}</h1>
        <p className="mt-1 mb-6 text-sm text-muted">{props.subtitle}</p>
        <form action={formAction} className="space-y-4">
          {props.fields.map((f) => (
            <label key={f.name} className="block text-sm">
              <span className="mb-1 block text-muted">{f.label}</span>
              <input className="input" name={f.name} type={f.type ?? "text"} autoComplete={f.autoComplete} required
                defaultValue={f.type === "password" ? undefined : state.values?.[f.name]} />
            </label>
          ))}
          {state.error && <p role="alert" className="text-sm text-red-400">{state.error}</p>}
          <button className="btn w-full" disabled={pending}>{pending ? "Please wait…" : props.submit}</button>
        </form>
        <p className="mt-6 text-sm text-muted">
          {props.footer.text} <Link className="text-brand-2 hover:underline" href={props.footer.href}>{props.footer.link}</Link>
        </p>
      </div>
    </main>
  );
}

import Link from "next/link";
import { requireWorkspaceUser } from "@/lib/current-user";
import { logoutAction } from "@/app/(auth)/actions";

const NAV = [
  { href: "/app", label: "Dashboard" },
  { href: "/app/pipelines", label: "Pipelines" },
  { href: "/app/inbox", label: "Inbox", soon: true },
  { href: "/app/settings", label: "Settings", soon: true },
];

export default async function AppLayout({ children }: LayoutProps<"/app">) {
  const user = await requireWorkspaceUser();
  return (
    <div className="flex min-h-screen">
      <aside className="hidden w-60 shrink-0 flex-col border-r border-line bg-panel p-5 md:flex">
        <div className="mb-8 flex items-center gap-2 text-sm font-bold tracking-[0.18em]">
          <span className="inline-block h-2.5 w-2.5 rotate-45 bg-brand" /> MGRS GLOBAL
        </div>
        <nav className="space-y-1 text-sm">
          {NAV.map((n) =>
            n.soon ? (
              <span key={n.href} className="block rounded-lg px-3 py-2 text-muted/60">{n.label} <span className="text-[10px]">soon</span></span>
            ) : (
              <Link key={n.href} href={n.href} className="block rounded-lg px-3 py-2 hover:bg-panel-2">{n.label}</Link>
            ),
          )}
        </nav>
        <div className="mt-auto border-t border-line pt-4 text-xs text-muted">
          <div className="font-semibold text-foreground">{user.workspaceName}</div>
          <div>{user.name} · {user.role}</div>
          <form action={logoutAction}><button className="mt-2 text-brand-2 hover:underline">Log out</button></form>
        </div>
      </aside>
      <div className="flex-1">
        <header className="flex items-center justify-between border-b border-line px-5 py-3 md:hidden">
          <span className="text-sm font-bold tracking-[0.18em]">MGRS</span>
          <nav className="flex gap-4 text-sm"><Link href="/app">Home</Link><Link href="/app/pipelines">Pipelines</Link></nav>
        </header>
        <main className="mx-auto max-w-6xl p-5 md:p-8">{children}</main>
      </div>
    </div>
  );
}

import "./env";
import { afterAll, describe, expect, it } from "vitest";
import { eq, sql } from "drizzle-orm";
import { closePools, systemDb, withWorkspace } from "@/db/client";
import { contact, workspace, TENANT_TABLES } from "@/db/schema";

describe("tenant isolation (PLT-04)", () => {
  afterAll(closePools);

  it("every table with workspace_id has RLS forced", async () => {
    const res = await systemDb().execute(sql`
      select c.relname as table, c.relrowsecurity as rls, c.relforcerowsecurity as forced
      from pg_class c join information_schema.columns col
        on col.table_name = c.relname and col.column_name = 'workspace_id' and col.table_schema = 'public'
      where c.relkind = 'r'`);
    const rows = res.rows as { table: string; rls: boolean; forced: boolean }[];
    expect(rows.map((r) => r.table).sort()).toEqual([...TENANT_TABLES, "membership", "session"].filter((t) =>
      rows.some((r) => r.table === t)).sort());
    for (const r of rows.filter((r) => (TENANT_TABLES as readonly string[]).includes(r.table))) {
      expect(r, r.table).toMatchObject({ rls: true, forced: true });
    }
    // Any NEW table with workspace_id must be added to TENANT_TABLES (membership is a platform table).
    const unprotected = rows.filter((r) => !(TENANT_TABLES as readonly string[]).includes(r.table) && r.table !== "membership");
    expect(unprotected).toEqual([]);
  });

  it("a workspace can never read or write another workspace's rows", async () => {
    const db = systemDb();
    const [a] = await db.insert(workspace).values({ name: "A Realty" }).returning();
    const [b] = await db.insert(workspace).values({ name: "B Clinic" }).returning();

    await withWorkspace(a.id, (tx) => tx.insert(contact).values({ workspaceId: a.id, name: "Priya", phoneE164: "+919800000001" }));
    await withWorkspace(b.id, (tx) => tx.insert(contact).values({ workspaceId: b.id, name: "Rahul", phoneE164: "+919800000002" }));

    const seenByA = await withWorkspace(a.id, (tx) => tx.select().from(contact));
    expect(seenByA.map((c) => c.name)).toEqual(["Priya"]);

    // Even an explicit filter for B's data returns nothing from inside A.
    const sneaky = await withWorkspace(a.id, (tx) => tx.select().from(contact).where(eq(contact.workspaceId, b.id)));
    expect(sneaky).toEqual([]);

    // Writing a row tagged with another workspace is refused by the database.
    await expect(
      withWorkspace(a.id, (tx) => tx.insert(contact).values({ workspaceId: b.id, name: "Injected", phoneE164: "+919800000003" })),
    ).rejects.toThrow();

    // Updates cannot reach across either.
    await withWorkspace(a.id, (tx) => tx.update(contact).set({ name: "Hacked" }).where(eq(contact.workspaceId, b.id)));
    const bRows = await withWorkspace(b.id, (tx) => tx.select().from(contact));
    expect(bRows.map((c) => c.name)).toEqual(["Rahul"]);
  });
});

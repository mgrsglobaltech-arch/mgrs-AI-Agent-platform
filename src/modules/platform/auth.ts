/**
 * Authentication & sessions (PRD PLT-01, PLT-02).
 * - argon2 password hashes
 * - random session token in an httpOnly cookie; only its SHA-256 is stored
 * - 10 wrong passwords lock the account for 15 minutes
 */
import { createHash, randomBytes } from "node:crypto";
import { hash, verify } from "@node-rs/argon2";
import { and, eq, gt, sql } from "drizzle-orm";
import { z } from "zod";
import { systemDb } from "@/db/client";
import { appUser, membership, session, workspace } from "@/db/schema";

export const SESSION_COOKIE = "mgrs_session";
const SESSION_DAYS = 14;
const MAX_FAILED = 10;
const LOCK_MINUTES = 15;

const sha256 = (s: string) => createHash("sha256").update(s).digest("hex");

export const signupInput = z.object({
  name: z.string().trim().min(2, "Enter your name"),
  email: z.string().trim().toLowerCase().email("Enter a valid email"),
  password: z.string().min(10, "Use at least 10 characters"),
  businessName: z.string().trim().min(2, "Enter your business name"),
});

export class AuthError extends Error {}

/** Creates the user, their first workspace and makes them its Owner. */
export async function signup(raw: unknown) {
  const input = signupInput.parse(raw);
  const db = systemDb();
  const existing = await db.select({ id: appUser.id }).from(appUser).where(eq(appUser.email, input.email));
  if (existing.length) throw new AuthError("An account with this email already exists");
  const passwordHash = await hash(input.password);
  return db.transaction(async (tx) => {
    const [user] = await tx.insert(appUser).values({ email: input.email, name: input.name, passwordHash }).returning();
    const [ws] = await tx.insert(workspace).values({ name: input.businessName }).returning();
    await tx.insert(membership).values({ userId: user.id, workspaceId: ws.id, role: "owner" });
    return { userId: user.id, workspaceId: ws.id };
  });
}

export async function login(emailRaw: string, password: string) {
  const email = emailRaw.trim().toLowerCase();
  const db = systemDb();
  const [user] = await db.select().from(appUser).where(eq(appUser.email, email));
  // Same message for unknown email and wrong password, so emails cannot be probed.
  const fail = new AuthError("Email or password is incorrect");
  if (!user) throw fail;
  if (user.lockedUntil && user.lockedUntil > new Date()) {
    throw new AuthError("Too many attempts. Try again in a few minutes.");
  }
  if (!(await verify(user.passwordHash, password))) {
    const failed = user.failedLogins + 1;
    await db.update(appUser).set({
      failedLogins: failed >= MAX_FAILED ? 0 : failed,
      lockedUntil: failed >= MAX_FAILED ? new Date(Date.now() + LOCK_MINUTES * 60_000) : null,
    }).where(eq(appUser.id, user.id));
    throw fail;
  }
  await db.update(appUser).set({ failedLogins: 0, lockedUntil: null }).where(eq(appUser.id, user.id));
  return user;
}

export async function createSession(userId: string, workspaceId?: string) {
  const token = randomBytes(32).toString("base64url");
  const expiresAt = new Date(Date.now() + SESSION_DAYS * 86_400_000);
  let active = workspaceId;
  if (!active) {
    const [m] = await systemDb().select().from(membership).where(eq(membership.userId, userId)).limit(1);
    active = m?.workspaceId;
  }
  await systemDb().insert(session).values({ id: sha256(token), userId, activeWorkspaceId: active ?? null, expiresAt });
  return { token, expiresAt };
}

export type CurrentUser = {
  userId: string;
  name: string;
  email: string;
  isPlatformAdmin: boolean;
  workspaceId: string | null;
  workspaceName: string | null;
  role: "owner" | "manager" | "rep" | "marketing" | null;
};

export async function getSessionUser(token: string | undefined): Promise<CurrentUser | null> {
  if (!token) return null;
  const db = systemDb();
  const rows = await db
    .select({
      userId: appUser.id, name: appUser.name, email: appUser.email, isPlatformAdmin: appUser.isPlatformAdmin,
      workspaceId: session.activeWorkspaceId, workspaceName: workspace.name, role: membership.role,
    })
    .from(session)
    .innerJoin(appUser, eq(appUser.id, session.userId))
    .leftJoin(workspace, eq(workspace.id, session.activeWorkspaceId))
    .leftJoin(membership, and(eq(membership.userId, session.userId), eq(membership.workspaceId, session.activeWorkspaceId)))
    .where(and(eq(session.id, sha256(token)), gt(session.expiresAt, sql`now()`)));
  const u = rows[0];
  if (!u) return null;
  // A session pointing at a workspace the user no longer belongs to gets no workspace access.
  if (u.workspaceId && !u.role) return { ...u, workspaceId: null, workspaceName: null, role: null };
  return u;
}

export async function destroySession(token: string | undefined) {
  if (token) await systemDb().delete(session).where(eq(session.id, sha256(token)));
}

/** Server-side permission check (PRD section 03). */
const PERMISSIONS = {
  "workspace.manage": ["owner"],
  "playbook.publish": ["owner"],
  "integrations.manage": ["owner"],
  "leads.view_all": ["owner", "manager"],
  "leads.assign": ["owner", "manager"],
  "data.export": ["owner"],
  "analytics.view": ["owner", "manager", "marketing"],
} as const;
export type Permission = keyof typeof PERMISSIONS;

export function can(user: Pick<CurrentUser, "role" | "isPlatformAdmin">, perm: Permission): boolean {
  if (user.isPlatformAdmin) return true;
  return !!user.role && (PERMISSIONS[perm] as readonly string[]).includes(user.role);
}

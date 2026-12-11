import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { getSessionUser, SESSION_COOKIE, type CurrentUser } from "@/modules/platform/auth";

export async function currentUser(): Promise<CurrentUser | null> {
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  return getSessionUser(token);
}

/** For pages and actions inside the app: must be logged in with an active workspace. */
export async function requireWorkspaceUser(): Promise<CurrentUser & { workspaceId: string }> {
  const user = await currentUser();
  if (!user) redirect("/login");
  if (!user.workspaceId) redirect("/login?error=no-workspace");
  return user as CurrentUser & { workspaceId: string };
}

export async function setSessionCookie(token: string, expires: Date) {
  (await cookies()).set(SESSION_COOKIE, token, {
    httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "lax", path: "/", expires,
  });
}

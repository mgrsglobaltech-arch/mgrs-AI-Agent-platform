"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { ZodError } from "zod";
import { AuthError, createSession, destroySession, login, signup, SESSION_COOKIE } from "@/modules/platform/auth";
import { setSessionCookie } from "@/lib/current-user";

export type FormState = { error?: string; values?: Record<string, string> };

/** Echo back what the user typed (never the password) so the form is not cleared on error. */
const keep = (form: FormData) =>
  Object.fromEntries([...form.entries()].filter(([k, v]) => k !== "password" && !k.startsWith("$") && typeof v === "string")) as Record<string, string>;

function message(e: unknown) {
  if (e instanceof AuthError) return e.message;
  if (e instanceof ZodError) return e.issues[0]?.message ?? "Check the form";
  console.error(e);
  return "Something went wrong. Please try again.";
}

export async function signupAction(_: FormState, form: FormData): Promise<FormState> {
  try {
    const { userId, workspaceId } = await signup(Object.fromEntries(form));
    const s = await createSession(userId, workspaceId);
    await setSessionCookie(s.token, s.expiresAt);
  } catch (e) {
    return { error: message(e), values: keep(form) };
  }
  redirect("/app");
}

export async function loginAction(_: FormState, form: FormData): Promise<FormState> {
  try {
    const user = await login(String(form.get("email") ?? ""), String(form.get("password") ?? ""));
    const s = await createSession(user.id);
    await setSessionCookie(s.token, s.expiresAt);
  } catch (e) {
    return { error: message(e), values: keep(form) };
  }
  redirect("/app");
}

export async function logoutAction() {
  const jar = await cookies();
  await destroySession(jar.get(SESSION_COOKIE)?.value);
  jar.delete(SESSION_COOKIE);
  redirect("/login");
}

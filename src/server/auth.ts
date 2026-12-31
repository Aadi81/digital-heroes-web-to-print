import "server-only";
import { cache } from "react";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import type { SupabaseClient } from "@supabase/supabase-js";
import { bearerClient, userClient } from "./supabase";
import { HttpError } from "./http";

export interface Session {
  userId: string; email: string; name: string; phone: string; role: "customer" | "admin"; accountId: string;
  /** Database access limited by Row Level Security to what this person may see. */
  db: SupabaseClient;
}

/** Reads the person's id from a token. Nothing trusts it until the token's signature has been checked. */
function subject(token: string | undefined): string | null {
  try { return JSON.parse(Buffer.from(token!.split(".")[1], "base64url").toString()).sub ?? null; } catch { return null; }
}

/**
 * The current person, from the session cookie or an Authorization: Bearer token.
 * The signature check and the profile lookup run together, so a page waits for one round trip, not three.
 */
export const getSession = cache(async (): Promise<Session | null> => {
  const bearer = (await headers()).get("authorization")?.match(/^Bearer (.+)$/)?.[1];
  const db = bearer ? bearerClient(bearer) : await userClient();
  const claimed = subject(bearer ?? (await db.auth.getSession()).data.session?.access_token);
  if (!claimed) return null;
  const [{ data, error }, { data: profile }] = await Promise.all([
    db.auth.getClaims(bearer),
    db.from("profiles").select("email, full_name, phone, role, suspended, account_members(account_id)").eq("id", claimed).maybeSingle(),
  ]);
  if (error || data?.claims?.sub !== claimed || !profile || profile.suspended) return null;
  const accountId = profile.account_members.map((m) => m.account_id as string).sort()[0];
  if (!accountId) return null;
  return { userId: claimed, email: profile.email, name: profile.full_name, phone: profile.phone, role: profile.role, accountId, db };
});

/** For pages: sends visitors to the login form and back again afterwards. */
export async function requirePage(next: string, role?: "admin"): Promise<Session> {
  const session = await getSession();
  if (!session) redirect(`/login?next=${encodeURIComponent(next)}`);
  if (role && session.role !== role) redirect("/account");
  return session;
}

/** For API routes. */
export async function requireUser(): Promise<Session> {
  const session = await getSession();
  if (!session) throw new HttpError(401, "Log in to continue.");
  return session;
}
export async function requireAdmin(): Promise<Session> {
  const session = await requireUser();
  if (session.role !== "admin") throw new HttpError(403, "This area is for print house staff.");
  return session;
}

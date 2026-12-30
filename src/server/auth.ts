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

/** The current person, from the session cookie or an Authorization: Bearer token. */
export const getSession = cache(async (): Promise<Session | null> => {
  const bearer = (await headers()).get("authorization")?.match(/^Bearer (.+)$/)?.[1];
  const db = bearer ? bearerClient(bearer) : await userClient();
  const { data, error } = await db.auth.getClaims(bearer);
  const userId = data?.claims?.sub;
  if (error || !userId) return null;
  const { data: profile } = await db.from("profiles").select("email, full_name, phone, role, suspended").eq("id", userId).maybeSingle();
  if (!profile || profile.suspended) return null;
  const { data: member } = await db.from("account_members").select("account_id").eq("user_id", userId).order("account_id").limit(1).maybeSingle();
  if (!member) return null;
  return { userId, email: profile.email, name: profile.full_name, phone: profile.phone, role: profile.role, accountId: member.account_id, db };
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

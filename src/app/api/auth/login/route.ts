import { z } from "zod";
import { body, HttpError, route } from "@/server/http";
import { must, userClient } from "@/server/supabase";

export const POST = route(async (request) => {
  const input = await body(request, z.object({ email: z.string().trim().toLowerCase(), password: z.string().min(1, "Enter your password") }));
  const db = await userClient();
  const { data, error } = await db.auth.signInWithPassword(input);
  if (error) {
    if (error.status === 429) throw new HttpError(429, "Too many attempts. Wait a minute and try again.");
    if (error.status && error.status < 500) throw new HttpError(401, "That email and password don't match.");
    throw error;
  }
  const profile = must(await db.from("profiles").select("role, suspended").eq("id", data.user.id).single());
  if (profile.suspended) { await db.auth.signOut(); throw new HttpError(403, "This account is suspended. Contact the print house."); }
  return { role: profile.role };
});

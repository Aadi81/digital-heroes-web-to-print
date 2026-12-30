import { z } from "zod";
import { body, HttpError, route } from "@/server/http";
import { adminClient, userClient } from "@/server/supabase";

/**
 * Accounts are confirmed immediately, so a first order isn't held up by a verification email.
 * Nothing private is attached to an address until its owner has created something with it.
 */
export const POST = route(async (request) => {
  const input = await body(request, z.object({
    name: z.string().trim().min(2, "Enter your name").max(80), email: z.email("Enter a valid email address").max(200).transform((e) => e.toLowerCase()),
    password: z.string().min(8, "Use at least 8 characters").max(72, "Use 72 characters or fewer"),
  }));
  const { error } = await adminClient().auth.admin.createUser({ email: input.email, password: input.password, email_confirm: true, user_metadata: { full_name: input.name } });
  if (error) {
    if (error.code === "email_exists") throw new HttpError(409, "That email already has an account. Log in instead.");
    if (error.code === "weak_password") throw new HttpError(400, "Choose a stronger password.");
    throw error;
  }
  const login = await (await userClient()).auth.signInWithPassword({ email: input.email, password: input.password });
  if (login.error) throw login.error;
});

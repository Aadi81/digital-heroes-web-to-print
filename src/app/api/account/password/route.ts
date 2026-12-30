import { z } from "zod";
import { requireUser } from "@/server/auth";
import { body, HttpError, route } from "@/server/http";
import { adminClient, publicClient } from "@/server/supabase";

export const POST = route(async (request) => {
  const session = await requireUser();
  const input = await body(request, z.object({ current: z.string().min(1, "Enter your current password"), next: z.string().min(8, "Use at least 8 characters").max(72) }));
  const check = await publicClient().auth.signInWithPassword({ email: session.email, password: input.current });
  if (check.error) throw new HttpError(403, "Your current password isn't right.");
  const { error } = await adminClient().auth.admin.updateUserById(session.userId, { password: input.next });
  if (error) throw new HttpError(400, error.message);
});

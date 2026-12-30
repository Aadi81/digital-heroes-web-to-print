import { createHash, timingSafeEqual } from "node:crypto";
import { z } from "zod";
import { env } from "@/server/env";
import { body, HttpError, route } from "@/server/http";
import { runSetup } from "@/server/services/setup";

export const maxDuration = 300;
const digest = (s: string) => createHash("sha256").update(s).digest();

/** One-time bootstrap, protected by SETUP_TOKEN. It refuses to run once an administrator exists. */
export const POST = route(async (request) => {
  const password = z.string().min(10, "Use at least 10 characters").max(72);
  const input = await body(request, z.object({ token: z.string(), adminEmail: z.email().toLowerCase(), adminPassword: password, customerEmail: z.email().toLowerCase(), customerPassword: password, samples: z.boolean() }));
  if (env.setupToken.length < 8 || !timingSafeEqual(digest(input.token), digest(env.setupToken))) throw new HttpError(403, "That setup token isn't right. Use the SETUP_TOKEN from your environment variables.");
  if (input.adminEmail === input.customerEmail) throw new HttpError(400, "Use a different email for each account.");
  await runSetup(input);
});

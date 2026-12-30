import { z } from "zod";
import { requireAdmin } from "@/server/auth";
import { body, HttpError, route } from "@/server/http";
import { adminClient, must } from "@/server/supabase";

export const PATCH = route(async (request, ctx: RouteContext<"/api/admin/users/[id]">) => {
  const session = await requireAdmin();
  const id = z.uuid().parse((await ctx.params).id);
  const input = await body(request, z.object({ role: z.enum(["customer", "admin"]).optional(), suspended: z.boolean().optional() }));
  if (id === session.userId) throw new HttpError(409, "You can't change your own access. Ask another administrator.");
  const updated = must(await adminClient().from("profiles").update(input).eq("id", id).select("id"));
  if (!updated.length) throw new HttpError(404, "That user doesn't exist.");
});

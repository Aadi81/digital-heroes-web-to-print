import { z } from "zod";
import { requireAdmin } from "@/server/auth";
import { body, HttpError, route } from "@/server/http";
import { advance, issueFirstProofs, loadOrder } from "@/server/services/orders";
import { generatePrintFiles } from "@/server/services/print-files";
import { adminClient, must } from "@/server/supabase";

export const maxDuration = 300;

/** Production actions on one job. */
export const POST = route(async (request, ctx: RouteContext<"/api/admin/jobs/[id]">) => {
  const session = await requireAdmin();
  const { action } = await body(request, z.object({ action: z.enum(["advance", "archive", "restore", "generate", "issue-first-proofs"]) }));
  const { order } = await loadOrder(session, (await ctx.params).id);
  const actor = { id: session.userId, name: session.name };
  if (action === "advance") return advance(order, actor);
  if (action === "generate") return generatePrintFiles(order.id);
  if (action === "issue-first-proofs") {
    if (order.payment_status !== "paid") throw new HttpError(409, "The order isn't paid yet.");
    return issueFirstProofs(order);
  }
  if (action === "archive" && order.stage !== "completed" && order.payment_status === "paid") throw new HttpError(409, "Finish the job before archiving it.");
  const db = adminClient();
  must(await db.from("orders").update({ archived_at: action === "archive" ? new Date().toISOString() : null }).eq("id", order.id).select("id"));
  await db.from("order_events").insert({ order_id: order.id, actor_id: actor.id, actor_name: actor.name, stage: order.stage, message: action === "archive" ? "Archived" : "Restored from the archive" });
});

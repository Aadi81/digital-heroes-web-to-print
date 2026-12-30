import { z } from "zod";
import { requireUser } from "@/server/auth";
import { body, HttpError, route } from "@/server/http";
import { generateInBackground, loadOrder } from "@/server/services/orders";
import { decideProof } from "@/server/services/proofs";

export const maxDuration = 300; // print files for big CSV jobs are written after the response

/** The approval gate: only the customer who owns the order can approve or ask for changes. */
export const POST = route(async (request, ctx: RouteContext<"/api/proofs/[id]">) => {
  const session = await requireUser();
  const input = await body(request, z.discriminatedUnion("action", [
    z.object({ action: z.literal("approve") }),
    z.object({ action: z.literal("changes"), comment: z.string().trim().min(5, "Tell us what to change").max(1000) }),
  ]));
  const { id } = await ctx.params;
  const { data: proof } = await session.db.from("proofs").select("order_id").eq("id", z.uuid().parse(id)).maybeSingle();
  if (!proof) throw new HttpError(404, "We couldn't find that proof.");
  const { order } = await loadOrder(session, proof.order_id);
  if (order.account_id !== session.accountId) throw new HttpError(403, "Only the customer can decide on a proof.");
  await decideProof(id, { id: session.userId, name: session.name }, input.action === "approve", input.action === "changes" ? input.comment : "", order);
  if (input.action === "approve") generateInBackground(order.id);
});

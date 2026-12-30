import { z } from "zod";
import { requireUser } from "@/server/auth";
import { body, HttpError, route } from "@/server/http";
import { docSchema, rowsSchema } from "@/server/schemas";
import { loadOrder } from "@/server/services/orders";
import { issueProof } from "@/server/services/proofs";

export const maxDuration = 60;

/** New artwork for an order line, from the customer or from staff. Becomes the next proof version. */
export const POST = route(async (request, ctx: RouteContext<"/api/order-items/[id]/revision">) => {
  const session = await requireUser();
  const input = await body(request, z.object({ doc: docSchema.optional(), rows: rowsSchema.default([]), note: z.string().trim().max(500).default("") }));
  const { data: line } = await session.db.from("order_items").select("order_id").eq("id", z.uuid().parse((await ctx.params).id)).maybeSingle();
  if (!line) throw new HttpError(404, "We couldn't find that order line.");
  const { order, items, proofs } = await loadOrder(session, line.order_id);
  const { id } = await ctx.params;
  const item = items.find((i) => i.id === id)!;
  if (order.payment_status !== "paid") throw new HttpError(409, "Pay for the order first, then we can proof it.");
  if (proofs.some((p) => p.order_item_id === id && p.status === "approved")) throw new HttpError(409, "This proof is already approved, so the artwork is locked.");
  if (!input.doc && session.role !== "admin") throw new HttpError(400, "Send the new artwork.");
  const latest = proofs.find((p) => p.order_item_id === id); // proofs are newest first
  const revision = input.doc ? { doc: input.doc, rows: input.rows, note: input.note } : { doc: latest?.doc ?? item.doc, rows: latest?.rows ?? item.rows, note: input.note };
  const proof = await issueProof(order, item, { id: session.userId, name: session.name }, revision);
  return { version: proof.version, orderNo: order.order_no };
});

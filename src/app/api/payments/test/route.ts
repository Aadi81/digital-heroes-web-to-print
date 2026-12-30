import { z } from "zod";
import { requireUser } from "@/server/auth";
import { env } from "@/server/env";
import { body, HttpError, route } from "@/server/http";
import { confirmPayment, loadOrder } from "@/server/services/orders";

export const maxDuration = 300;

/** Stand-in for the payment provider. Unavailable as soon as a Stripe key is configured. */
export const POST = route(async (request) => {
  if (!env.testPayments) throw new HttpError(404, "Test payments are switched off.");
  const session = await requireUser();
  const { orderId } = await body(request, z.object({ orderId: z.uuid() }));
  const { order } = await loadOrder(session, orderId);
  if (order.account_id !== session.accountId) throw new HttpError(403, "This order belongs to someone else.");
  await confirmPayment(order.id, "test", `test_${order.id}`, order.gross_pence);
  return { url: `/account/orders/${order.order_no}?payment=done` };
});

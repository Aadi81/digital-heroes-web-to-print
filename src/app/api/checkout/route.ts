import { z } from "zod";
import { requireUser } from "@/server/auth";
import { body, HttpError, route } from "@/server/http";
import { addressSchema } from "@/server/schemas";
import { checkoutCart, loadOrder } from "@/server/services/orders";
import { paymentUrl } from "@/server/services/payments";

/** Locks the price, writes the full order, then hands over to the payment provider. */
export const POST = route(async (request) => {
  const session = await requireUser();
  const input = await body(request, z.object({
    name: z.string().trim().min(2, "Enter your name").max(80), phone: z.string().trim().max(30).default(""), vatNumber: z.string().trim().max(20).default(""),
    address: addressSchema, notes: z.string().trim().max(500).default(""), approveNow: z.boolean().default(false),
  }));
  const order = await checkoutCart(session, input);
  const { items } = await loadOrder(session, order.id);
  try { return { url: await paymentUrl(order, items, new URL(request.url).origin), orderNo: order.order_no }; }
  catch (error) {
    // The order exists, so send the customer to it instead of losing their basket.
    if (!(error instanceof HttpError)) console.error("[checkout] payment provider failed", error);
    return { url: `/account/orders/${order.order_no}?payment=unavailable`, orderNo: order.order_no };
  }
});

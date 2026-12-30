import { requireUser } from "@/server/auth";
import { route } from "@/server/http";
import { loadOrder, reorder } from "@/server/services/orders";
import { paymentUrl } from "@/server/services/payments";

/** One-click reorder: new order from approved artwork, straight to payment. */
export const POST = route(async (request, ctx: RouteContext<"/api/orders/[id]/reorder">) => {
  const session = await requireUser();
  const order = await reorder(session, (await ctx.params).id);
  const { items } = await loadOrder(session, order.id);
  const url = await paymentUrl(order, items, new URL(request.url).origin).catch(() => `/account/orders/${order.order_no}?payment=unavailable`);
  return { url, orderNo: order.order_no };
});

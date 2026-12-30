import { requireUser } from "@/server/auth";
import { route } from "@/server/http";
import { loadOrder } from "@/server/services/orders";
import { paymentUrl } from "@/server/services/payments";

export const POST = route(async (request, ctx: RouteContext<"/api/orders/[id]/pay">) => {
  const { order, items } = await loadOrder(await requireUser(), (await ctx.params).id);
  return { url: await paymentUrl(order, items, new URL(request.url).origin) };
});

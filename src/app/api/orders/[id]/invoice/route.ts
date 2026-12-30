import { requireUser } from "@/server/auth";
import { route } from "@/server/http";
import { invoicePdf } from "@/server/services/invoice";
import { loadOrder } from "@/server/services/orders";

export const GET = route(async (_request, ctx: RouteContext<"/api/orders/[id]/invoice">) => {
  const { order, items } = await loadOrder(await requireUser(), (await ctx.params).id);
  const pdf = await invoicePdf(order, items);
  return new Response(new Uint8Array(pdf), { headers: { "Content-Type": "application/pdf", "Content-Disposition": `attachment; filename="${order.order_no}-invoice.pdf"`, "Cache-Control": "private, no-store" } });
});

import { requireAdmin } from "@/server/auth";
import { route } from "@/server/http";
import { toXeroInvoice, xeroCsv } from "@/server/services/accounting";
import type { Order } from "@/server/services/orders";
import type { OrderItem } from "@/server/services/proofs";
import { must } from "@/server/supabase";

/** Paid orders in Xero's shape: CSV for import by hand, or ?format=json as the API would receive it. */
export const GET = route(async (request) => {
  const session = await requireAdmin();
  const query = new URL(request.url).searchParams;
  const list: { order: Order; items: OrderItem[] }[] = [];
  for (let from = 0; ; from += 500) {
    let q = session.db.from("orders").select("*, items:order_items(id, line_no, name, product, config, quantity, discount_pct, net_pence, vat_pence, gst_rate, account_code)").eq("payment_status", "paid").order("paid_at").order("id").range(from, from + 499);
    if (query.get("from")) q = q.gte("paid_at", query.get("from")!);
    const page = must(await q) as unknown as (Order & { items: OrderItem[] })[];
    list.push(...page.map(({ items, ...order }) => ({ order: order as Order, items: items.sort((a, b) => a.line_no - b.line_no) })));
    if (page.length < 500) break;
  }
  if (query.get("format") === "json") return { Invoices: list.map(({ order, items }) => toXeroInvoice(order, items)) };
  return new Response("\uFEFF" + xeroCsv(list), { headers: { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": `attachment; filename="xero-sales-invoices.csv"`, "Cache-Control": "private, no-store" } });
});

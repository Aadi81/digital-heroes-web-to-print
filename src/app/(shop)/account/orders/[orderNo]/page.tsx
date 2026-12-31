import { CreditCard, Download, PencilRuler, Repeat2, Truck } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Pipeline, ProofBadge, StageBadge, when } from "@/components/badges";
import { ProofDecision } from "@/components/proof-decision";
import { ProofImages, ProofLog, type ProofEvent } from "@/components/proof-history";
import { ActionButton } from "@/components/ui";
import { taxLines } from "@/lib/gst";
import { formatMoney } from "@/lib/pricing";
import { requirePage } from "@/server/auth";
import { HttpError } from "@/server/http";
import { signedUrls } from "@/server/print/storage";
import { loadOrder } from "@/server/services/orders";
import { must } from "@/server/supabase";

export async function generateMetadata({ params }: PageProps<"/account/orders/[orderNo]">): Promise<Metadata> { return { title: (await params).orderNo }; }

const NOTICE: Record<string, [string, string]> = {
  done: ["bg-good/10 text-good", "Payment received. Thank you."], cancelled: ["bg-warn/10 text-warn", "Payment was cancelled. Your order is saved, and you can pay whenever you're ready."],
  pending: ["bg-warn/10 text-warn", "Your bank is still confirming the payment. This page updates once it arrives."], unavailable: ["bg-warn/10 text-warn", "We couldn't open the payment page. Your order is saved, so try paying again in a moment."],
};

export default async function OrderPage({ params, searchParams }: PageProps<"/account/orders/[orderNo]">) {
  const { orderNo } = await params;
  const session = await requirePage(`/account/orders/${orderNo}`);
  const { order, items, proofs } = await loadOrder(session, orderNo).catch((e) => { if (e instanceof HttpError) notFound(); throw e; });
  if (order.account_id !== session.accountId) notFound(); // staff use the production dashboard
  const [log, urls] = await Promise.all([session.db.from("proof_events").select("*").eq("order_id", order.id).order("id"), signedUrls("proofs", proofs.flatMap((p) => p.images))]);
  const events = must(log) as ProofEvent[], paid = order.payment_status === "paid", approved = items.every((i) => i.files_unlocked_at);
  const waiting = proofs.filter((p) => p.status === "pending").length, notice = NOTICE[String((await searchParams).payment)];
  return (
    <div className="space-y-8">
      {notice && !(paid && notice !== NOTICE.done) ? <p role="status" className={`rounded-md px-4 py-3 font-semibold ${notice[0]}`}>{notice[1]}</p> : null}
      <header className="flex flex-wrap items-end justify-between gap-4"><div><h1 className="text-5xl">{order.order_no}</h1><p className="mt-2 flex flex-wrap items-center gap-2 text-soft"><StageBadge stage={order.stage} /> Placed {when(order.created_at)}</p></div>
        <div className="flex flex-wrap items-start gap-2">
          {!paid ? <ActionButton path={`/api/orders/${order.id}/pay`} className="btn btn-primary" busy="Opening…"><CreditCard />Pay {formatMoney(order.gross_pence)}</ActionButton> : null}
          {paid && approved ? <ActionButton path={`/api/orders/${order.id}/reorder`} className={`btn ${order.stage === "completed" ? "btn-primary" : "btn-quiet"}`} busy="Preparing…"><Repeat2 />Reorder</ActionButton> : null}
          <a className="btn btn-quiet" href={`/api/orders/${order.id}/invoice`}><Download />{paid ? "Download invoice" : "Download pro-forma"}</a></div></header>
      <Pipeline stage={order.stage} />
      {waiting ? <p className="rounded-md bg-ink px-4 py-3 font-semibold text-white">{waiting === 1 ? "One proof is" : `${waiting} proofs are`} waiting for you. We start printing once every line is approved.</p> : null}
      {items.map((item) => {
        const own = proofs.filter((p) => p.order_item_id === item.id), latest = own[0];
        return (
          <section key={item.id} className="panel" aria-labelledby={`line${item.line_no}`}>
            <div className="flex flex-wrap items-start justify-between gap-3"><div><h2 id={`line${item.line_no}`} className="text-2xl">{item.name}</h2><p className="mt-1 text-soft">{item.quantity.toLocaleString("en-IN")} {item.product.name.toLowerCase()}, {item.config.w} × {item.config.h} mm{item.rows.length ? `, ${item.rows.length} CSV rows` : ""}</p></div><p className="font-bold tabular-nums sm:text-right">{formatMoney(item.gross_pence)}{Number(item.discount_pct) ? <span className="block text-sm font-normal text-good">{Number(item.discount_pct)}% volume discount</span> : null}</p></div>
            {latest ? (
              <div className="mt-5 grid gap-6 border-t border-line pt-5 lg:grid-cols-[1.6fr_1fr]">
                <div><p className="mb-3 flex items-center gap-2 font-bold">Proof v{latest.version} <ProofBadge status={latest.status} /></p><ProofImages proof={latest} urls={urls} product={item.product.name} />{item.rows.length > 3 ? <p className="mt-2 text-sm text-soft">Showing the first, longest and last rows of {item.rows.length}.</p> : null}</div>
                <div className="space-y-5">
                  {latest.status === "pending" ? <ProofDecision key={latest.id} proofId={latest.id} version={latest.version} productName={item.product.name} /> : null}
                  {latest.status === "pending" || latest.status === "changes_requested" ? <Link className="btn btn-quiet w-full" href={`/design/${item.product.slug}?revise=${item.id}`}><PencilRuler />Edit the artwork myself</Link> : null}
                  <div><h3 className="mb-3 text-lg">Proof history</h3><ProofLog events={events.filter((e) => own.some((p) => p.id === e.proof_id))} proofs={own} /></div>
                </div>
              </div>) : <p className="mt-4 border-t border-line pt-4 text-soft">{paid ? "We're preparing your proof. We'll email you when it's ready." : "Your proof is made as soon as the order is paid."}</p>}
          </section>);
      })}
      <section className="grid gap-4 sm:grid-cols-2"><div className="panel"><h2 className="mb-2 flex items-center gap-2 text-xl"><Truck className="size-5 text-accent" />Delivery</h2><address className="not-italic leading-relaxed">{order.contact.name}<br />{order.address.line1}<br />{order.address.line2 ? <>{order.address.line2}<br /></> : null}{[order.address.city, order.address.state, order.address.postcode].filter(Boolean).join(", ")}<br />{order.address.country}</address></div>
        <dl className="panel space-y-2"><div className="flex justify-between"><dt>Before tax</dt><dd className="tabular-nums">{formatMoney(order.net_pence)}</dd></div>{taxLines(items.map((i) => ({ rate: Number(i.gst_rate), tax: i.vat_pence })), order.address.state).map((t) => <div key={t.label} className="flex justify-between"><dt>{t.label}</dt><dd className="tabular-nums">{formatMoney(t.paise)}</dd></div>)}<div className="flex justify-between border-t border-line pt-2 text-lg font-bold"><dt>{paid ? "Paid" : "To pay"}</dt><dd className="tabular-nums">{formatMoney(order.gross_pence)}</dd></div></dl></section>
    </div>
  );
}

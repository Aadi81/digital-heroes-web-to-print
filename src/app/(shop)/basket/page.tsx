import { ArrowRight, LockKeyhole, Package, ShoppingBag } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { Art } from "@/components/art";
import { BasketControls } from "@/components/basket-row";
import { PageTitle } from "@/components/page-title";
import { formatMoney } from "@/lib/pricing";
import { getBasket } from "@/server/services/basket";
import { getSession } from "@/server/auth";

export const metadata: Metadata = { title: "Basket" };

export default async function Basket() {
  const session = await getSession();
  const basket = session ? await getBasket(session) : null;
  if (!basket?.lines.length) return (
    <div className="wrap pt-12"><PageTitle icon={<ShoppingBag />} title="Your basket is empty">{session ? "Pick a product, or start from a design you saved." : "Pick a product to start. You can log in when you're ready to save."}</PageTitle>
      <div className="flex flex-wrap gap-3"><Link className="btn btn-primary" href="/products"><Package />Choose a product</Link><Link className="btn btn-quiet" href={session ? "/account/designs" : "/login?next=/basket"}>{session ? "Open my designs" : "Log in"}</Link></div></div>);
  return (
    <div className="wrap pt-10">
      <PageTitle icon={<ShoppingBag />} title="Basket" />
      <div className="grid gap-5 lg:grid-cols-[1fr_22rem] lg:items-start">
        <ul className="space-y-4">
          {basket.lines.map((l) => (
            <li key={l.id} className="panel grid grid-cols-[5.5rem_1fr] gap-4 sm:grid-cols-[9rem_1fr_auto] sm:gap-6">
              <Art product={l.product} config={l.design.config} doc={l.design.doc} row={l.design.rows[0]} hrefs={l.urls} className="aspect-square w-full" />
              <div className="min-w-0"><h2 className="text-xl">{l.design.name}</h2><p className="mb-3 mt-1 text-sm text-soft">{l.product.name}, {l.design.config.w} × {l.design.config.h} mm{l.design.rows.length ? `, ${l.design.rows.length} CSV rows` : ""}. <Link className="link" href={`/design/${l.product.slug}?design=${l.design.id}&qty=${l.quantity}`}>Edit</Link></p>
                <BasketControls key={l.quantity} id={l.id} quantity={l.quantity} step={l.design.rows.length || 1} name={l.design.name} />
                {l.problem ? <p role="alert" className="mt-2 text-sm font-semibold text-bad">{l.problem}</p> : null}</div>
              <p className="col-start-2 font-bold tabular-nums sm:col-start-3 sm:text-right">{formatMoney(l.quote.grossPence)}{l.quote.discountPct ? <span className="block text-sm font-normal text-good">{l.quote.discountPct}% volume discount</span> : null}</p>
            </li>))}
        </ul>
        <div className="panel lg:sticky lg:top-24">
          <dl className="space-y-2 text-sm"><div className="flex justify-between"><dt>Before tax</dt><dd className="tabular-nums">{formatMoney(basket.net)}</dd></div>{basket.taxes.map((t) => <div key={t.label} className="flex justify-between"><dt>{t.label}</dt><dd className="tabular-nums">{formatMoney(t.paise)}</dd></div>)}<div className="flex justify-between"><dt>Delivery in India</dt><dd>Included</dd></div></dl>
          <p className="mt-4 flex items-end justify-between border-t border-line pt-4 font-bold">Total <span className="font-display text-3xl font-extrabold tabular-nums">{formatMoney(basket.gross)}</span></p>
          {basket.blocked ? <p className="mt-4 text-sm font-semibold text-bad">Fix the lines marked in red to continue.</p> : <Link className="btn btn-primary mt-5 w-full" href="/checkout"><LockKeyhole />Go to checkout<ArrowRight className="go" /></Link>}
        </div>
      </div>
    </div>
  );
}

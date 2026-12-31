import { LockKeyhole } from "lucide-react";
import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { CheckoutForm } from "@/components/checkout-form";
import { formatMoney } from "@/lib/pricing";
import { PageTitle } from "@/components/page-title";
import { requirePage } from "@/server/auth";
import { getBasket } from "@/server/services/basket";

export const metadata: Metadata = { title: "Checkout" };

export default async function Checkout() {
  const session = await requirePage("/checkout");
  const [basket, account] = await Promise.all([getBasket(session), session.db.from("accounts").select("address, vat_number").eq("id", session.accountId).single()]);
  if (!basket.lines.length || basket.blocked) redirect("/basket");
  return (
    <div className="wrap max-w-6xl pt-10"><PageTitle icon={<LockKeyhole />} title="Checkout" />
      <div className="grid gap-5 lg:grid-cols-[1fr_21rem] lg:items-start">
        <CheckoutForm total={formatMoney(basket.gross)} defaults={{ name: session.name, email: session.email, phone: session.phone, vatNumber: account.data?.vat_number ?? "", address: account.data?.address ?? {} }} />
        <aside className="panel order-first lg:order-none lg:sticky lg:top-24"><h2 className="text-2xl">Order</h2>
          <ul className="mt-3 divide-y divide-line">{basket.lines.map((l) => <li key={l.id} className="flex justify-between gap-4 py-3"><span><strong className="block">{l.design.name}</strong><span className="text-sm text-soft">{l.quantity.toLocaleString("en-IN")} {l.product.name.toLowerCase()}</span></span><span className="tabular-nums">{formatMoney(l.quote.grossPence)}</span></li>)}</ul>
          <dl className="space-y-1.5 border-t border-line pt-3 text-sm"><div className="flex justify-between"><dt>Before tax</dt><dd className="tabular-nums">{formatMoney(basket.net)}</dd></div>{basket.taxes.map((t) => <div key={t.label} className="flex justify-between"><dt>{t.label}</dt><dd className="tabular-nums">{formatMoney(t.paise)}</dd></div>)}<div className="flex justify-between pt-1 text-lg font-bold"><dt>Total</dt><dd className="tabular-nums">{formatMoney(basket.gross)}</dd></div></dl>
        </aside>
      </div>
    </div>
  );
}

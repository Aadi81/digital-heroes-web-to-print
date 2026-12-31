import { CreditCard } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { ActionButton } from "@/components/ui";
import { formatMoney } from "@/lib/pricing";
import { requirePage } from "@/server/auth";
import { env } from "@/server/env";
import { HttpError } from "@/server/http";
import { loadOrder } from "@/server/services/orders";

export const metadata: Metadata = { title: "Test payment" };

export default async function TestPayment({ params }: PageProps<"/pay/test/[orderNo]">) {
  const { orderNo } = await params;
  const session = await requirePage(`/pay/test/${orderNo}`);
  if (!env.testPayments) notFound();
  const { order } = await loadOrder(session, orderNo).catch((e) => { if (e instanceof HttpError) notFound(); throw e; });
  if (order.payment_status === "paid") redirect(`/account/orders/${order.order_no}`);
  return (
    <div className="wrap max-w-lg pt-12"><div className="panel">
      <p className="mb-5 rounded-md bg-warn/10 px-3 py-2 font-bold text-warn">Test payment. No card is needed and no money moves.</p>
      <h1 className="text-3xl">Pay for {order.order_no}</h1><p className="my-5 font-display text-5xl font-extrabold tabular-nums">{formatMoney(order.gross_pence)}</p>
      <ActionButton path="/api/payments/test" body={{ orderId: order.id }} className="btn btn-primary w-full" busy="Confirming and making your proof…"><CreditCard />Pay with a test payment</ActionButton>
      <Link href={`/account/orders/${order.order_no}?payment=cancelled`} className="btn btn-quiet mt-3 w-full">Cancel</Link>
      <p className="mt-5 text-sm text-soft">This page is replaced by Stripe Checkout as soon as a Stripe key is added.</p>
    </div></div>
  );
}

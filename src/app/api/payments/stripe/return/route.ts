import { NextResponse } from "next/server";
import { env } from "@/server/env";
import { route } from "@/server/http";
import { settleStripeSession, stripe } from "@/server/services/payments";
import { adminClient } from "@/server/supabase";

export const maxDuration = 300;

/** Confirms the payment with Stripe when the customer returns, in case the webhook is slower. */
export const GET = route(async (request) => {
  const url = new URL(request.url), id = url.searchParams.get("session_id") ?? "";
  if (!env.stripeSecretKey || !id.startsWith("cs_")) return NextResponse.redirect(new URL("/account", url));
  const session = await stripe().checkout.sessions.retrieve(id);
  const paid = await settleStripeSession(session);
  const { data: order } = await adminClient().from("orders").select("order_no").eq("id", session.metadata?.order_id ?? "").maybeSingle();
  return NextResponse.redirect(new URL(order ? `/account/orders/${order.order_no}?payment=${paid ? "done" : "pending"}` : "/account", url));
});

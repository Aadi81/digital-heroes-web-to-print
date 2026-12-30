import type Stripe from "stripe";
import { env } from "@/server/env";
import { settleStripeSession, stripe } from "@/server/services/payments";

export const maxDuration = 300;

/** Stripe's own confirmation. The signature proves the message is genuine. */
export async function POST(request: Request) {
  if (!env.stripeSecretKey || !env.stripeWebhookSecret) return new Response("Stripe is not configured", { status: 503 });
  let event: Stripe.Event;
  try { event = stripe().webhooks.constructEvent(await request.text(), request.headers.get("stripe-signature") ?? "", env.stripeWebhookSecret); }
  catch { return new Response("Invalid signature", { status: 400 }); }
  try {
    if (event.type === "checkout.session.completed" || event.type === "checkout.session.async_payment_succeeded") await settleStripeSession(event.data.object);
    return Response.json({ received: true });
  } catch (error) {
    console.error("[stripe] webhook failed", event.id, error);
    return new Response("Retry later", { status: 500 }); // Stripe retries, and confirmPayment is idempotent
  }
}

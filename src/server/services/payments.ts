import "server-only";
import Stripe from "stripe";
import { env } from "../env";
import { HttpError } from "../http";
import { confirmPayment, type Order } from "./orders";
import type { OrderItem } from "./proofs";

let client: Stripe | null = null;
export const stripe = () => (client ??= new Stripe(env.stripeSecretKey));

/**
 * Where to send the customer to pay. Card details are only ever entered on Stripe's own page.
 * Every payment is a single charge for one order: there is no subscription anywhere.
 */
export async function paymentUrl(order: Order, items: OrderItem[], origin: string): Promise<string> {
  if (order.payment_status !== "unpaid") throw new HttpError(409, "This order is already paid.");
  if (env.stripeSecretKey) {
    const session = await stripe().checkout.sessions.create({
      mode: "payment", client_reference_id: order.id, metadata: { order_id: order.id }, customer_email: order.contact.email,
      payment_intent_data: { description: `Sixfold ${order.order_no}`, metadata: { order_id: order.id } },
      // Line totals are sent as they are, so Stripe can't round differently from our invoice.
      line_items: items.map((i) => ({ quantity: 1, price_data: { currency: order.currency.toLowerCase(), unit_amount: i.gross_pence, product_data: { name: `${i.product.name} × ${i.quantity}`, description: `${i.name}, ${i.config.w} × ${i.config.h} mm, GST included` } } })),
      success_url: `${origin}/api/payments/stripe/return?session_id={CHECKOUT_SESSION_ID}`, cancel_url: `${origin}/account/orders/${order.order_no}?payment=cancelled`,
    });
    if (!session.url) throw new Error("Stripe returned no checkout URL");
    return session.url;
  }
  if (env.testPayments) return `${origin}/pay/test/${order.order_no}`;
  throw new HttpError(503, "Payments aren't switched on yet. Your order is saved, so you can pay for it later from your account.");
}

export async function settleStripeSession(session: Stripe.Checkout.Session): Promise<boolean> {
  const orderId = session.metadata?.order_id;
  if (!orderId || session.payment_status !== "paid") return false;
  await confirmPayment(orderId, "stripe", session.id, session.amount_total ?? 0);
  return true;
}

import "server-only";
import { after } from "next/server";
import type { z } from "zod";
import type { Stage } from "@/lib/types";
import { configProblem, MAX_TOTAL, quote } from "@/lib/pricing";
import type { Session } from "../auth";
import { HttpError } from "../http";
import type { addressSchema } from "../schemas";
import { adminClient, must } from "../supabase";
import { getProduct } from "./catalogue";
import { checkArtwork, type DesignRow } from "./designs";
import { notify, notifyStudio } from "./email";
import { generatePrintFiles } from "./print-files";
import { decideProof, issueProof, SYSTEM, type Actor, type OrderItem, type Proof } from "./proofs";

export type Address = z.infer<typeof addressSchema>;
export interface Order {
  id: string; order_no: string; account_id: string; user_id: string; stage: Stage; payment_status: "unpaid" | "paid" | "refunded"; currency: string; vat_rate: number;
  net_pence: number; vat_pence: number; gross_pence: number; contact: { name: string; email: string; phone: string; vat_number?: string }; address: Address; notes: string;
  preapproved: boolean; reordered_from: string | null; created_at: string; paid_at: string | null; completed_at: string | null; archived_at: string | null;
}

/** Quantity rules shared by the basket and the order. With a CSV, every row is printed the same number of times. */
export function quantityProblem(rows: number, quantity: number): string | null {
  return rows && quantity % rows ? `With ${rows} CSV rows, the quantity must be a multiple of ${rows}.` : null;
}

export interface Line { design: Pick<DesignRow, "product_id" | "name" | "kind" | "config" | "doc" | "rows"> & { id: string | null }; quantity: number }

/** Prices every line from the live database and stores the order with full snapshots. */
export async function createOrder(session: Session, lines: Line[], details: { contact: Order["contact"]; address: Address; notes: string; preapproved: boolean; reorderedFrom?: string }): Promise<Order> {
  const items = await Promise.all(lines.map(async ({ design, quantity }) => {
    const product = await getProduct(design.product_id);
    const problem = configProblem(product, design.config, quantity) ?? quantityProblem(design.rows.length, quantity);
    if (problem) throw new HttpError(422, `${design.name}: ${problem}`);
    const checked = await checkArtwork(product, design.config, design.doc, design.rows, session.accountId);
    if (checked.blocked) throw new HttpError(422, `${design.name}: ${checked.checks.find((c) => c.level === "error")!.detail}`);
    const q = quote(product, design.config, quantity);
    return {
      product_id: product.id, division_slug: product.division_slug, design_id: design.id, name: design.name, kind: design.kind,
      product: { name: product.name, slug: product.slug, file_code: product.file_code, params: product.params, price: product.price },
      config: design.config, doc: design.doc, rows: checked.rows, quantity, unit_net_pence: q.unitNet, discount_pct: q.discountPct, setup_pence: q.setupPence,
      net_pence: q.netPence, vat_pence: q.vatPence, gross_pence: q.grossPence, gst_rate: q.gstRate, account_code: product.account_code,
      files_expected: 2 * Math.max(1, checked.rows.length),
    };
  }));
  const sum = (key: "net_pence" | "vat_pence" | "gross_pence") => items.reduce((n, i) => n + i[key], 0);
  const net = sum("net_pence"), tax = sum("vat_pence");
  if (net + tax > MAX_TOTAL) throw new HttpError(422, "Orders above ₹1 crore need a quote from the studio.");
  return must(await adminClient().rpc("place_order", {
    p_actor_name: session.name, p_items: items,
    p_order: { account_id: session.accountId, user_id: session.userId, vat_rate: net ? +(tax / net).toFixed(4) : 0, net_pence: net, vat_pence: tax, gross_pence: net + tax,
      contact: details.contact, address: details.address, notes: details.notes, preapproved: details.preapproved, reordered_from: details.reorderedFrom ?? null },
  })) as Order;
}

export async function checkoutCart(session: Session, input: { name: string; phone: string; vatNumber: string; address: Address; notes: string; approveNow: boolean }): Promise<Order> {
  const cart = must(await session.db.from("cart_items").select("id, quantity, design:designs(*)").eq("user_id", session.userId).order("created_at")) as unknown as { id: string; quantity: number; design: DesignRow }[];
  if (!cart.length) throw new HttpError(409, "Your basket is empty.");
  const order = await createOrder(session, cart.map((c) => ({ design: c.design, quantity: c.quantity })), {
    contact: { name: input.name, email: session.email, phone: input.phone, vat_number: input.vatNumber }, address: input.address, notes: input.notes, preapproved: input.approveNow,
  });
  const db = adminClient();
  await db.from("cart_items").delete().in("id", cart.map((c) => c.id));
  // Remember the details for next time.
  await db.from("accounts").update({ address: input.address, vat_number: input.vatNumber }).eq("id", session.accountId);
  return order;
}

/** One click: the approved artwork of a past order, at today's prices, straight to payment. */
export async function reorder(session: Session, orderId: string): Promise<Order> {
  const past = await loadOrder(session, orderId);
  const lines = past.items.map((item): Line => {
    const approved = past.proofs.find((p) => p.order_item_id === item.id && p.status === "approved");
    if (!approved) throw new HttpError(409, "You can reorder once every proof on this order has been approved.");
    return { quantity: item.quantity, design: { id: item.design_id, product_id: item.product_id, name: item.name, kind: approved.kind, config: approved.config, doc: approved.doc, rows: approved.rows } };
  });
  return createOrder(session, lines, { contact: past.order.contact, address: past.order.address, notes: `Repeat of ${past.order.order_no}`, preapproved: true, reorderedFrom: past.order.id });
}

export interface OrderBundle { order: Order; items: OrderItem[]; proofs: Proof[] }

/** Loads through the session's own database access, so nobody can open someone else's order. */
export async function loadOrder(session: Session, idOrNumber: string): Promise<OrderBundle> {
  const column = /^SF-\d+$/.test(idOrNumber) ? "order_no" : "id";
  const { data: order } = await session.db.from("orders").select("*").eq(column, idOrNumber).maybeSingle();
  if (!order) throw new HttpError(404, "We couldn't find that order.");
  const [items, proofs] = await Promise.all([
    session.db.from("order_items").select("*").eq("order_id", order.id).order("line_no"),
    session.db.from("proofs").select("*").eq("order_id", order.id).order("version", { ascending: false }),
  ]);
  return { order: { ...order, vat_rate: Number(order.vat_rate) }, items: must(items) as OrderItem[], proofs: must(proofs) as Proof[] };
}

/** Called by every payment route. Only the first confirmation does the work, so retries are safe. */
export async function confirmPayment(orderId: string, provider: string, reference: string, amount: number) {
  const db = adminClient();
  const first = await db.rpc("mark_order_paid", { p_order: orderId, p_provider: provider, p_ref: reference, p_amount: amount });
  if (first.error) throw new Error(first.error.message);
  if (!first.data) return;
  const order = must(await db.from("orders").select("*").eq("id", orderId).single()) as Order;
  await notify({
    to: order.contact.email, orderId, kind: "order_confirmed", subject: `Order ${order.order_no} is confirmed`,
    lines: [`Hello ${order.contact.name},`, "Thank you, your payment has arrived.", order.preapproved ? "You already approved the artwork, so it goes straight to our print queue." : "Next, check your proof. We print only after you approve it."],
    action: { label: "View your order", path: `/account/orders/${order.order_no}` },
  });
  await issueFirstProofs(order);
}

/** Issues proof v1 for every line that has none. Safe to repeat if an earlier attempt was interrupted. */
export async function issueFirstProofs(order: Order) {
  const db = adminClient();
  const items = must(await db.from("order_items").select("*").eq("order_id", order.id).order("line_no")) as OrderItem[];
  const existing = must(await db.from("proofs").select("order_item_id").eq("order_id", order.id));
  const customer: Actor = { id: order.user_id, name: order.contact.name };
  for (const item of items.filter((i) => !existing.some((p) => p.order_item_id === i.id))) {
    try {
      const proof = await issueProof(order, item, SYSTEM, undefined, order.preapproved);
      if (order.preapproved) await decideProof(proof.id, customer, true, order.reordered_from ? "Approved artwork from an earlier order" : "Approved at checkout", order);
    } catch (error) {
      console.error(`[orders] ${order.order_no} line ${item.line_no}: first proof failed`, error);
      await notifyStudio({ orderId: order.id, kind: "attention", subject: `${order.order_no}: line ${item.line_no} needs a proof`, lines: ["The automatic proof failed. Open the job and issue it by hand."], action: { label: "Open the job", path: `/admin/jobs/${order.order_no}` } });
    }
  }
  if (order.preapproved) generateInBackground(order.id);
}

/** Runs after the response is sent, so approving a 500-row job feels instant. */
export function generateInBackground(orderId: string) {
  after(() => generatePrintFiles(orderId).catch((error) => console.error("[print] generation failed", error)));
}

/** Manual moves staff may make. Proof is reached only by issuing a proof. */
export const NEXT_STAGE: Partial<Record<Stage, Stage>> = { order: "artwork", proof: "production", production: "completed" };

export async function advance(order: Order, actor: Actor) {
  const next = NEXT_STAGE[order.stage];
  if (!next) throw new HttpError(409, order.stage === "artwork" ? "Issue a new proof to move this job on." : "This job can't move any further by hand.");
  const db = adminClient();
  // Matching on the current stage stops two people from advancing the same job twice.
  const moved = must(await db.from("orders").update({ stage: next, ...(next === "completed" ? { completed_at: new Date().toISOString() } : {}) }).eq("id", order.id).eq("stage", order.stage).select("id"));
  if (!moved[0]) throw new HttpError(409, "Someone else just moved this job. Refresh to see where it is.");
  await db.from("order_events").insert({ order_id: order.id, actor_id: actor.id, actor_name: actor.name, stage: next, message: `Moved to ${next}` });
  const mail = { to: order.contact.email, orderId: order.id, action: { label: "View your order", path: `/account/orders/${order.order_no}` } };
  if (next === "production") await notify({ ...mail, kind: "in_production", subject: `${order.order_no} is being printed`, lines: [`Hello ${order.contact.name},`, "Your order is on the press."] });
  if (next === "completed") await notify({ ...mail, kind: "completed", subject: `${order.order_no} is finished`, lines: [`Hello ${order.contact.name},`, "Your order is finished and on its way to you.", "Need more? You can reorder it in one click from your account."] });
}

import "server-only";
import type { DesignDoc, Product, VarRow } from "@/lib/types";
import { defaultConfig } from "@/lib/pricing";
import { placeTemplate, printArea } from "@/lib/print/geometry";
import type { Session } from "../auth";
import { HttpError } from "../http";
import { adminClient, must } from "../supabase";
import { getAllProducts } from "./catalogue";
import { saveDesign } from "./designs";
import { withoutSending } from "./email";
import { advance, confirmPayment, createOrder, type Order } from "./orders";
import { generatePrintFiles } from "./print-files";
import { decideProof, issueProof, type OrderItem, type Proof } from "./proofs";

export interface SetupInput { adminEmail: string; adminPassword: string; customerEmail: string; customerPassword: string; samples: boolean }

export async function isSetUp(): Promise<boolean> {
  const { count, error } = await adminClient().from("profiles").select("id", { count: "exact", head: true }).eq("role", "admin");
  if (error) throw new Error(error.message || "The database tables are missing");
  return (count ?? 0) > 0;
}

async function account(email: string, password: string, name: string): Promise<Session> {
  const db = adminClient();
  const { data, error } = await db.auth.admin.createUser({ email, password, email_confirm: true, user_metadata: { full_name: name } });
  if (error || !data.user) throw new HttpError(409, `${email}: ${error?.message ?? "could not be created"}`);
  const member = must(await db.from("account_members").select("account_id").eq("user_id", data.user.id).single());
  return { userId: data.user.id, email, name, phone: "", role: "customer", accountId: member.account_id, db };
}

/** First run only: creates the administrator, the test customer and optional sample jobs through the real order flow. */
export async function runSetup(input: SetupInput) {
  if (await isSetUp()) throw new HttpError(409, "Setup has already been done.");
  // The administrator is created last, so a failed run can simply be repeated.
  const db = adminClient();
  const customer = await account(input.customerEmail, input.customerPassword, "Aarav Mehta");
  try {
    if (input.samples) await withoutSending(() => sampleOrders(customer));
    const admin = await account(input.adminEmail, input.adminPassword, "Studio Admin");
    must(await db.from("profiles").update({ role: "admin" }).eq("id", admin.userId).select("id"));
  } catch (error) {
    await db.from("orders").delete().eq("user_id", customer.userId);
    await db.auth.admin.deleteUser(customer.userId);
    throw error;
  }
}

const RUNNERS = ["Alex Moreno", "Priya Raghunathan", "Sam Okafor", "Mei Lin", "Christopher Featherstonehaugh", "Ana Souza", "Tomasz Kowalski", "Bo Li", "Fatima Al-Sayed", "Jo King", "Ravi Menon", "Ingrid Solberg"];

async function sampleOrders(customer: Session) {
  const db = adminClient(), products = await getAllProducts();
  const address = { line1: "12 Residency Road", line2: "", city: "Bengaluru", state: "Karnataka" as const, postcode: "560025", country: "India" };
  const contact = { name: customer.name, email: customer.email, phone: "" };
  await db.from("accounts").update({ address }).eq("id", customer.accountId);

  const design = (slug: string, template: string, name: string, rows: VarRow[] = [], edit: (d: DesignDoc) => DesignDoc = (d) => d) => {
    const product = products.find((p) => p.slug === slug) as Product, config = defaultConfig(product);
    const doc = product.templates.find((t) => t.name === template)!.doc;
    let n = 0;
    return saveDesign(customer, { productId: product.id, name, config, rows, doc: edit({ ...doc, elements: placeTemplate(doc.elements, printArea(config, product.params), () => `s${n++}`) }) });
  };
  const place = async (d: Awaited<ReturnType<typeof design>>, quantity: number, preapproved: boolean, daysAgo: number, pay = true) => {
    const order = await createOrder(customer, [{ design: d, quantity }], { contact, address, notes: "Sample order", preapproved });
    if (pay) await confirmPayment(order.id, "test", `sample_${order.id}`, order.gross_pence);
    const at = new Date(Date.now() - daysAgo * 86_400_000).toISOString();
    must(await db.from("orders").update({ created_at: at, ...(pay ? { paid_at: at } : {}) }).eq("id", order.id).select("id"));
    return order;
  };
  const reload = async (id: string) => must(await db.from("orders").select("*").eq("id", id).single()) as Order;
  const staff = { id: null, name: "Studio Admin" };

  const stickers = await place(await design("die-cut-stickers", "Club badge", "Pedal Club helmet stickers"), 250, true, 23);
  await generatePrintFiles(stickers.id);
  await advance(await reload(stickers.id), staff); await advance(await reload(stickers.id), staff);

  const stamp = await place(await design("self-inking-stamps", "Address", "Pottery address stamp"), 2, true, 9);
  await generatePrintFiles(stamp.id); await advance(await reload(stamp.id), staff);

  const rows = RUNNERS.map((name, i) => ({ number: String(101 + i), name }));
  const bibs = await place(await design("race-bibs", "City 10K", "Harbour City 10K bibs", rows), rows.length, true, 3);
  await generatePrintFiles(bibs.id);

  // A job with history: v1, a change request, then v2 waiting for approval.
  const label = await place(await design("custom-labels", "Hot sauce", "Scotch Bonnet labels"), 500, false, 2);
  const item = must(await db.from("order_items").select("*").eq("order_id", label.id).single()) as OrderItem;
  const v1 = must(await db.from("proofs").select("*").eq("order_id", label.id).single()) as Proof;
  await decideProof(v1.id, { id: customer.userId, name: customer.name }, false, "Could the background be a darker green?", await reload(label.id));
  await issueProof(await reload(label.id), item, staff, { doc: { ...item.doc, background: { ...item.doc.background, a: "#0B4F33" } }, rows: [], note: "Background changed to dark green." });

  await place(await design("engraved-trophies", "Thank you", "Volunteer award"), 1, false, 1);
  await place(await design("mtb-number-boards", "Enduro", "Enduro test boards", rows.slice(0, 6)), 6, false, 0, false);
}

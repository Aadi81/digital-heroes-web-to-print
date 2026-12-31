import "server-only";
import { readFile } from "node:fs/promises";
import path from "node:path";
import fontkit from "@pdf-lib/fontkit";
import { PDFDocument, rgb } from "pdf-lib";
import { formatMoney } from "@/lib/pricing";
import { SELLER_STATE, taxLines } from "@/lib/gst";
import type { Order } from "./orders";
import type { OrderItem } from "./proofs";

/** GST invoice for a paid order, or a pro-forma before payment. */
export async function invoicePdf(order: Order, items: OrderItem[]): Promise<Uint8Array> {
  const pdf = await PDFDocument.create();
  pdf.registerFontkit(fontkit);
  const load = async (file: string) => pdf.embedFont(await readFile(path.join(process.cwd(), "public/fonts/print", file)), { subset: true });
  const [regular, bold] = await Promise.all([load("Poppins-Regular.ttf"), load("Poppins-SemiBold.ttf")]);
  const ink = rgb(0.08, 0.09, 0.1), soft = rgb(0.36, 0.38, 0.42);
  let page = pdf.addPage([595, 842]), y = 780;
  const say = (text: string, x: number, size = 9.5, font = regular, color = ink) => page.drawText(text, { x, y, size, font, color });
  const right = (text: string, x: number, size = 9.5, font = regular) => page.drawText(text, { x: x - font.widthOfTextAtSize(text, size), y, size, font, color: ink });
  const clip = (text: string, width: number, size = 9.5) => { let t = text; while (t.length > 1 && regular.widthOfTextAtSize(t, size) > width) t = t.slice(0, -2) + "…"; return t; };
  const paid = order.payment_status === "paid";

  say("Sixfold Print Works", 48, 16, bold); right(paid ? "Tax invoice" : "Pro-forma", 547, 16, bold);
  y -= 18; say("Sample business for the Digital Heroes assignment", 48, 8.5, regular, soft); right(order.order_no, 547);
  y -= 14; right(new Date(order.paid_at ?? order.created_at).toLocaleDateString("en-IN", { day: "numeric", month: "long", year: "numeric" }), 547);
  y -= 34; say("Billed to", 48, 8.5, regular, soft);
  for (const line of [order.contact.name, order.address.line1, order.address.line2, [order.address.city, order.address.state, order.address.postcode].filter(Boolean).join(", "), order.address.country, order.contact.vat_number ? `GSTIN ${order.contact.vat_number}` : "", order.address.state ? `Place of supply: ${order.address.state}` : ""].filter(Boolean)) { y -= 14; say(clip(line!, 400), 48); }

  const rule = (weight = 0.6) => page.drawLine({ start: { x: 48, y }, end: { x: 547, y }, thickness: weight, color: ink });
  y -= 36; say("Item", 48, 8.5, regular, soft); right("Qty", 345, 8.5); right("GST", 385, 8.5); right("Taxable value", 465, 8.5); right("Total", 547, 8.5);
  y -= 8; rule();
  for (const i of items) {
    if (y < 210) { page = pdf.addPage([595, 842]); y = 780; }
    y -= 20; say(clip(`${i.product.name}: ${i.name}`, 250), 48, 9.5, bold); right(i.quantity.toLocaleString("en-IN"), 345); right(`${Number(i.gst_rate)}%`, 385); right(formatMoney(i.net_pence), 465); right(formatMoney(i.gross_pence), 547);
    y -= 13; say(`${i.config.w} × ${i.config.h} mm${Number(i.discount_pct) > 0 ? `, ${Number(i.discount_pct)}% volume discount` : ""}${i.setup_pence ? `, includes ${formatMoney(i.setup_pence)} set-up` : ""}`, 48, 8.5, regular, soft);
    y -= 10; rule(0.2);
  }
  y -= 26; right("Taxable value", 455); right(formatMoney(order.net_pence), 547);
  for (const t of taxLines(items.map((i) => ({ rate: Number(i.gst_rate), tax: i.vat_pence })), order.address.state)) { y -= 16; right(t.label, 455); right(formatMoney(t.paise), 547); }
  y -= 22; right(paid ? "Paid" : "To pay", 455, 12, bold); right(formatMoney(order.gross_pence), 547, 12, bold);
  y -= 40; say(`Amounts in Indian rupees. Prices include GST. Supplied from ${SELLER_STATE}.`, 48, 8.5, regular, soft);
  pdf.setTitle(`${order.order_no} invoice`);
  return pdf.save();
}

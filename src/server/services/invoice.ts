import "server-only";
import { readFile } from "node:fs/promises";
import path from "node:path";
import fontkit from "@pdf-lib/fontkit";
import { PDFDocument, rgb } from "pdf-lib";
import { formatPence } from "@/lib/pricing";
import type { Order } from "./orders";
import type { OrderItem } from "./proofs";

/** VAT invoice for a paid order, or a pro-forma before payment. */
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

  say("Sixfold Print Works", 48, 16, bold); right(paid ? "Invoice" : "Pro-forma", 547, 16, bold);
  y -= 18; say("Sample business for the Digital Heroes assignment", 48, 8.5, regular, soft); right(order.order_no, 547);
  y -= 14; right(new Date(order.paid_at ?? order.created_at).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" }), 547);
  y -= 34; say("Billed to", 48, 8.5, regular, soft);
  for (const line of [order.contact.name, order.address.line1, order.address.line2, `${order.address.city} ${order.address.postcode}`, order.address.country, order.contact.vat_number ? `VAT ${order.contact.vat_number}` : ""].filter(Boolean)) { y -= 14; say(clip(line!, 400), 48); }

  const rule = (weight = 0.6) => page.drawLine({ start: { x: 48, y }, end: { x: 547, y }, thickness: weight, color: ink });
  y -= 36; say("Item", 48, 8.5, regular, soft); right("Qty", 370, 8.5); right("Net", 455, 8.5); right("Total inc VAT", 547, 8.5);
  y -= 8; rule();
  for (const i of items) {
    if (y < 150) { page = pdf.addPage([595, 842]); y = 780; }
    y -= 20; say(clip(`${i.product.name}: ${i.name}`, 270), 48, 9.5, bold); right(i.quantity.toLocaleString("en-GB"), 370); right(formatPence(i.net_pence), 455); right(formatPence(i.gross_pence), 547);
    y -= 13; say(`${i.config.w} × ${i.config.h} mm${Number(i.discount_pct) > 0 ? `, ${Number(i.discount_pct)}% volume discount` : ""}${i.setup_pence ? `, includes ${formatPence(i.setup_pence)} set-up` : ""}`, 48, 8.5, regular, soft);
    y -= 10; rule(0.2);
  }
  y -= 26; right("Net", 455); right(formatPence(order.net_pence), 547);
  y -= 16; right(`VAT at ${(order.vat_rate * 100).toFixed(0)}%`, 455); right(formatPence(order.vat_pence), 547);
  y -= 22; right(paid ? "Paid" : "To pay", 455, 12, bold); right(formatPence(order.gross_pence), 547, 12, bold);
  pdf.setTitle(`${order.order_no} invoice`);
  return pdf.save();
}

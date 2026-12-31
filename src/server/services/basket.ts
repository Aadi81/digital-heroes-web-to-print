import "server-only";
import { configProblem, quote, type Quote } from "@/lib/pricing";
import { taxLines } from "@/lib/gst";
import { hasErrors } from "@/lib/print/preflight";
import type { Product } from "@/lib/types";
import type { Session } from "../auth";
import { assetPaths, signedUrls } from "../print/storage";
import { must } from "../supabase";
import { getAllProducts } from "./catalogue";
import type { DesignRow } from "./designs";
import { quantityProblem } from "./orders";

export interface BasketLine { id: string; quantity: number; design: DesignRow; product: Product; quote: Quote; problem: string | null; urls: Record<string, string> }

export async function getBasket(session: Session) {
  const [cart, products] = await Promise.all([
    session.db.from("cart_items").select("id, quantity, design:designs(*)").eq("user_id", session.userId).order("created_at"), getAllProducts()]);
  const lines = await Promise.all((must(cart) as unknown as { id: string; quantity: number; design: DesignRow }[]).flatMap(({ id, quantity, design }) => {
    const product = products.find((p) => p.id === design.product_id);
    if (!product) return [];
    return [(async (): Promise<BasketLine> => ({
      id, quantity, design, product, quote: quote(product, design.config, quantity), urls: await signedUrls("artwork", assetPaths(design.doc)),
      problem: !product.active ? "This product is no longer available." : hasErrors(design.checks) ? "The artwork needs fixing. Open it to see what's wrong." : configProblem(product, design.config, quantity) ?? quantityProblem(design.rows.length, quantity),
    }))()];
  }));
  const sum = (k: "netPence" | "vatPence" | "grossPence") => lines.reduce((n, l) => n + l.quote[k], 0);
  return { lines, net: sum("netPence"), vat: sum("vatPence"), taxes: taxLines(lines.map((l) => ({ rate: l.quote.gstRate, tax: l.quote.vatPence }))), gross: sum("grossPence"), blocked: lines.some((l) => l.problem) };
}

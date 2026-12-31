import "server-only";
import { revalidateTag, unstable_cache } from "next/cache";
import type { Division, GalleryItem, Product } from "@/lib/types";
import { HttpError } from "../http";
import { adminClient, must, publicClient } from "../supabase";

const TAG = "catalogue";
const SELECT = "id, slug, division_slug, name, file_code, blurb, params, active, sort, account_code, gst_rate, price:price_rules(*), tiers:volume_tiers(min_qty, discount_pct), templates(id, name, doc, active, sort)";

/** PostgREST returns numerics as strings or numbers depending on type; prices must be numbers. */
function shape(row: Record<string, unknown>): Product {
  const p = row as unknown as Product;
  const price = (Array.isArray(p.price) ? p.price[0] : p.price) ?? { setup_pence: 0, base_pence: 0, per_cm2_pence: 0, min_qty: 1, max_qty: 1 };
  return {
    ...p, gst_rate: Number(p.gst_rate),
    price: { setup_pence: price.setup_pence, base_pence: Number(price.base_pence), per_cm2_pence: Number(price.per_cm2_pence), min_qty: price.min_qty, max_qty: price.max_qty },
    tiers: p.tiers.map((t) => ({ min_qty: t.min_qty, discount_pct: Number(t.discount_pct) })).sort((a, b) => a.min_qty - b.min_qty),
    templates: [...p.templates].sort((a, b) => a.sort - b.sort),
  };
}

export interface Catalogue { divisions: Division[]; products: Product[]; gallery: GalleryItem[] }

/** The public catalogue, cached for five minutes and refreshed when staff edit it. */
export const getCatalogue = unstable_cache(async (): Promise<Catalogue> => {
  const db = publicClient();
  const [divisions, products, gallery] = await Promise.all([
    db.from("divisions").select("*").order("sort"),
    db.from("products").select(SELECT).order("sort"),
    db.from("gallery_items").select("id, product_id, title, caption, config, doc").order("sort"),
  ]);
  return { divisions: must(divisions) as Division[], products: must(products).map(shape), gallery: must(gallery) as GalleryItem[] };
}, ["catalogue-inr"], { tags: [TAG], revalidate: 300 });

export const refreshCatalogue = () => revalidateTag(TAG, { expire: 0 });

/** Fresh from the database: used whenever money or production depends on it. */
export async function getProduct(id: string, { includeInactive = false } = {}): Promise<Product> {
  const { data } = await adminClient().from("products").select(SELECT).eq("id", id).maybeSingle();
  if (!data || (!includeInactive && !data.active)) throw new HttpError(404, "That product is no longer available.");
  return shape(data);
}

export async function getAllProducts(): Promise<Product[]> {
  return must(await adminClient().from("products").select(SELECT).order("sort")).map(shape);
}

import { z } from "zod";
import { GST_RATES } from "@/lib/gst";
import { requireAdmin } from "@/server/auth";
import { body, HttpError, route } from "@/server/http";
import { docSchema } from "@/server/schemas";
import { getProduct, refreshCatalogue } from "@/server/services/catalogue";
import { adminClient, must } from "@/server/supabase";

const productSchema = z.object({
  name: z.string().trim().min(2).max(80), blurb: z.string().trim().max(200), active: z.boolean(), gst_rate: z.literal([...GST_RATES], "Choose a GST rate of 5, 12 or 18%"),
  size: z.object({ min_w: z.number().positive(), max_w: z.number().positive().max(1000), min_h: z.number().positive(), max_h: z.number().positive().max(1000) }),
  bleed_mm: z.number().min(0).max(20), safe_mm: z.number().min(0).max(40), dpi: z.number().int().min(72).max(2400),
  min_font_pt: z.number().min(3).max(100), max_font_pt: z.number().min(10).max(2000),
  price: z.object({ setup_pence: z.number().int().min(0), base_pence: z.number().min(0), per_cm2_pence: z.number().min(0), min_qty: z.number().int().min(1) }),
  tiers: z.array(z.object({ min_qty: z.number().int().min(2), discount_pct: z.number().positive().lt(100) })).max(12),
  materials: z.array(z.object({ id: z.string(), factor: z.number().positive().max(20) })),
}).refine((p) => p.size.min_w <= p.size.max_w && p.size.min_h <= p.size.max_h, "The smallest size is larger than the largest size")
  .refine((p) => new Set(p.tiers.map((t) => t.min_qty)).size === p.tiers.length, "Two discounts start at the same quantity")
  .refine((p) => p.size.min_w > 2 * p.safe_mm && p.size.min_h > 2 * p.safe_mm, "The safe margin leaves no print area at the smallest size");

type Context = RouteContext<"/api/admin/products/[id]">;

export const PATCH = route(async (request, ctx: Context) => {
  await requireAdmin();
  const input = await body(request, productSchema);
  const product = await getProduct((await ctx.params).id, { includeInactive: true });
  const { name, blurb, active, gst_rate, size, price, tiers, materials, ...limits } = input;
  const db = adminClient();
  const params = { ...product.params, ...limits, size: { ...product.params.size, ...size },
    materials: product.params.materials.map((m) => ({ ...m, factor: materials.find((x) => x.id === m.id)?.factor ?? m.factor })) };
  must(await db.from("products").update({ name, blurb, active, gst_rate, params, updated_at: new Date().toISOString() }).eq("id", product.id).select("id"));
  must(await db.from("price_rules").update(price).eq("product_id", product.id).select("product_id"));
  if (tiers.length) must(await db.from("volume_tiers").upsert(tiers.map((t) => ({ ...t, product_id: product.id }))).select("min_qty"));
  let stale = db.from("volume_tiers").delete().eq("product_id", product.id);
  if (tiers.length) stale = stale.not("min_qty", "in", `(${tiers.map((t) => t.min_qty).join(",")})`);
  must(await stale.select("min_qty"));
  refreshCatalogue();
});

/** Copies a product as a hidden draft: the quick way to add to a division without new code. */
export const POST = route(async (request, ctx: Context) => {
  await requireAdmin();
  const input = await body(request, z.object({ name: z.string().trim().min(2, "Name the new product").max(80), fileCode: z.string().trim().regex(/^[A-Za-z0-9]{2,20}$/, "Use 2 to 20 letters and digits"), division: z.string().max(40) }));
  const source = await getProduct((await ctx.params).id, { includeInactive: true });
  const db = adminClient();
  const slug = input.name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
  if (!slug) throw new HttpError(400, "Use letters or digits in the name.");
  const { data, error } = await db.from("products").insert({ slug, name: input.name, file_code: input.fileCode, division_slug: input.division, blurb: source.blurb, params: source.params, active: false, sort: source.sort, account_code: source.account_code, gst_rate: source.gst_rate }).select("id").single();
  if (error?.code === "23505") throw new HttpError(409, "A product with that name already exists.");
  if (error) throw error;
  must(await db.from("price_rules").insert({ product_id: data.id, ...source.price }).select("product_id"));
  if (source.tiers.length) must(await db.from("volume_tiers").insert(source.tiers.map((t) => ({ ...t, product_id: data.id }))).select("min_qty"));
  if (source.templates.length) must(await db.from("templates").insert(source.templates.map((t) => ({ product_id: data.id, name: t.name, doc: t.doc, sort: t.sort }))).select("id"));
  refreshCatalogue();
  return { id: data.id };
});

/** Adds, hides, shows or removes a template. New templates come from a saved design. */
export const PUT = route(async (request, ctx: Context) => {
  await requireAdmin();
  const product = await getProduct((await ctx.params).id, { includeInactive: true });
  const input = await body(request, z.discriminatedUnion("action", [
    z.object({ action: z.literal("toggle"), templateId: z.uuid(), active: z.boolean() }),
    z.object({ action: z.literal("add"), name: z.string().trim().min(2, "Name the template").max(60), doc: docSchema }),
  ]));
  const db = adminClient();
  if (input.action === "toggle") must(await db.from("templates").update({ active: input.active }).eq("id", input.templateId).eq("product_id", product.id).select("id"));
  else {
    if (input.doc.upload || input.doc.elements.some((e) => e.type === "image")) throw new HttpError(422, "Templates are shared with every customer, so they can't contain uploaded files.");
    must(await db.from("templates").insert({ product_id: product.id, name: input.name, doc: input.doc, sort: product.templates.length }).select("id"));
  }
  refreshCatalogue();
});

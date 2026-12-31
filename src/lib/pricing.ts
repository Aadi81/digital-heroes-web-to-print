/**
 * Pricing engine. The same pure function drives the instant calculator in the browser
 * and the authoritative price on the server, so the two can never disagree.
 *
 *   unit  = (base + area x rate) x material factor + options
 *   net   = unit x quantity x (1 - volume discount) + setup
 *   gross = net + GST at the product's own rate
 *
 * Money is in paise. Database columns and fields keep their original *_pence and vat* names.
 */
import type { Config, PriceRule, Product, VolumeTier } from "./types";

export const CURRENCY = "INR";
/** Rs 1 crore. Larger totals need a person to look at them, and stay well inside the database's integer range. */
export const MAX_TOTAL = 1_00_00_000 * 100;

export interface Quote {
  quantity: number;
  gstRate: number;        // percent
  unitNet: number;        // paise before discount, may be fractional
  discountPct: number;
  discountPence: number;
  setupPence: number;
  netPence: number;
  vatPence: number;
  grossPence: number;
  unitGrossPence: number; // what one piece really costs, everything included
  nextTier: VolumeTier | null;
}

/** Enough to check a configuration. With tiers and a GST rate, the total is checked too. */
export type Configurable = Pick<Product, "params" | "price"> & Partial<Pick<Product, "tiers" | "gst_rate">>;
export type Priceable = Pick<Product, "params" | "price" | "tiers" | "gst_rate">;

export function discountFor(tiers: VolumeTier[], quantity: number): number {
  return tiers.reduce((best, t) => (quantity >= t.min_qty && t.discount_pct > best ? t.discount_pct : best), 0);
}

export function quote(product: Priceable, config: Config, quantity: number): Quote {
  const rule: PriceRule = product.price;
  const material = product.params.materials.find((m) => m.id === config.material) ?? product.params.materials[0];
  const optionPence = product.params.options.reduce((sum, group) => {
    const choice = group.choices.find((c) => c.id === config.options[group.id]) ?? group.choices[0];
    return sum + (choice?.add_pence ?? 0);
  }, 0);
  const areaCm2 = (config.w * config.h) / 100;
  const unitNet = (Number(rule.base_pence) + areaCm2 * Number(rule.per_cm2_pence)) * material.factor + optionPence;

  const discountPct = discountFor(product.tiers, quantity);
  const beforeDiscount = Math.round(unitNet * quantity);
  const goods = Math.round(unitNet * quantity * (1 - discountPct / 100));
  const netPence = goods + rule.setup_pence;
  const vatPence = Math.round((netPence * product.gst_rate) / 100);
  const nextTier = [...product.tiers].sort((a, b) => a.min_qty - b.min_qty).find((t) => t.min_qty > quantity) ?? null;

  return {
    quantity, gstRate: product.gst_rate, unitNet, discountPct, discountPence: beforeDiscount - goods, setupPence: rule.setup_pence,
    netPence, vatPence, grossPence: netPence + vatPence, unitGrossPence: (netPence + vatPence) / quantity, nextTier,
  };
}

const money = new Intl.NumberFormat("en-IN", { style: "currency", currency: CURRENCY });
export const formatMoney = (paise: number) => money.format(paise / 100);

/** First valid configuration for a product: its first preset, shape and material. */
export function defaultConfig(product: Pick<Product, "params">): Config {
  const { size, shapes, materials, options } = product.params;
  return {
    w: size.presets[0].w, h: size.presets[0].h, shape: shapes[0], material: materials[0].id,
    options: Object.fromEntries(options.map((g) => [g.id, g.choices[0].id])),
  };
}

/** A sensible first quantity: 100 for small print, one for items sold singly. */
export const defaultQuantity = (product: Pick<Product, "price">) => Math.max(product.price.min_qty, product.price.base_pence >= 20_000 ? 1 : 100);

/** Returns a human-readable problem, or null when the product can be made like this. */
export function configProblem(product: Configurable, config: Config, quantity?: number): string | null {
  const s = product.params.size;
  if (!(config.w >= s.min_w && config.w <= s.max_w)) return `Width must be between ${s.min_w} and ${s.max_w} mm.`;
  if (!(config.h >= s.min_h && config.h <= s.max_h)) return `Height must be between ${s.min_h} and ${s.max_h} mm.`;
  if (!product.params.shapes.includes(config.shape)) return "That shape isn't available for this product.";
  if (!product.params.materials.some((m) => m.id === config.material)) return "That material isn't available for this product.";
  for (const group of product.params.options) {
    const picked = config.options[group.id];
    if (picked !== undefined && !group.choices.some((c) => c.id === picked)) return `Choose a valid option for ${group.name.toLowerCase()}.`;
  }
  if (quantity !== undefined) {
    if (!Number.isInteger(quantity) || quantity < product.price.min_qty) return `The minimum quantity is ${product.price.min_qty}.`;
    if (quantity > product.price.max_qty) return `The maximum quantity is ${product.price.max_qty.toLocaleString("en-IN")}.`;
    const { tiers, gst_rate } = product;
    if (tiers && gst_rate !== undefined && quote({ ...product, tiers, gst_rate }, config, quantity).grossPence > MAX_TOTAL) return "Orders above ₹1 crore need a quote from the studio.";
  }
  return null;
}

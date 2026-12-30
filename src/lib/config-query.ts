import type { Config, Product, Shape } from "./types";
import { configProblem, defaultConfig, defaultQuantity } from "./pricing";

/** Carries a configuration between the calculator, product page and designer in the URL. */
export function toQuery(config: Config, quantity: number): string {
  const q = new URLSearchParams({ w: String(config.w), h: String(config.h), shape: config.shape, material: config.material, qty: String(quantity) });
  Object.entries(config.options).forEach(([k, v]) => q.set(`o_${k}`, v));
  return q.toString();
}

export type Query = Record<string, string | string[] | undefined>;
export function fromQuery(product: Pick<Product, "params" | "price">, query: Query): { config: Config; quantity: number } {
  const base = defaultConfig(product);
  const config: Config = {
    w: Number(query.w) || base.w, h: Number(query.h) || base.h, shape: (query.shape as Shape) || base.shape, material: String(query.material || base.material),
    options: Object.fromEntries(product.params.options.map((g) => [g.id, String(query[`o_${g.id}`] ?? base.options[g.id])])),
  };
  const quantity = Math.round(Number(query.qty)) || defaultQuantity(product);
  return { config: configProblem(product, config) ? base : config, quantity: Math.min(product.price.max_qty, Math.max(product.price.min_qty, quantity)) };
}

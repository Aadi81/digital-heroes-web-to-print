import Link from "next/link";
import { defaultConfig, defaultQuantity, formatPence, quote } from "@/lib/pricing";
import type { Product } from "@/lib/types";
import { Art } from "./art";

export function ProductCard({ product }: { product: Product }) {
  const config = defaultConfig(product), template = product.templates[0];
  const q = quote(product, config, defaultQuantity(product));
  return (
    <Link href={`/products/${product.slug}`} className="tile group flex flex-col overflow-hidden rounded-xl bg-sheet">
      <div className="grid aspect-[4/3] place-items-center p-6">{template ? <Art product={product} config={config} doc={template.doc} fractions className="tile-art size-full min-h-0" /> : null}</div>
      <div className="mt-auto border-t border-line p-4 sm:p-5"><h2 className="text-xl group-hover:text-accent-deep">{product.name}</h2><p className="mt-1 text-soft">{product.blurb}</p>
        <p className="mt-3 text-sm font-bold tabular-nums">{formatPence(q.unitGrossPence)} {q.quantity > 1 ? `each for ${q.quantity}` : "for one"}, {config.w} × {config.h} mm</p></div>
    </Link>
  );
}

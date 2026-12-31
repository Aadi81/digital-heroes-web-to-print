import { ArrowRight } from "lucide-react";
import Link from "next/link";
import { defaultConfig, defaultQuantity, formatMoney, quote } from "@/lib/pricing";
import type { Product } from "@/lib/types";
import { Art } from "./art";
import { DivisionIcon } from "./icons";

export function ProductCard({ product, index = 0 }: { product: Product; index?: number }) {
  const config = defaultConfig(product), template = product.templates[0];
  const q = quote(product, config, defaultQuantity(product));
  return (
    <Link href={`/products/${product.slug}`} data-reveal="" style={{ "--i": index } as React.CSSProperties} className="tile group flex flex-col overflow-hidden rounded-xl bg-sheet">
      <div className="grid aspect-[4/3] place-items-center p-7">{template ? <Art product={product} config={config} doc={template.doc} fractions className="tile-art size-full min-h-0" /> : null}</div>
      <div className="mt-auto border-t border-line p-4 sm:p-5">
        <div className="flex items-center gap-3"><span className="tile-icon grid size-10 shrink-0 place-items-center rounded-lg bg-paper"><DivisionIcon slug={product.division_slug} className="size-5" /></span><h2 className="text-xl">{product.name}</h2><ArrowRight className="go ml-auto size-5 shrink-0 text-accent" /></div>
        <p className="mt-2.5 text-soft">{product.blurb}</p>
        <p className="mt-3 tabular-nums"><strong className="font-display text-xl font-extrabold">{formatMoney(q.unitGrossPence)}</strong> <span className="text-sm text-soft">{q.quantity > 1 ? `each for ${q.quantity}` : "for one"}, {config.w} × {config.h} mm, GST included</span></p></div>
    </Link>
  );
}

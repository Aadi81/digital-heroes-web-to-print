"use client";

import { ArrowRight, PencilRuler } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { toQuery } from "@/lib/config-query";
import { configProblem, defaultConfig, defaultQuantity } from "@/lib/pricing";
import type { Config, Product } from "@/lib/types";
import { DivisionIcon } from "./icons";
import { ConfigFields, PriceBreakdown, QuantityField } from "./configurator";

/** Instant prices for the whole range. */
export function Calculator({ products }: { products: Product[] }) {
  const [state, setState] = useState<{ product: Product; config: Config; quantity: number }>(() => ({ product: products[0], config: defaultConfig(products[0]), quantity: defaultQuantity(products[0]) }));
  const { product, config, quantity } = state;
  return (
    <div className="panel">
      <div role="group" aria-label="Product" className="-mx-5 flex gap-2 overflow-x-auto px-5 pb-4 [scrollbar-width:none] sm:mx-0 sm:flex-wrap sm:px-0">
        {products.map((p) => <button key={p.id} type="button" className="chip shrink-0" aria-pressed={p.id === product.id}
          onClick={() => setState({ product: p, config: defaultConfig(p), quantity: defaultQuantity(p) })}><DivisionIcon slug={p.division_slug} />{p.name}</button>)}
      </div>
      <div className="grid gap-8 border-t border-line pt-5 lg:grid-cols-[1.2fr_1fr]">
        <ConfigFields key={product.id} product={product} config={config} onChange={(c) => setState({ ...state, config: c })} />
        <div className="space-y-6 lg:border-l lg:border-line lg:pl-8">
          <QuantityField product={product} quantity={quantity} onChange={(q) => setState({ ...state, quantity: q })} />
          <PriceBreakdown product={product} config={config} quantity={quantity} />
          {configProblem(product, config, quantity) ? null : <Link className="btn btn-primary w-full" href={`/design/${product.slug}?${toQuery(config, quantity)}`}><PencilRuler />Design this<ArrowRight className="go" /></Link>}
        </div>
      </div>
    </div>
  );
}

"use client";

import { FileUp, PencilRuler } from "lucide-react";
import Link from "next/link";
import { useEffect, useState, type ReactNode } from "react";
import { fromQuery, toQuery } from "@/lib/config-query";
import { configProblem } from "@/lib/pricing";
import { placeTemplate, printArea } from "@/lib/print/geometry";
import type { Config, Product } from "@/lib/types";
import { ConfigFields, PriceBreakdown, QuantityField } from "./configurator";
import { LiveArt } from "./live-art";
import { useFonts } from "./use-fonts";

/** Product page: configure on one side, watch the product change on the other. */
export function ProductConfig({ product, initial, fallback }: { product: Product; initial: { config: Config; quantity: number }; fallback: ReactNode }) {
  const [config, setConfig] = useState(initial.config);
  const [quantity, setQuantity] = useState(initial.quantity);
  const [template, setTemplate] = useState(0);
  const [lastValid, setLastValid] = useState(initial.config);
  const { fonts } = useFonts();
  // The page is prebuilt with the default size; a link can carry another one.
  useEffect(() => {
    if (!location.search) return;
    const linked = fromQuery(product, Object.fromEntries(new URLSearchParams(location.search)));
    setConfig(linked.config); setLastValid(linked.config); setQuantity(linked.quantity);
  }, [product]);
  const valid = !configProblem(product, config);
  const shown = valid ? config : lastValid;
  const chosen = product.templates[template];
  const place = (c: Config, i = template) => { let n = 0; const doc = product.templates[i].doc; return { ...doc, elements: placeTemplate(doc.elements, printArea(c, product.params), () => `t${n++}`) }; };
  const ready = valid && !configProblem(product, config, quantity);
  const query = toQuery(config, quantity);
  return (
    <div className="grid gap-6 lg:grid-cols-[1.1fr_1fr] lg:items-start">
      <div className="lg:sticky lg:top-24">
        <div className="mat grid h-[min(62vw,30rem)] place-items-center rounded-xl p-5 sm:p-8 lg:h-[30rem]">
          {fonts && chosen ? <LiveArt className="size-full min-h-0" params={product.params} config={shown} doc={place(shown)} fonts={fonts} title={`${product.name} preview, ${shown.w} by ${shown.h} millimetres`} /> : fallback}
        </div>
        {product.templates.length > 1 ? (
          <div className="mt-3 flex flex-wrap items-center gap-2" role="group" aria-label="Starting template">
            {product.templates.map((t, i) => <button key={t.id} type="button" className="chip" aria-pressed={i === template} onClick={() => setTemplate(i)}>{t.name}</button>)}
          </div>
        ) : null}
      </div>
      <div className="panel space-y-6">
        <ConfigFields product={product} config={config} onChange={(c) => { setConfig(c); if (!configProblem(product, c)) setLastValid(c); }} />
        <QuantityField product={product} quantity={quantity} onChange={setQuantity} />
        <div className="border-t border-line pt-5"><PriceBreakdown product={product} config={config} quantity={quantity} /></div>
        {ready ? (
          <div className="grid gap-2 sm:grid-cols-2">
            <Link className="btn btn-primary" href={`/design/${product.slug}?${query}${chosen ? `&template=${chosen.id}` : ""}`}><PencilRuler />Design it here</Link>
            <Link className="btn btn-quiet" href={`/design/${product.slug}?${query}&mode=upload`}><FileUp />Upload artwork</Link>
          </div>
        ) : null}
      </div>
    </div>
  );
}

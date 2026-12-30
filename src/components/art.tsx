import "server-only";
import { mockupSvg, SAMPLE_ROW } from "@/lib/print/mockup";
import { placeTemplate, printArea } from "@/lib/print/geometry";
import type { Config, DesignDoc, Product, VarRow } from "@/lib/types";
import { serverFonts } from "@/server/print/fonts";

let counter = 0;
export const nextUid = () => `s${(counter = (counter + 1) % 1e6)}`;

/** Server-rendered product mockup: no JavaScript reaches the browser. */
export async function Art({ product, config, doc, title, row = SAMPLE_ROW, fractions = false, hrefs, className = "" }: {
  product: Pick<Product, "params">; config: Config; doc: DesignDoc; title?: string; row?: VarRow; fractions?: boolean; hrefs?: Record<string, string>; className?: string;
}) {
  let n = 0;
  const placed = fractions ? { ...doc, elements: placeTemplate(doc.elements, printArea(config, product.params), () => `e${n++}`) } : doc;
  const svg = mockupSvg({ uid: nextUid(), doc: placed, config, params: product.params, fonts: await serverFonts(), row, title, href: (p) => hrefs?.[p] });
  return <div className={`art ${className}`} dangerouslySetInnerHTML={{ __html: svg }} />;
}

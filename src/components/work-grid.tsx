import { ArrowRight } from "lucide-react";
import Link from "next/link";
import type { GalleryItem, Product } from "@/lib/types";
import { Art } from "./art";

export function WorkGrid({ items, products }: { items: GalleryItem[]; products: Product[] }) {
  return (
    <ul className="grid grid-cols-1 gap-4 min-[480px]:grid-cols-2 lg:grid-cols-3">
      {items.map((g, i) => { const p = products.find((x) => x.id === g.product_id); return p ? (
        <li key={g.id} data-family={p.division_slug} data-reveal="" style={{ "--i": i % 3 } as React.CSSProperties} className="tile overflow-hidden rounded-xl bg-sheet">
          <div className="mat grid aspect-square place-items-center p-7"><Art product={p} config={g.config} doc={g.doc} fractions title={`${g.title}, ${p.name.toLowerCase()}`} className="tile-art size-full min-h-0" /></div>
          <div className="p-4"><h3 className="text-lg">{g.title}</h3><p className="mt-1 text-sm text-soft">{g.caption}</p><Link href={`/products/${p.slug}`} className="link mt-2 inline-flex items-center gap-1.5 py-1.5 text-sm">Make {p.name.toLowerCase()}<ArrowRight className="go size-4" /></Link></div>
        </li>) : null; })}
    </ul>
  );
}

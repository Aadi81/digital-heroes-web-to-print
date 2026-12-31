import { ArrowRight, Trash2 } from "lucide-react";
import Link from "next/link";
import { assetPaths, signedUrls } from "@/server/print/storage";
import { getAllProducts } from "@/server/services/catalogue";
import type { DesignRow } from "@/server/services/designs";
import { Art } from "./art";
import { Badge } from "./badges";
import { ActionButton } from "./ui";

/** Saved designs with their readiness score and configuration. */
export async function DesignGrid({ designs }: { designs: DesignRow[] }) {
  const products = await getAllProducts();
  const urls = await signedUrls("artwork", [...new Set(designs.flatMap((d) => assetPaths(d.doc)))]);
  return (
    <ul className="grid gap-4 min-[520px]:grid-cols-2 lg:grid-cols-3">{designs.map((d) => {
      const product = products.find((p) => p.id === d.product_id);
      if (!product) return null;
      const material = product.params.materials.find((m) => m.id === d.config.material)?.name;
      const ready = !d.checks.some((c) => c.level === "error");
      return (
        <li key={d.id} className="tile flex flex-col overflow-hidden rounded-xl bg-sheet">
          <div className="grid aspect-[4/3] place-items-center p-5"><Art product={product} config={d.config} doc={d.doc} row={d.rows[0]} hrefs={urls} title={d.name} className="tile-art size-full min-h-0" /></div>
          <div className="flex flex-1 flex-col border-t border-line p-4"><div className="flex items-start justify-between gap-3"><h3 className="text-lg">{d.name}</h3><Badge kind={!ready ? "warn" : "good"}>{d.score}/100</Badge></div>
            <p className="mb-4 mt-1 text-sm text-soft">{product.name}, {d.config.w} × {d.config.h} mm, {material?.toLowerCase()}{d.rows.length ? `, ${d.rows.length} CSV rows` : ""}. {d.approved_at ? "Approved." : ready ? "Ready to print." : "Needs a fix."}</p>
            <div className="mt-auto flex flex-wrap gap-2">{product.active ? <Link className="btn btn-quiet flex-1" href={`/design/${product.slug}?design=${d.id}`}>{ready ? "Open and order" : "Open"}<ArrowRight className="go" /></Link> : <span className="text-sm">No longer made</span>}<ActionButton path={`/api/designs/${d.id}`} method="DELETE" className="inline-flex min-h-11 items-center gap-1.5 px-2 text-sm font-semibold text-soft transition-colors hover:text-bad [&_svg]:size-4" busy="Removing…"><Trash2 />Remove</ActionButton></div></div>
        </li>);
    })}</ul>
  );
}

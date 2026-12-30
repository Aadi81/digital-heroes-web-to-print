import type { Metadata } from "next";
import Link from "next/link";
import { WorkGrid } from "@/components/work-grid";
import { getCatalogue } from "@/server/services/catalogue";

export const metadata: Metadata = { title: "Work" };

export default async function Work({ searchParams }: PageProps<"/work">) {
  const { family } = await searchParams;
  const { divisions, products, gallery } = await getCatalogue();
  const selected = divisions.find((d) => d.slug === family);
  const items = gallery.filter((g) => !selected || products.find((p) => p.id === g.product_id)?.division_slug === selected.slug);
  return (
    <div className="wrap pt-10">
      <h1 className="text-5xl sm:text-6xl">Off the press</h1>
      <p className="mt-3 max-w-xl text-lg text-soft">Sample pieces from all six divisions, drawn from the artwork that prints them.</p>
      <nav aria-label="Product family" className="-mx-4 my-7 flex gap-2 overflow-x-auto px-4 [scrollbar-width:none] sm:mx-0 sm:flex-wrap sm:px-0">
        <Link href="/work" className="chip shrink-0" aria-current={selected ? undefined : "page"}>All work</Link>
        {divisions.map((d) => <Link key={d.slug} href={`/work?family=${d.slug}`} className="chip shrink-0" aria-current={selected?.slug === d.slug ? "page" : undefined} scroll={false}>{d.name}</Link>)}
      </nav>
      <WorkGrid items={items} products={products} />
    </div>
  );
}

import { Images, LayoutGrid } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { DivisionIcon } from "@/components/icons";
import { WorkGrid } from "@/components/work-grid";
import { PageTitle } from "@/components/page-title";
import { getCatalogue } from "@/server/services/catalogue";

export const metadata: Metadata = { title: "Work" };

export default async function Work({ searchParams }: PageProps<"/work">) {
  const { family } = await searchParams;
  const { divisions, products, gallery } = await getCatalogue();
  const selected = divisions.find((d) => d.slug === family);
  const items = gallery.filter((g) => !selected || products.find((p) => p.id === g.product_id)?.division_slug === selected.slug);
  return (
    <div className="wrap pt-10">
      <PageTitle large icon={<Images />} title="Off the press">Sample pieces from all six divisions, drawn from the artwork that prints them.</PageTitle>
      <nav aria-label="Product family" className="-mx-4 mb-7 flex gap-2 overflow-x-auto px-4 [scrollbar-width:none] sm:mx-0 sm:flex-wrap sm:px-0">
        <Link href="/work" className="chip shrink-0" aria-current={selected ? undefined : "page"}><LayoutGrid />All work</Link>
        {divisions.map((d) => <Link key={d.slug} href={`/work?family=${d.slug}`} className="chip shrink-0" aria-current={selected?.slug === d.slug ? "page" : undefined} scroll={false}><DivisionIcon slug={d.slug} />{d.name}</Link>)}
      </nav>
      <WorkGrid items={items} products={products} />
    </div>
  );
}

import { Package } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { DivisionIcon } from "@/components/icons";
import { ProductCard } from "@/components/product-card";
import { PageTitle } from "@/components/page-title";
import { getCatalogue } from "@/server/services/catalogue";

export const metadata: Metadata = { title: "Products" };

export default async function Products() {
  const { divisions, products } = await getCatalogue();
  return (
    <div className="wrap pt-10">
      <PageTitle large icon={<Package />} title="Everything we make">Every product is made to your size. Prices include GST and delivery in India.</PageTitle>
      {divisions.map((d) => { const own = products.filter((p) => p.division_slug === d.slug); return own.length ? (
        <section key={d.slug} className="mt-10 grid gap-4 border-t-4 border-ink pt-5 lg:grid-cols-[1fr_2.4fr]" aria-labelledby={d.slug}>
          <div data-reveal=""><DivisionIcon slug={d.slug} className="mb-3 size-8 text-accent" /><h2 id={d.slug} className="text-2xl sm:text-3xl"><Link href={`/divisions/${d.slug}`} className="transition-colors hover:text-accent-deep">{d.name}</Link></h2><p className="mt-2 max-w-xs text-soft">{d.blurb}</p></div>
          <div className="grid gap-4 sm:grid-cols-2">{own.map((p, i) => <ProductCard key={p.id} product={p} index={i} />)}</div>
        </section>) : null; })}
    </div>
  );
}

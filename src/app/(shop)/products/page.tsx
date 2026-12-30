import type { Metadata } from "next";
import Link from "next/link";
import { ProductCard } from "@/components/product-card";
import { getCatalogue } from "@/server/services/catalogue";

export const metadata: Metadata = { title: "Products" };

export default async function Products() {
  const { divisions, products } = await getCatalogue();
  return (
    <div className="wrap pt-10">
      <h1 className="text-5xl sm:text-6xl">Everything we make</h1>
      <p className="mt-3 max-w-xl text-lg text-soft">Every product is made to your size. Prices include VAT and delivery.</p>
      {divisions.map((d) => { const own = products.filter((p) => p.division_slug === d.slug); return own.length ? (
        <section key={d.slug} className="mt-10 grid gap-4 border-t-4 border-ink pt-5 lg:grid-cols-[1fr_2.4fr]" aria-labelledby={d.slug}>
          <div><h2 id={d.slug} className="text-2xl sm:text-3xl"><Link href={`/divisions/${d.slug}`} className="hover:text-accent-deep">{d.name}</Link></h2><p className="mt-2 max-w-xs text-soft">{d.blurb}</p></div>
          <div className="grid gap-4 sm:grid-cols-2">{own.map((p) => <ProductCard key={p.id} product={p} />)}</div>
        </section>) : null; })}
    </div>
  );
}

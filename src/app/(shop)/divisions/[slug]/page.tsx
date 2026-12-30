import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ProductCard } from "@/components/product-card";
import { WorkGrid } from "@/components/work-grid";
import { getCatalogue } from "@/server/services/catalogue";

type Props = PageProps<"/divisions/[slug]">;
export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  return { title: (await getCatalogue()).divisions.find((d) => d.slug === slug)?.name };
}

export default async function DivisionPage({ params }: Props) {
  const { slug } = await params;
  const { divisions, products, gallery } = await getCatalogue();
  const division = divisions.find((d) => d.slug === slug);
  if (!division) notFound();
  const own = products.filter((p) => p.division_slug === slug), work = gallery.filter((g) => own.some((p) => p.id === g.product_id));
  return (
    <div className="wrap pt-6">
      <nav aria-label="Divisions" className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-8 [scrollbar-width:none] sm:mx-0 sm:flex-wrap sm:px-0">{divisions.map((d) => <Link key={d.slug} href={`/divisions/${d.slug}`} className="chip shrink-0" aria-current={d.slug === slug ? "page" : undefined}>{d.name}</Link>)}</nav>
      <h1 className="text-5xl sm:text-6xl">{division.name}</h1><p className="mt-3 max-w-xl text-lg text-soft">{division.blurb}</p>
      <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">{own.map((p) => <ProductCard key={p.id} product={p} />)}</div>
      {work.length ? <><h2 className="mb-5 mt-16 text-3xl">Recent work</h2><WorkGrid items={work} products={products} /></> : null}
    </div>
  );
}

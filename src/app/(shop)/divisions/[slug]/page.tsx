import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { DivisionIcon } from "@/components/icons";
import { PageTitle } from "@/components/page-title";
import { ProductCard } from "@/components/product-card";
import { WorkGrid } from "@/components/work-grid";
import { getCatalogue } from "@/server/services/catalogue";

type Props = PageProps<"/divisions/[slug]">;
export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  return { title: (await getCatalogue()).divisions.find((d) => d.slug === slug)?.name };
}

/** Built ahead of time and served from the CDN. Staff edits refresh them through the catalogue tag. */
export async function generateStaticParams() { return (await getCatalogue()).divisions.map(({ slug }) => ({ slug })); }

export default async function DivisionPage({ params }: Props) {
  const { slug } = await params;
  const { divisions, products, gallery } = await getCatalogue();
  const division = divisions.find((d) => d.slug === slug);
  if (!division) notFound();
  const own = products.filter((p) => p.division_slug === slug), work = gallery.filter((g) => own.some((p) => p.id === g.product_id));
  return (
    <div className="wrap pt-6">
      <nav aria-label="Divisions" className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-8 [scrollbar-width:none] sm:mx-0 sm:flex-wrap sm:px-0">{divisions.map((d) => <Link key={d.slug} href={`/divisions/${d.slug}`} className="chip shrink-0" aria-current={d.slug === slug ? "page" : undefined}><DivisionIcon slug={d.slug} />{d.name}</Link>)}</nav>
      <PageTitle large icon={<DivisionIcon slug={slug} />} title={division.name}>{division.blurb}</PageTitle>
      <div className=" grid gap-4 sm:grid-cols-2 lg:grid-cols-3">{own.map((p, i) => <ProductCard key={p.id} product={p} index={i} />)}</div>
      {work.length ? <><h2 data-reveal="" className="mb-5 mt-16 text-3xl">Recent work</h2><WorkGrid items={work} products={products} /></> : null}
    </div>
  );
}

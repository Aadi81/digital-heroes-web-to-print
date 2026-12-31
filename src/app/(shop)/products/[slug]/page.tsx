import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Art } from "@/components/art";
import { DivisionIcon } from "@/components/icons";
import { ProductCard } from "@/components/product-card";
import { ProductConfig } from "@/components/product-config";
import { fromQuery } from "@/lib/config-query";
import { getCatalogue } from "@/server/services/catalogue";

type Props = PageProps<"/products/[slug]">;
export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  const product = (await getCatalogue()).products.find((p) => p.slug === slug);
  return { title: product?.name, description: product?.blurb };
}

/** Built ahead of time and served from the CDN. Staff edits refresh them through the catalogue tag. */
export async function generateStaticParams() { return (await getCatalogue()).products.map(({ slug }) => ({ slug })); }

export default async function ProductPage({ params }: Props) {
  const { slug } = await params;
  const { products, divisions } = await getCatalogue();
  const product = products.find((p) => p.slug === slug);
  if (!product) notFound();
  const division = divisions.find((d) => d.slug === product.division_slug), initial = fromQuery(product, {}), p = product.params;
  // Same division first, then its neighbours in the catalogue.
  const others = [...products.filter((x) => x.division_slug === product.division_slug), ...products.slice(products.indexOf(product) + 1), ...products].filter((x, i, all) => x.id !== product.id && all.indexOf(x) === i).slice(0, 3);
  const specs = [["Sizes", `${p.size.min_w} × ${p.size.min_h} to ${p.size.max_w} × ${p.size.max_h} mm`], ["Bleed", p.bleed_mm ? `${p.bleed_mm} mm on every side` : "Not needed"], ["Safe margin", `${p.safe_mm} mm`],
    ["Print resolution", `${p.dpi} dpi`], ["Smallest text", `${p.min_font_pt} pt`], ["Colours", p.colour_mode === "mono" ? "One colour" : "Full colour"], ["Different on every piece", p.variable_data ? "Yes, from a CSV" : "No"], ["GST rate", `${product.gst_rate}%`], ["Files we accept", "PDF, SVG, AI, PNG"]];
  return (
    <div className="wrap pt-6">
      {division ? <Link href={`/divisions/${division.slug}`} className="link inline-flex items-center gap-1.5 py-2 text-sm"><DivisionIcon slug={division.slug} className="size-4" />{division.name}</Link> : null}
      <h1 className="mt-1 text-4xl sm:text-6xl">{product.name}</h1><p className="mb-7 mt-2 max-w-xl text-lg text-soft">{product.blurb}</p>
      <ProductConfig product={product} initial={initial} fallback={product.templates[0] ? <Art product={product} config={initial.config} doc={product.templates[0].doc} fractions className="size-full min-h-0" /> : null} />
      <h2 data-reveal="" className="mb-4 mt-14 text-3xl">Specification</h2>
      <dl data-reveal="" className="panel grid gap-x-10 sm:grid-cols-2">{specs.map(([k, v]) => <div key={k} className="flex justify-between gap-6 border-b border-line py-3"><dt className="text-soft">{k}</dt><dd className="text-right font-semibold tabular-nums">{v}</dd></div>)}</dl>
      {others.length ? <><h2 data-reveal="" className="mb-5 mt-16 text-3xl">You may also need</h2><div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">{others.map((x, i) => <ProductCard key={x.id} product={x} index={i} />)}</div></> : null}
    </div>
  );
}

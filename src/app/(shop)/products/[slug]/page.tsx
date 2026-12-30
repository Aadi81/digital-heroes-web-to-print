import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Art } from "@/components/art";
import { ProductConfig } from "@/components/product-config";
import { fromQuery } from "@/lib/config-query";
import { getCatalogue } from "@/server/services/catalogue";

type Props = PageProps<"/products/[slug]">;
export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  const product = (await getCatalogue()).products.find((p) => p.slug === slug);
  return { title: product?.name, description: product?.blurb };
}

export default async function ProductPage({ params, searchParams }: Props) {
  const { slug } = await params;
  const { products, divisions } = await getCatalogue();
  const product = products.find((p) => p.slug === slug);
  if (!product) notFound();
  const division = divisions.find((d) => d.slug === product.division_slug), initial = fromQuery(product, await searchParams), p = product.params;
  const specs = [["Sizes", `${p.size.min_w} × ${p.size.min_h} to ${p.size.max_w} × ${p.size.max_h} mm`], ["Bleed", p.bleed_mm ? `${p.bleed_mm} mm on every side` : "Not needed"], ["Safe margin", `${p.safe_mm} mm`],
    ["Print resolution", `${p.dpi} dpi`], ["Smallest text", `${p.min_font_pt} pt`], ["Colours", p.colour_mode === "mono" ? "One colour" : "Full colour"], ["Different on every piece", p.variable_data ? "Yes, from a CSV" : "No"], ["Files we accept", "PDF, SVG, AI, PNG"]];
  return (
    <div className="wrap pt-6">
      {division ? <Link href={`/divisions/${division.slug}`} className="link inline-block py-2 text-sm">{division.name}</Link> : null}
      <h1 className="mt-1 text-4xl sm:text-6xl">{product.name}</h1><p className="mb-7 mt-2 max-w-xl text-lg text-soft">{product.blurb}</p>
      <ProductConfig product={product} initial={initial} fallback={product.templates[0] ? <Art product={product} config={initial.config} doc={product.templates[0].doc} fractions className="size-full min-h-0" /> : null} />
      <h2 className="mb-4 mt-14 text-3xl">Specification</h2>
      <dl className="grid gap-x-10 sm:grid-cols-2">{specs.map(([k, v]) => <div key={k} className="flex justify-between gap-6 border-b border-line py-3"><dt className="text-soft">{k}</dt><dd className="text-right font-semibold tabular-nums">{v}</dd></div>)}</dl>
    </div>
  );
}

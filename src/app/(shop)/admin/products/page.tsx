import type { Metadata } from "next";
import Link from "next/link";
import { Art } from "@/components/art";
import { Badge } from "@/components/badges";
import { defaultConfig } from "@/lib/pricing";
import { requirePage } from "@/server/auth";
import { getAllProducts } from "@/server/services/catalogue";

export const metadata: Metadata = { title: "Manage products" };

export default async function AdminProducts() {
  await requirePage("/admin/products", "admin");
  const products = await getAllProducts();
  return <><h1 className="mb-3 text-5xl">Products</h1><p className="mb-6 max-w-2xl text-soft">Each product covers every size and material in its range. To add one, open the closest match and copy it.</p>
    <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">{products.map((p) => <li key={p.id}><Link href={`/admin/products/${p.id}`} className="grid grid-cols-[6rem_1fr] items-center gap-4 rounded-xl bg-sheet p-4 transition hover:ring-2 hover:ring-ink/30">{p.templates[0] ? <Art product={p} config={defaultConfig(p)} doc={p.templates[0].doc} fractions className="size-24" /> : <span className="size-24 rounded bg-paper" />}<span><strong className="block text-lg">{p.name}</strong><span className="mb-2 block text-sm text-soft">{p.templates.length} templates, {p.tiers.length} discounts</span>{p.active ? <Badge kind="good">On sale</Badge> : <Badge>Hidden</Badge>}</span></Link></li>)}</ul></>;
}

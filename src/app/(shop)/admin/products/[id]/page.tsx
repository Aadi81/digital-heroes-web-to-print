import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ProductEditor } from "@/components/product-editor";
import type { DesignDoc } from "@/lib/types";
import { requirePage } from "@/server/auth";
import { getAllProducts, getCatalogue } from "@/server/services/catalogue";
import { must } from "@/server/supabase";

export const metadata: Metadata = { title: "Edit product" };

export default async function EditProduct({ params }: PageProps<"/admin/products/[id]">) {
  const { id } = await params, session = await requirePage(`/admin/products/${id}`, "admin");
  const product = (await getAllProducts()).find((p) => p.id === id);
  if (!product) notFound();
  const [{ divisions }, designs] = await Promise.all([getCatalogue(), session.db.from("designs").select("id, name, doc, config").eq("account_id", session.accountId).eq("product_id", id).eq("kind", "designer").is("archived_at", null)]);
  return <><h1 className="mb-6 text-5xl">{product.name}</h1><ProductEditor key={product.id} product={product} divisions={divisions} designs={must(designs) as { id: string; name: string; doc: DesignDoc }[]} /></>;
}

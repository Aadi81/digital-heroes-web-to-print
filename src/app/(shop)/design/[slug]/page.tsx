import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Designer, type DesignerInit } from "@/components/designer/designer";
import { fromQuery } from "@/lib/config-query";
import { getSession, requirePage } from "@/server/auth";
import { assetPaths, signedUrls } from "@/server/print/storage";
import { getCatalogue, getProduct } from "@/server/services/catalogue";
import type { DesignRow } from "@/server/services/designs";
import { loadOrder } from "@/server/services/orders";

export const metadata: Metadata = { title: "Designer" };
const UUID = /^[0-9a-f-]{36}$/i;

export default async function DesignPage({ params, searchParams }: PageProps<"/design/[slug]">) {
  const { slug } = await params, query = await searchParams;

  // Revising the artwork of an order: size and quantity stay as paid.
  if (typeof query.revise === "string" && UUID.test(query.revise)) {
    const session = await requirePage(`/design/${slug}?revise=${query.revise}`);
    const { data: line } = await session.db.from("order_items").select("order_id").eq("id", query.revise).maybeSingle();
    if (!line) notFound();
    const { order, items, proofs } = await loadOrder(session, line.order_id);
    const item = items.find((i) => i.id === query.revise)!, latest = proofs.find((p) => p.order_item_id === item.id);
    const doc = latest?.doc ?? item.doc;
    const product = { ...(await getProduct(item.product_id, { includeInactive: true })), params: item.product.params };
    const init: DesignerInit = { config: item.config, quantity: item.quantity, doc, rows: latest?.rows ?? item.rows, name: item.name, mode: doc.upload ? "upload" : "design", urls: await signedUrls("artwork", assetPaths(doc)) };
    return <Designer key={item.id} product={product} init={init} signedIn revise={{ itemId: item.id, orderId: order.id, orderNo: order.order_no, line: item.line_no,
      returnTo: order.account_id === session.accountId ? `/account/orders/${order.order_no}` : `/admin/jobs/${order.order_no}` }} />;
  }

  const product = (await getCatalogue()).products.find((p) => p.slug === slug);
  if (!product) notFound();
  if (typeof query.design === "string" && UUID.test(query.design)) {
    const session = await requirePage(`/design/${slug}?design=${query.design}`);
    const { data } = await session.db.from("designs").select("*").eq("id", query.design).eq("account_id", session.accountId).is("archived_at", null).maybeSingle();
    const design = data as DesignRow | null;
    if (!design || design.product_id !== product.id) notFound();
    const quantity = Math.round(Number(query.qty)) || Math.max(product.price.min_qty, design.rows.length || 100);
    return <Designer key={design.id} product={product} signedIn init={{ config: design.config, quantity, doc: design.doc, rows: design.rows, name: design.name, mode: design.doc.upload ? "upload" : "design", designId: design.id, urls: await signedUrls("artwork", assetPaths(design.doc)) }} />;
  }
  const { config, quantity } = fromQuery(product, query);
  return <Designer product={product} signedIn={!!(await getSession())} init={{ config, quantity, doc: null, rows: [], name: product.name, templateId: typeof query.template === "string" ? query.template : undefined, mode: query.mode === "upload" ? "upload" : "design", urls: {} }} />;
}

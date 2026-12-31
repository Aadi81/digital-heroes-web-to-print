import { ShoppingBag } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { OrderList, type JobRow } from "@/components/order-list";
import { PageTitle } from "@/components/page-title";
import { requirePage } from "@/server/auth";
import { must } from "@/server/supabase";

export const metadata: Metadata = { title: "Orders" };
const SIZE = 20;

export default async function Orders({ searchParams }: PageProps<"/account/orders">) {
  const session = await requirePage("/account/orders");
  const page = Math.max(1, Math.floor(Number((await searchParams).page)) || 1);
  const result = await session.db.from("jobs").select("*", { count: "exact" }).eq("account_id", session.accountId).order("created_at", { ascending: false }).range((page - 1) * SIZE, page * SIZE - 1);
  const orders = (result.error ? [] : must(result)) as unknown as JobRow[], pages = Math.ceil((result.count ?? 0) / SIZE);
  return <><PageTitle icon={<ShoppingBag />} title="Orders" />{orders.length ? <OrderList orders={orders} /> : <p className="panel text-soft">You haven&apos;t ordered anything yet.</p>}
    {pages > 1 ? <nav aria-label="Pages" className="mt-6 flex items-center gap-3">{page > 1 ? <Link className="btn btn-quiet" href={`?page=${page - 1}`}>Newer</Link> : null}<span className="tabular-nums">Page {page} of {pages}</span>{page < pages ? <Link className="btn btn-quiet" href={`?page=${page + 1}`}>Older</Link> : null}</nav> : null}</>;
}

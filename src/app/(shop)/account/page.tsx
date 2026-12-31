import { BadgeCheck, Plus, UserRound } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { ProofBadge } from "@/components/badges";
import { DesignGrid } from "@/components/design-grid";
import { OrderList, type JobRow } from "@/components/order-list";
import { PageTitle } from "@/components/page-title";
import { requirePage } from "@/server/auth";
import type { DesignRow } from "@/server/services/designs";
import { must } from "@/server/supabase";

export const metadata: Metadata = { title: "My account" };

export default async function Account() {
  const session = await requirePage("/account"), mine = session.accountId;
  const [orders, designs, account, proofs] = await Promise.all([
    session.db.from("jobs").select("*").eq("account_id", mine).order("created_at", { ascending: false }).limit(4),
    session.db.from("designs").select("*").eq("account_id", mine).is("archived_at", null).order("updated_at", { ascending: false }).limit(3),
    session.db.from("accounts").select("name, kind, address").eq("id", mine).single(),
    session.db.from("proofs").select("id, version, status, created_at, order:orders!inner(order_no, account_id), item:order_items!inner(name)").eq("order.account_id", mine).in("status", ["pending", "changes_requested"]).order("created_at", { ascending: false }),
  ]);
  const list = must(orders) as unknown as JobRow[], saved = must(designs) as DesignRow[];
  // A line may keep an old "changes requested" version after a newer one is issued; show the newest per line.
  const active = (must(proofs) as unknown as { id: string; version: number; status: "pending" | "changes_requested"; order: { order_no: string }; item: { name: string } }[]).filter((p, i, all) => all.findIndex((q) => q.order.order_no === p.order.order_no && q.item.name === p.item.name) === i);
  const complete = !!account.data?.address?.line1;
  return (
    <div className="space-y-12">
      <PageTitle icon={<UserRound />} title={`Hello, ${session.name.split(" ")[0]}`} actions={<Link href="/products" className="btn btn-primary"><Plus />Start something new</Link>}>{session.email}, {account.data?.kind === "business" ? "business" : "personal"} account. {complete ? "Profile complete." : <Link className="link" href="/account/settings">Add your address to speed up checkout</Link>}</PageTitle>
      {active.length ? <section aria-labelledby="proofs"><h2 id="proofs" className="mb-4 text-3xl">Active proofs</h2>
        <ul className="grid gap-3 sm:grid-cols-2">{active.map((p) => <li key={p.id} className="panel flex flex-wrap items-center gap-3"><div className="min-w-0 flex-1"><p className="truncate font-bold">{p.item.name}</p><p className="text-sm text-soft">{p.order.order_no}, version {p.version}</p></div><ProofBadge status={p.status} /><Link className={`btn w-full ${p.status === "pending" ? "btn-primary" : "btn-quiet"}`} href={`/account/orders/${p.order.order_no}`}>{p.status === "pending" ? <><BadgeCheck />Check and approve</> : "Open order"}</Link></li>)}</ul></section> : null}
      <section aria-labelledby="orders"><div className="mb-4 flex items-end justify-between"><h2 id="orders" className="text-3xl">Recent orders</h2>{list.length ? <Link className="link py-2" href="/account/orders">All orders</Link> : null}</div>
        {list.length ? <OrderList orders={list} /> : <p className="panel text-soft">Your orders will appear here, with their proofs and invoices.</p>}</section>
      <section aria-labelledby="designs"><div className="mb-4 flex items-end justify-between"><h2 id="designs" className="text-3xl">Saved designs</h2>{saved.length ? <Link className="link py-2" href="/account/designs">All designs</Link> : null}</div>
        {saved.length ? <DesignGrid designs={saved} /> : <p className="panel text-soft">Designs you save are kept here, ready to order again.</p>}</section>
    </div>
  );
}

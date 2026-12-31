import { Search, Users as UsersIcon } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { Badge, day } from "@/components/badges";
import { ActionButton } from "@/components/ui";
import { PageTitle } from "@/components/page-title";
import { requirePage } from "@/server/auth";
import { must } from "@/server/supabase";

export const metadata: Metadata = { title: "Users" };

export default async function Users({ searchParams }: PageProps<"/admin/users">) {
  const session = await requirePage("/admin/users", "admin"), q = String((await searchParams).q ?? "").replace(/[^\p{L}\p{N}@.\-_ ']/gu, " ").trim();
  let query = session.db.from("profiles").select("id, email, full_name, role, suspended, created_at, orders(count)").order("created_at", { ascending: false }).limit(100);
  if (q) query = query.or(`email.ilike."%${q}%",full_name.ilike."%${q}%"`);
  const users = must(await query) as unknown as { id: string; email: string; full_name: string; role: "customer" | "admin"; suspended: boolean; created_at: string; orders: { count: number }[] }[];
  return (
    <>
      <PageTitle icon={<UsersIcon />} title="Users" />
      <form className="mb-5 flex max-w-lg gap-2"><label className="sr-only" htmlFor="uq">Search users</label><input id="uq" name="q" type="search" className="field" placeholder="Name or email" defaultValue={q} /><button className="btn btn-primary"><Search />Search</button></form>
      <ul className="space-y-2">{users.map((u) => (
        <li key={u.id} className="flex flex-wrap items-center gap-x-6 gap-y-3 card p-4"><div className="min-w-0 flex-1 basis-60"><p className="flex flex-wrap items-center gap-2 font-bold">{u.full_name} {u.role === "admin" ? <Badge kind="accent">Administrator</Badge> : null}{u.suspended ? <Badge kind="warn">Suspended</Badge> : null}</p><p className="truncate text-sm text-soft">{u.email}</p></div>
          <p className="text-sm"><Link className="link" href={`/admin?q=${encodeURIComponent(u.email)}`}>{u.orders[0]?.count ?? 0} orders</Link><span className="block text-soft">Joined {day(u.created_at)}</span></p>
          {u.id === session.userId ? <p className="text-sm text-soft">This is you</p> : <div className="flex flex-wrap gap-2"><ActionButton path={`/api/admin/users/${u.id}`} method="PATCH" body={{ role: u.role === "admin" ? "customer" : "admin" }} busy="Saving…">{u.role === "admin" ? "Remove admin access" : "Make administrator"}</ActionButton><ActionButton path={`/api/admin/users/${u.id}`} method="PATCH" body={{ suspended: !u.suspended }} busy="Saving…">{u.suspended ? "Restore access" : "Suspend"}</ActionButton></div>}</li>))}</ul>
      {!users.length ? <p className="panel text-soft">No users match that search.</p> : users.length === 100 ? <p className="mt-3 text-sm text-soft">Showing the newest 100. Search to find others.</p> : null}
    </>
  );
}

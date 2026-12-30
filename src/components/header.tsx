import Link from "next/link";
import { getSession } from "@/server/auth";
import { SiteNav } from "./site-nav";

export function Logo() {
  return (
    <span className="flex items-center gap-2.5 font-display text-xl font-black tracking-tight">
      <svg width="27" height="18" viewBox="0 0 27 18" aria-hidden="true">{[0, 1, 2, 3, 4, 5].map((i) => <rect key={i} x={(i % 3) * 9.5} y={Math.floor(i / 3) * 9.5} width="8" height="8" rx="1" fill={i === 4 ? "#D6006C" : "currentColor"} />)}</svg>
      Sixfold
    </span>
  );
}

export async function Header() {
  const session = await getSession().catch(() => null);
  let basket = 0;
  if (session) basket = (await session.db.from("cart_items").select("id", { count: "exact", head: true }).eq("user_id", session.userId)).count ?? 0;
  return (
    <header className="sticky top-0 z-40 border-b border-line bg-paper/95 backdrop-blur print:hidden">
      <div className="wrap relative flex h-16 items-center"><Link href="/" aria-label="Sixfold home" className="-mx-2 rounded-md px-2 py-2"><Logo /></Link><SiteNav user={session ? { name: session.name, admin: session.role === "admin" } : null} basket={basket} /></div>
    </header>
  );
}

export function Footer() {
  return (
    <footer className="mt-20 bg-ink py-10 text-white print:hidden">
      <div className="wrap flex flex-wrap items-end justify-between gap-6">
        <div><Logo /><p className="mt-3 max-w-sm text-sm text-white/70">Labels, race numbers, MTB boards, stamps, trophies and laser-cut work under one roof.</p></div>
        <nav aria-label="Footer" className="flex flex-wrap gap-x-6 text-sm font-semibold">{[["/products", "Products"], ["/pricing", "Prices"], ["/work", "Work"], ["/account", "My account"]].map(([h, n]) => <Link key={h} href={h} className="py-2 hover:underline">{n}</Link>)}</nav>
      </div>
    </footer>
  );
}

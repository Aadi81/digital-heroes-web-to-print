import { BadgeCheck, Calculator, FolderOpen, Images, Package, Settings, ShoppingBag } from "lucide-react";
import Link from "next/link";
import { getSession } from "@/server/auth";
import { getCatalogue } from "@/server/services/catalogue";
import { DivisionIcon } from "./icons";
import { SiteNav } from "./site-nav";

export function Logo() {
  return (
    <span className="flex items-center gap-2.5 font-display text-xl font-black tracking-tight">
      <svg width="27" height="18" viewBox="0 0 27 18" aria-hidden="true">{[0, 1, 2, 3, 4, 5].map((i) => <rect key={i} x={(i % 3) * 9.5} y={Math.floor(i / 3) * 9.5} width="8" height="8" rx="1" fill={i === 4 ? "#D6006C" : "currentColor"} />)}</svg>
      Sixfold
    </span>
  );
}

const divisionsOf = async () => (await getCatalogue().catch(() => null))?.divisions ?? [];

export async function Header() {
  const [session, divisions] = await Promise.all([getSession().catch(() => null), divisionsOf()]);
  let basket = 0;
  if (session) basket = (await session.db.from("cart_items").select("id", { count: "exact", head: true }).eq("user_id", session.userId)).count ?? 0;
  return (
    <header className="site-header sticky top-0 z-40 border-b border-line bg-paper/95 backdrop-blur print:hidden">
      <div className="wrap relative flex h-16 items-center"><Link href="/" aria-label="Sixfold home" className="-mx-2 rounded-md px-2 py-2"><Logo /></Link>
        <SiteNav user={session ? { name: session.name, admin: session.role === "admin" } : null} basket={basket} divisions={divisions.map(({ slug, name, blurb }) => ({ slug, name, blurb }))} /></div>
    </header>
  );
}

const SHOP = [["/products", "All products", Package], ["/pricing", "Prices", Calculator], ["/work", "Work", Images]] as const;
const ACCOUNT = [["/account/orders", "Orders and invoices", ShoppingBag], ["/account/designs", "Saved designs", FolderOpen], ["/account", "Proofs to approve", BadgeCheck], ["/account/settings", "Settings", Settings]] as const;
const item = "group inline-flex min-h-11 items-center gap-2.5 text-white/80 transition-colors hover:text-white sm:min-h-9";

export async function Footer() {
  const divisions = await divisionsOf();
  return (
    <footer className="mt-24 bg-ink pt-14 text-white print:hidden">
      <div className="wrap grid gap-x-8 gap-y-10 sm:grid-cols-2 lg:grid-cols-[1.5fr_1.2fr_1fr_1.1fr]">
        <div><Logo /><p className="mt-4 max-w-xs text-white/70">Labels, race numbers, MTB boards, stamps, trophies and laser-cut work under one roof.</p></div>
        <nav aria-label="Divisions"><h2 className="mb-3 text-lg">What we make</h2><ul>{divisions.map((d) => <li key={d.slug}><Link href={`/divisions/${d.slug}`} className={item}><DivisionIcon slug={d.slug} className="size-4 text-white/50 transition-colors group-hover:text-white" />{d.name}</Link></li>)}</ul></nav>
        {([["Shop", SHOP], ["Your account", ACCOUNT]] as const).map(([title, links]) => <nav key={title} aria-label={title}><h2 className="mb-3 text-lg">{title}</h2><ul>{links.map(([href, name, Icon]) => <li key={href}><Link href={href} className={item}><Icon className="size-4 text-white/50 transition-colors group-hover:text-white" />{name}</Link></li>)}</ul></nav>)}
      </div>
      <div className="wrap mt-12 text-sm text-white/70"><p className="border-t border-white/15 py-5">Prices are in Indian rupees and include GST. Sixfold is a sample business.</p></div>
    </footer>
  );
}

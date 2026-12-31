"use client";

import { ArrowRight, Calculator, ChevronDown, Factory, Images, LogIn, Menu, Package, ShoppingBag, UserRound, X } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { useMe } from "@/lib/me";
import { DivisionIcon } from "./icons";

interface Props { divisions: { slug: string; name: string; blurb: string }[] }

export function SiteNav({ divisions }: Props) {
  const user = useMe(), basket = user?.basket ?? 0;
  const path = usePathname();
  const [open, setOpen] = useState<"menu" | "products" | null>(null);
  const products = useRef<HTMLDivElement>(null), closing = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => setOpen(null), [path]);
  useEffect(() => {
    if (!open) return;
    const key = (e: KeyboardEvent) => { if (e.key === "Escape") setOpen(null); };
    const away = (e: PointerEvent) => { if (open === "products" && !products.current?.contains(e.target as Node)) setOpen(null); };
    addEventListener("keydown", key); addEventListener("pointerdown", away);
    return () => { removeEventListener("keydown", key); removeEventListener("pointerdown", away); };
  }, [open]);
  const here = (href: string) => (path === href || path.startsWith(`${href}/`) ? "page" as const : undefined);
  const inProducts = here("/products") ?? here("/divisions");
  const links = [["/pricing", "Prices", Calculator], ["/work", "Work", Images], ...(user?.admin ? [["/admin", "Production", Factory] as const] : [])] as const;
  const account = user ? (["/account", "My account", UserRound] as const) : (["/login", "Log in", LogIn] as const);
  // A mouse opens the panel by hovering, with a short grace period on the way out. Touch and keyboard use the button.
  const hover = (on: boolean) => (e: React.PointerEvent) => {
    if (e.pointerType !== "mouse") return;
    clearTimeout(closing.current);
    if (on) setOpen("products"); else closing.current = setTimeout(() => setOpen((o) => (o === "products" ? null : o)), 140);
  };
  return (
    <>
      <nav aria-label="Main" className="ml-5 hidden flex-1 items-center md:flex">
        <div ref={products} onPointerEnter={hover(true)} onPointerLeave={hover(false)} onBlur={(e) => { if (open === "products" && e.relatedTarget && !e.currentTarget.contains(e.relatedTarget)) setOpen(null); }}>
          <button type="button" className="nav-link" aria-expanded={open === "products"} aria-controls="products-panel" aria-current={inProducts}
            onClick={(e) => setOpen(open === "products" && (e.nativeEvent as PointerEvent).pointerType !== "mouse" ? null : "products")}><Package />Products<ChevronDown className="chev" /></button>
          {open === "products" ? (
            <div id="products-panel" className="absolute inset-x-6 top-full pt-2 lg:inset-x-8">
              <div className="drop rounded-xl border border-line bg-sheet p-3 shadow-[var(--shadow-lift)]">
                <ul className="grid grid-cols-2 gap-1 lg:grid-cols-3">{divisions.map((d, i) => <li key={d.slug} className="drop" style={{ "--i": i } as React.CSSProperties}>
                  <Link href={`/divisions/${d.slug}`} className="menu-link flex gap-3.5 rounded-lg p-3 transition-colors hover:bg-paper">
                    <span className="tile-icon grid size-11 shrink-0 place-items-center rounded-lg bg-paper"><DivisionIcon slug={d.slug} className="size-5" /></span>
                    <span><strong className="block">{d.name}</strong><span className="text-sm text-soft">{d.blurb}</span></span></Link></li>)}</ul>
                <Link href="/products" className="link mx-3 mt-2 inline-flex items-center gap-1.5 py-2">See everything we make<ArrowRight className="go size-4" /></Link>
              </div>
            </div>) : null}
        </div>
        {links.map(([href, name, Icon]) => <Link key={href} href={href} aria-current={here(href)} className="nav-link"><Icon />{name}</Link>)}
      </nav>
      <div className="ml-auto flex items-center">
        <Link href={account[0]} aria-current={here(account[0])} className="nav-link hidden md:inline-flex"><AccountIcon signedIn={!!user} />{account[1]}</Link>
        <Link href="/basket" className="nav-link" aria-current={here("/basket")} aria-label={`Basket, ${basket} item${basket === 1 ? "" : "s"}`}>
          <ShoppingBag />Basket{basket ? <span key={basket} className="tick grid h-6 min-w-6 place-items-center rounded-full bg-accent px-1.5 text-sm font-bold text-white tabular-nums">{basket}</span> : null}
        </Link>
        <button type="button" className="grid size-11 place-items-center rounded-md md:hidden" aria-expanded={open === "menu"} aria-controls="mobile-nav" aria-label={open === "menu" ? "Close menu" : "Open menu"} onClick={() => setOpen(open === "menu" ? null : "menu")}>
          {open === "menu" ? <X key="x" className="drop size-6" /> : <Menu key="m" className="drop size-6" />}
        </button>
      </div>
      {open === "menu" ? (
        <nav id="mobile-nav" aria-label="Main" className="drop absolute inset-x-0 top-full max-h-[calc(100dvh-4rem)] overflow-y-auto border-b border-line bg-paper px-4 pb-6 pt-3 shadow-[var(--shadow-lift)] md:hidden">
          <ul className="grid grid-cols-2 gap-2">{divisions.map((d, i) => <li key={d.slug} className="drop" style={{ "--i": i } as React.CSSProperties}><Link href={`/divisions/${d.slug}`} aria-current={here(`/divisions/${d.slug}`)} className="flex min-h-14 items-center gap-2.5 rounded-lg bg-sheet px-3 py-2 text-sm font-bold leading-tight aria-[current=page]:text-accent-deep"><DivisionIcon slug={d.slug} className="size-5 shrink-0 text-accent" />{d.name}</Link></li>)}</ul>
          <ul className="mt-3">{([["/products", "All products", Package], ...links, account] as const).map(([href, name, Icon], i) => <li key={href} className="drop" style={{ "--i": i + 4 } as React.CSSProperties}><Link href={href} aria-current={here(href)} className="flex items-center gap-3 border-b border-line py-3.5 font-display text-xl font-extrabold tracking-tight aria-[current=page]:text-accent-deep"><Icon className="size-5 text-soft" />{name}<ArrowRight className="ml-auto size-4 text-soft" /></Link></li>)}</ul>
        </nav>
      ) : null}
    </>
  );
}

const AccountIcon = ({ signedIn }: { signedIn: boolean }) => (signedIn ? <UserRound /> : <LogIn />);

"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";

const LINKS = [["/products", "Products"], ["/pricing", "Prices"], ["/work", "Work"]] as const;

export function SiteNav({ user, basket }: { user: { name: string; admin: boolean } | null; basket: number }) {
  const path = usePathname();
  const [open, setOpen] = useState(false);
  useEffect(() => setOpen(false), [path]);
  const links: (readonly [string, string])[] = [...LINKS, ...(user?.admin ? [["/admin", "Production"] as const] : [])];
  const isHere = (href: string) => path === href || path.startsWith(`${href}/`);
  const account = user ? <Link href="/account" aria-current={isHere("/account") ? "page" : undefined} className="rounded-md px-3 py-2.5 font-semibold hover:bg-ink/5 aria-[current=page]:underline aria-[current=page]:decoration-accent aria-[current=page]:decoration-2 aria-[current=page]:underline-offset-8">My account</Link>
    : <Link href="/login" className="rounded-md px-3 py-2.5 font-semibold hover:bg-ink/5">Log in</Link>;
  return (
    <>
      <nav aria-label="Main" className="ml-6 hidden flex-1 items-center gap-1 md:flex">
        {links.map(([href, name]) => <Link key={href} href={href} aria-current={isHere(href) ? "page" : undefined} className="rounded-md px-3 py-2.5 font-semibold hover:bg-ink/5 aria-[current=page]:underline aria-[current=page]:decoration-accent aria-[current=page]:decoration-2 aria-[current=page]:underline-offset-8">{name}</Link>)}
      </nav>
      <div className="ml-auto flex items-center gap-1">
        <div className="hidden md:block">{account}</div>
        <Link href="/basket" className="flex min-h-11 items-center gap-2 rounded-md px-3 font-semibold hover:bg-ink/5" aria-label={`Basket, ${basket} item${basket === 1 ? "" : "s"}`}>
          Basket{basket ? <span className="grid h-6 min-w-6 place-items-center rounded-full bg-accent px-1.5 text-sm font-bold text-white tabular-nums">{basket}</span> : null}
        </Link>
        <button type="button" className="grid size-11 place-items-center rounded-md hover:bg-ink/5 md:hidden" aria-expanded={open} aria-controls="mobile-nav" aria-label={open ? "Close menu" : "Open menu"} onClick={() => setOpen(!open)}>
          <svg width="22" height="22" viewBox="0 0 22 22" aria-hidden="true" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round">{open ? <path d="M5 5l12 12M17 5L5 17" /> : <path d="M3 7h16M3 15h16" />}</svg>
        </button>
      </div>
      {open ? (
        <nav id="mobile-nav" aria-label="Main" className="absolute inset-x-0 top-full border-b border-line bg-paper px-4 pb-5 pt-1 md:hidden">
          {[...links, user ? (["/account", "My account"] as const) : (["/login", "Log in"] as const)].map(([href, name]) => <Link key={href} href={href} aria-current={isHere(href) ? "page" : undefined} className="block border-b border-line py-3.5 font-display text-2xl font-extrabold tracking-tight aria-[current=page]:text-accent-deep">{name}</Link>)}
        </nav>
      ) : null}
    </>
  );
}

"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import type { ReactNode } from "react";

/** Tabs for the account and production areas. The first link is the section's home. */
export function SectionNav({ links, label }: { links: [href: string, name: string, icon: ReactNode][]; label: string }) {
  const path = usePathname();
  return <nav aria-label={label} className="-mb-px flex gap-1 overflow-x-auto [scrollbar-width:none]">{links.map(([href, name, icon], i) => {
    const here = i === 0 ? path === href : path.startsWith(href);
    return <Link key={href} href={href} aria-current={here ? "page" : undefined} className="group flex min-h-12 shrink-0 items-center gap-2 border-b-4 border-transparent px-3 font-semibold text-soft transition-colors hover:border-ink/20 hover:text-ink aria-[current=page]:border-accent aria-[current=page]:text-ink [&_svg]:size-4.5 [&_svg]:transition-transform hover:[&_svg]:-translate-y-0.5 aria-[current=page]:[&_svg]:text-accent">{icon}{name}</Link>; })}</nav>;
}

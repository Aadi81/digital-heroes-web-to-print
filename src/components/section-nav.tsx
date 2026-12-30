"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

/** Tabs for the account and production areas. The first link is the section's home. */
export function SectionNav({ links, label }: { links: [string, string][]; label: string }) {
  const path = usePathname();
  return <nav aria-label={label} className="-mb-px flex gap-1 overflow-x-auto [scrollbar-width:none]">{links.map(([href, name], i) => {
    const here = i === 0 ? path === href : path.startsWith(href);
    return <Link key={href} href={href} aria-current={here ? "page" : undefined} className="flex min-h-11 shrink-0 items-center border-b-4 border-transparent px-3 font-semibold text-soft hover:text-ink aria-[current=page]:border-accent aria-[current=page]:text-ink">{name}</Link>; })}</nav>;
}

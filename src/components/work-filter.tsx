"use client";

import { LayoutGrid } from "lucide-react";
import { useSearchParams } from "next/navigation";
import type { ReactNode } from "react";
import { DivisionIcon } from "./icons";

interface Props { divisions: { slug: string; name: string }[]; children: ReactNode }

/** Filters the gallery in the browser. The choice stays in the address, so it can be shared. */
export function WorkFilter(props: Props) { return <WorkView {...props} family={useSearchParams().get("family")} />; }

export function WorkView({ divisions, children, family = null }: Props & { family?: string | null }) {
  const selected = divisions.find((d) => d.slug === family)?.slug;
  const chip = (slug: string | undefined, name: string, icon: ReactNode) => (
    <a key={name} href={slug ? `/work?family=${slug}` : "/work"} className="chip shrink-0" aria-current={selected === slug ? "page" : undefined}
      onClick={(e) => { if (e.metaKey || e.ctrlKey || e.shiftKey) return; e.preventDefault(); window.history.pushState(null, "", e.currentTarget.href); }}>{icon}{name}</a>);
  return (
    <>
      <nav aria-label="Product family" className="-mx-4 mb-7 flex gap-2 overflow-x-auto px-4 [scrollbar-width:none] sm:mx-0 sm:flex-wrap sm:px-0">
        {chip(undefined, "All work", <LayoutGrid />)}{divisions.map((d) => chip(d.slug, d.name, <DivisionIcon slug={d.slug} />))}
      </nav>
      {selected ? <style>{`#work-items li:not([data-family="${selected}"]){display:none}`}</style> : null}
      <div id="work-items">{children}</div>
    </>
  );
}

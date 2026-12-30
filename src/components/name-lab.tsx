"use client";

import Link from "next/link";
import { useDeferredValue, useMemo, useState } from "react";
import type { HubTile } from "@/lib/hub";
import { mockupSvg } from "@/lib/print/mockup";
import { useFonts } from "./use-fonts";

/**
 * The product hub. Visitors type a name and all six divisions typeset it live with the
 * real print engine. The first paint is server-rendered; fonts load on first use.
 */
export function NameLab({ tiles, initial, initialName }: { tiles: HubTile[]; initial: string[]; initialName: string }) {
  const [name, setName] = useState(initialName);
  const [active, setActive] = useState(false);
  const { fonts } = useFonts(active);
  const shown = useDeferredValue(name.trim() || initialName);
  const art = useMemo(() => (fonts ? tiles.map((tile, i) => mockupSvg({ uid: `lab${i}`, doc: tile.doc, config: tile.config, params: tile.product.params, fonts, row: { name: shown } })) : initial), [fonts, shown, tiles, initial]);
  return (
    <>
      <section className="wrap grid items-end gap-x-12 gap-y-6 pb-8 pt-10 sm:pt-14 lg:grid-cols-[1.15fr_1fr] lg:pb-10">
        <h1 className="text-[clamp(2.9rem,9.5vw,6.75rem)] font-black leading-[0.9] tracking-[-0.045em]">Put your name on it.</h1>
        <div className="max-w-xl lg:pb-2">
          <label htmlFor="lab-name" className="mb-2 block text-lg leading-snug">Type a name and six print divisions set it for you. What you see is what goes to press.</label>
          <input id="lab-name" value={name} maxLength={22} autoComplete="off" spellCheck={false} onFocus={() => setActive(true)} onPointerEnter={() => setActive(true)}
            onChange={(e) => { setActive(true); setName(e.target.value); }}
            className="w-full border-0 border-b-4 border-ink bg-transparent px-0 py-2 font-display text-3xl font-extrabold tracking-tight caret-accent focus:border-accent focus:outline-none sm:text-4xl" />
        </div>
      </section>
      <nav aria-label="Product divisions" className="wrap grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-3">
        {tiles.map((tile, i) => (
          <Link key={tile.slug} href={tile.href} className="tile settle group flex flex-col overflow-hidden rounded-xl bg-sheet" style={{ "--i": i } as React.CSSProperties}>
            <div className="grid aspect-square place-items-center p-3 sm:aspect-[4/3] sm:p-6"><div className="art tile-art size-full" dangerouslySetInnerHTML={{ __html: art[i] }} /></div>
            <div className="mt-auto border-t border-line p-3 sm:px-5 sm:py-4">
              <h2 className="text-base leading-tight group-hover:text-accent-deep sm:text-xl">{tile.name}</h2>
              <p className="mt-1 hidden text-sm text-soft sm:block">{tile.blurb}</p>
            </div>
          </Link>
        ))}
      </nav>
    </>
  );
}

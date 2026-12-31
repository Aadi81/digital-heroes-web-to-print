"use client";

import { ArrowRight, Calculator, Keyboard, Package } from "lucide-react";
import Link from "next/link";
import { useDeferredValue, useEffect, useMemo, useRef, useState } from "react";
import type { HubTile } from "@/lib/hub";
import { mockupSvg } from "@/lib/print/mockup";
import { DivisionIcon } from "./icons";
import { useFonts } from "./use-fonts";

const DEMO = ["Team Rhino", "Kabir", "Meera"];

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
  // Once, on a fast connection, the page types a few names itself to show what the box does.
  // It stops for good as soon as the visitor touches the page.
  const mine = useRef(false);
  const [demo, setDemo] = useState(false);
  useEffect(() => {
    const net = (navigator as Navigator & { connection?: { saveData?: boolean; effectiveType?: string } }).connection;
    if (matchMedia("(prefers-reduced-motion: reduce)").matches || net?.saveData || (net?.effectiveType && net.effectiveType !== "4g")) return;
    const start = setTimeout(() => { if (!mine.current && scrollY < innerHeight) { setActive(true); setDemo(true); } }, 1600);
    const stop = () => { mine.current = true; setDemo(false); };
    const events = ["pointerdown", "keydown", "wheel", "touchstart"] as const;
    events.forEach((e) => addEventListener(e, stop, { passive: true, once: true }));
    return () => { clearTimeout(start); events.forEach((e) => removeEventListener(e, stop)); };
  }, []);
  useEffect(() => {
    if (!demo || !fonts) return;
    const frames: [string, number][] = [];
    let last = initialName;
    for (const next of [...DEMO, initialName]) {
      for (let i = last.length - 1; i >= 1; i--) frames.push([last.slice(0, i), 35]);
      for (let i = 1; i <= next.length; i++) frames.push([next.slice(0, i), i === next.length ? 1300 : 85]);
      last = next;
    }
    let timer: ReturnType<typeof setTimeout>, at = 0;
    const step = () => { if (at >= frames.length) return setDemo(false); const [text, wait] = frames[at++]; setName(text); timer = setTimeout(step, wait); };
    step();
    return () => clearTimeout(timer);
  }, [demo, fonts, initialName]);
  return (
    <>
      <section className="wrap grid items-end gap-x-12 gap-y-6 pb-8 pt-10 sm:pt-14 lg:grid-cols-[1.15fr_1fr] lg:pb-10">
        <h1 className="text-[clamp(2.9rem,9.5vw,6.75rem)] font-black leading-[0.9] tracking-[-0.045em]">Put your name on it.</h1>
        <div className="max-w-xl lg:pb-2">
          <label htmlFor="lab-name" className="mb-2 block text-lg leading-snug"><Keyboard className="mr-2 inline size-5 -translate-y-px text-accent" />Type a name and six print divisions set it for you. What you see is what goes to press.</label>
          <input id="lab-name" value={name} maxLength={22} autoComplete="off" spellCheck={false} onFocus={() => setActive(true)} onPointerEnter={() => setActive(true)}
            onChange={(e) => { setActive(true); setName(e.target.value); }}
            className="w-full border-0 border-b-4 border-ink bg-transparent px-0 py-2 font-display text-3xl font-extrabold tracking-tight caret-accent focus:border-accent focus:outline-none sm:text-4xl" />
          <div className="mt-6 flex flex-wrap gap-2"><Link href="/products" className="btn btn-primary"><Package />Choose a product<ArrowRight className="go" /></Link><Link href="/pricing" className="btn btn-quiet"><Calculator />Check a price</Link></div>
        </div>
      </section>
      <nav aria-label="Product divisions" className="wrap grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-3">
        {tiles.map((tile, i) => (
          <Link key={tile.slug} href={tile.href} className="tile settle group flex flex-col overflow-hidden rounded-xl bg-sheet" style={{ "--i": i } as React.CSSProperties}>
            <div className="grid aspect-square place-items-center p-3 sm:aspect-[4/3] sm:p-6"><div className="art tile-art size-full" dangerouslySetInnerHTML={{ __html: art[i] }} /></div>
            <div className="mt-auto border-t border-line p-3 sm:px-5 sm:py-4">
              <div className="flex items-center gap-2.5 sm:gap-3"><span className="tile-icon hidden size-10 shrink-0 place-items-center rounded-lg bg-paper sm:grid"><DivisionIcon slug={tile.slug} className="size-5" /></span><DivisionIcon slug={tile.slug} className="size-4 shrink-0 text-accent sm:hidden" /><h2 className="text-base leading-tight sm:text-xl">{tile.name}</h2><ArrowRight className="go ml-auto hidden size-5 shrink-0 text-accent sm:block" /></div>
              <p className="mt-2 hidden text-sm text-soft sm:block">{tile.blurb}</p>
            </div>
          </Link>
        ))}
      </nav>
    </>
  );
}

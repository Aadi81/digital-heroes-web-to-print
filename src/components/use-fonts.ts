"use client";

import { useEffect, useState } from "react";
import { PRINT_FONTS } from "@/lib/print/fonts";
import type { FontMap } from "@/lib/print/fit";

let cache: Promise<FontMap> | null = null;

/** Loads the print fonts once. opentype.js itself is only downloaded where artwork is edited live. */
export function loadFonts(): Promise<FontMap> {
  return (cache ??= (async () => {
    const { parse } = await import("opentype.js");
    return Object.fromEntries(await Promise.all(PRINT_FONTS.map(async (f) => {
      const response = await fetch(`/fonts/print/${f.file}`);
      if (!response.ok) throw new Error(`Font ${f.name} failed to load`);
      return [f.id, parse(await response.arrayBuffer())] as const;
    })));
  })().catch((e) => { cache = null; throw e; }));
}

export function useFonts(enabled = true): { fonts: FontMap | null; failed: boolean } {
  const [state, setState] = useState<{ fonts: FontMap | null; failed: boolean }>({ fonts: null, failed: false });
  useEffect(() => {
    if (!enabled) return;
    let live = true;
    loadFonts().then((fonts) => live && setState({ fonts, failed: false }), () => live && setState({ fonts: null, failed: true }));
    return () => { live = false; };
  }, [enabled]);
  return state;
}

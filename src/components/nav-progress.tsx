"use client";

import { usePathname, useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";

/** A thin bar that answers every click on a link at once, until the next page is on screen. */
export function NavProgress() {
  const path = usePathname(), query = useSearchParams().toString();
  const [busy, setBusy] = useState(false);
  useEffect(() => setBusy(false), [path, query]);
  useEffect(() => {
    const click = (e: MouseEvent) => {
      const link = (e.target as Element | null)?.closest?.("a");
      if (!link?.href || e.button || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || link.target || link.download) return;
      const to = new URL(link.href);
      if (to.origin !== location.origin || to.pathname.startsWith("/api/") || (to.pathname === location.pathname && to.search === location.search)) return;
      setBusy(true);
    };
    addEventListener("click", click, { capture: true });
    return () => removeEventListener("click", click, { capture: true });
  }, []);
  useEffect(() => {
    if (!busy) return;
    const stop = setTimeout(() => setBusy(false), 15000);
    return () => clearTimeout(stop);
  }, [busy]);
  return busy ? <div className="nav-progress print:hidden" data-pending="" role="progressbar" aria-label="Loading page" /> : null;
}

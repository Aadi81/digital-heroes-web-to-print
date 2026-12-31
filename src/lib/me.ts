"use client";

import { useEffect, useLayoutEffect, useSyncExternalStore } from "react";

/**
 * What the header needs to know about the visitor. Public pages are the same file for everyone,
 * served from the CDN, so this small part is filled in by the browser. It only decides what the
 * header shows: every page and API route checks permissions itself.
 */
export interface Me { admin: boolean; basket: number }

const KEY = "sixfold-me";
let me: Me | null = null, latest = 0;
const listeners = new Set<() => void>();
const signedIn = () => document.cookie.split("; ").some((c) => c.startsWith("sb-"));

function set(next: Me | null) {
  if (next?.admin === me?.admin && next?.basket === me?.basket) return;
  me = next;
  try { if (next) sessionStorage.setItem(KEY, JSON.stringify(next)); else sessionStorage.removeItem(KEY); } catch { /* Storage can be blocked. */ }
  listeners.forEach((l) => l());
}

/** Call after anything that changes the basket or the login. Visitors never cause a request. */
export async function refreshMe() {
  const call = ++latest;
  if (!signedIn()) return set(null);
  try {
    const response = await fetch("/api/me", { cache: "no-store" });
    if (response.ok && call === latest) set(await response.json());
  } catch { /* Offline: keep what is shown. */ }
}

export function useMe(): Me | null {
  // The last known state goes in before the first paint, so the header doesn't change under the visitor.
  useLayoutEffect(() => {
    if (me || !signedIn()) return;
    try { const saved = sessionStorage.getItem(KEY); if (saved) set(JSON.parse(saved)); } catch { /* Ignore a damaged value. */ }
  }, []);
  useEffect(() => { void refreshMe(); }, []);
  return useSyncExternalStore((l) => { listeners.add(l); return () => listeners.delete(l); }, () => me, () => null);
}

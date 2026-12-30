"use client";

import { useCallback, useState } from "react";

/** Undo and redo for the artwork. Continuous gestures share one step through `tag`. */
export function useHistory<T>(initial: T) {
  const [state, setState] = useState<{ past: T[]; now: T; future: T[]; tag?: string }>({ past: [], now: initial, future: [] });
  const set = useCallback((next: T | ((now: T) => T), tag?: string) => setState((s) => {
    const now = typeof next === "function" ? (next as (n: T) => T)(s.now) : next;
    if (now === s.now) return s;
    return tag && tag === s.tag ? { ...s, now, future: [] } : { past: [...s.past.slice(-60), s.now], now, future: [], tag };
  }), []);
  const reset = useCallback((now: T) => setState({ past: [], now, future: [] }), []);
  const undo = useCallback(() => setState((s) => (s.past.length ? { past: s.past.slice(0, -1), now: s.past[s.past.length - 1], future: [s.now, ...s.future] } : s)), []);
  const redo = useCallback(() => setState((s) => (s.future.length ? { past: [...s.past, s.now], now: s.future[0], future: s.future.slice(1) } : s)), []);
  return { value: state.now, set, reset, undo, redo, canUndo: state.past.length > 0, canRedo: state.future.length > 0 };
}

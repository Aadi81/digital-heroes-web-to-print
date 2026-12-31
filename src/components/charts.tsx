"use client";

import { useState } from "react";

export interface Bar { label: string; value: number; shown: string; detail: string }

/** One series, one hue. Hover, focus or tap a week for its numbers. */
export function ColumnChart({ bars, label }: { bars: Bar[]; label: string }) {
  const [active, setActive] = useState<number | null>(null);
  const max = Math.max(...bars.map((b) => b.value), 1), current = active === null ? null : bars[active];
  return (
    <div>
      <p className="mb-2 min-h-6 text-sm" role="status">{current ? <><strong>{current.label}: {current.shown}</strong>, {current.detail}</> : <span className="text-soft">Choose a week for its numbers.</span>}</p>
      <div className="flex h-48 items-stretch border-b border-ink/40" role="group" aria-label={label} onPointerLeave={() => setActive(null)}>
        {bars.map((b, i) => <button key={b.label} type="button" aria-label={`${b.label}: ${b.shown}, ${b.detail}`} onPointerEnter={() => setActive(i)} onFocus={() => setActive(i)} onClick={() => setActive(i)} className="flex min-w-0 flex-1 items-end px-px sm:px-[3px]"><span className="grow-y block w-full rounded-t bg-accent transition-[height,opacity]" style={{ "--i": i, height: `${(b.value / max) * 100}%`, minHeight: b.value ? 3 : 0, opacity: active === null || active === i ? 1 : 0.4 } as React.CSSProperties} /></button>)}
      </div>
      <div className="mt-1.5 flex justify-between text-sm text-soft"><span>{bars[0]?.label}</span><span>{bars.at(-1)?.label}</span></div>
    </div>
  );
}

/** Ranked bars with the value written on every row. */
export function RowChart({ bars }: { bars: Bar[] }) {
  const max = Math.max(...bars.map((b) => b.value), 1);
  return <ul className="space-y-3.5">{bars.map((b, i) => <li key={b.label}><div className="mb-1 flex justify-between gap-3 text-sm"><span className="font-semibold">{b.label}</span><span className="tabular-nums"><strong>{b.shown}</strong> <span className="text-soft">{b.detail}</span></span></div><div className="h-3"><div className="grow-x h-full rounded-r bg-accent" style={{ "--i": i, width: `${(b.value / max) * 100}%`, minWidth: b.value ? 3 : 0 } as React.CSSProperties} /></div></li>)}</ul>;
}

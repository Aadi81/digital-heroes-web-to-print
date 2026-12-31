"use client";

import { useId, useState } from "react";
import { configProblem, formatMoney, quote } from "@/lib/pricing";
import type { Config, Product, Shape } from "@/lib/types";

const SHAPE_NAME: Record<Shape, string> = { rect: "Square corners", rounded: "Rounded corners", circle: "Round or oval" };

/** A number box that lets people clear it and type, and only reports complete numbers. */
export function NumberInput({ value, onChange, ...props }: { value: number; onChange: (n: number) => void } & Omit<React.InputHTMLAttributes<HTMLInputElement>, "value" | "onChange">) {
  const [draft, setDraft] = useState<string | null>(null);
  return <input inputMode="decimal" className="field tabular-nums" {...props} value={draft ?? String(value)}
    onChange={(e) => { setDraft(e.target.value); const n = Number(e.target.value.replace(",", ".")); if (e.target.value.trim() && Number.isFinite(n)) onChange(n); }} onBlur={() => setDraft(null)} />;
}

/** Size, shape, material and options for any product. Everything shown comes from the product's parameters. */
export function ConfigFields({ product, config, onChange, compact = false }: { product: Product; config: Config; onChange: (c: Config) => void; compact?: boolean }) {
  const { size, shapes, materials, options } = product.params;
  const id = useId();
  const set = (patch: Partial<Config>) => onChange({ ...config, ...patch });
  return (
    <div className="space-y-5">
      <fieldset>
        <legend className="label">Size</legend>
        <div className="mb-3 flex flex-wrap gap-2">
          {size.presets.map((p) => <button type="button" key={p.name} className="chip" aria-pressed={config.w === p.w && config.h === p.h} onClick={() => set({ w: p.w, h: p.h })}>{p.name}</button>)}
        </div>
        <div className="grid grid-cols-[1fr_auto_1fr] items-end gap-2">
          <div><label className="mb-1 block text-sm text-soft" htmlFor={`${id}w`}>Width, {size.min_w}–{size.max_w} mm</label><NumberInput id={`${id}w`} value={config.w} onChange={(w) => set({ w })} /></div>
          <span className="pb-2.5 text-soft" aria-hidden="true">×</span>
          <div><label className="mb-1 block text-sm text-soft" htmlFor={`${id}h`}>Height, {size.min_h}–{size.max_h} mm</label><NumberInput id={`${id}h`} value={config.h} onChange={(h) => set({ h })} /></div>
        </div>
      </fieldset>
      {shapes.length > 1 ? (
        <fieldset><legend className="label">Shape</legend><div className="flex flex-wrap gap-2">
          {shapes.map((s) => <button type="button" key={s} className="chip" aria-pressed={config.shape === s} onClick={() => set({ shape: s })}><span aria-hidden="true" className={`mr-2 size-3.5 border-2 border-current ${s === "circle" ? "rounded-full" : s === "rounded" ? "rounded" : ""}`} />{SHAPE_NAME[s]}</button>)}
        </div></fieldset>
      ) : null}
      <fieldset>
        <legend className="label">Material</legend>
        <div className={`grid gap-2 ${compact ? "" : "sm:grid-cols-2"}`}>
          {materials.map((m) => (
            <button type="button" key={m.id} aria-pressed={config.material === m.id} onClick={() => set({ material: m.id })}
              className="flex min-h-14 items-center gap-3 rounded-md border border-ink/25 bg-sheet p-2.5 text-left transition hover:-translate-y-0.5 hover:border-ink hover:shadow-md aria-pressed:border-ink aria-pressed:ring-1 aria-pressed:ring-ink">
              <span className="size-9 shrink-0 rounded-sm border border-ink/15" style={{ background: m.colour }} />
              <span className="leading-tight"><span className="block text-sm font-bold">{m.name}</span><span className="text-sm text-soft">{m.note}</span></span>
            </button>
          ))}
        </div>
      </fieldset>
      {options.map((g) => (
        <fieldset key={g.id}><legend className="label">{g.name}</legend><div className="flex flex-wrap gap-2">
          {g.choices.map((c) => <button type="button" key={c.id} className="chip" aria-pressed={(config.options[g.id] ?? g.choices[0].id) === c.id} onClick={() => set({ options: { ...config.options, [g.id]: c.id } })}>
            {c.name}{c.add_pence ? <span className="ml-1.5 font-normal opacity-75">+{formatMoney(c.add_pence)}</span> : null}</button>)}
        </div></fieldset>
      ))}
    </div>
  );
}

/** Quantity with one-tap volume steps. */
export function QuantityField({ product, quantity, onChange }: { product: Product; quantity: number; onChange: (n: number) => void }) {
  const id = useId();
  return (
    <div>
      <label className="label" htmlFor={id}>Quantity</label>
      <NumberInput id={id} value={quantity} onChange={(n) => onChange(Math.round(n))} />
      <div className="mt-2 flex flex-wrap gap-2">
        {product.tiers.map((t) => <button type="button" key={t.min_qty} className="chip" aria-pressed={quantity === t.min_qty} onClick={() => onChange(t.min_qty)}>
          {t.min_qty.toLocaleString("en-IN")}<span className="ml-1.5 font-normal opacity-75">−{t.discount_pct}%</span></button>)}
      </div>
    </div>
  );
}

/** The whole price, GST included, with every part of it visible. */
export function PriceBreakdown({ product, config, quantity }: { product: Product; config: Config; quantity: number }) {
  const problem = configProblem(product, config, quantity);
  if (problem) return <p role="status" className="rounded-md bg-warn/10 px-3 py-2.5 font-semibold text-warn">{problem}</p>;
  const q = quote(product, config, quantity);
  const row = (name: string, value: string, strong = false) => <div className={`flex justify-between gap-4 py-1.5 ${strong ? "font-bold" : ""}`}><dt>{name}</dt><dd className="tabular-nums">{value}</dd></div>;
  return (
    <div aria-live="polite">
      <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-1">
        <p><span key={q.grossPence} className="tick font-display text-4xl font-extrabold tabular-nums tracking-tight">{formatMoney(q.grossPence)}</span><span className="block text-sm text-soft">Total, GST and delivery in India included</span></p>
        <p className="font-bold tabular-nums">{formatMoney(q.unitGrossPence)} each</p>
      </div>
      <dl className="mt-3 divide-y divide-line border-t border-line text-sm">
        {row(`${quantity.toLocaleString("en-IN")} × ${formatMoney(q.unitNet)}`, formatMoney(q.netPence - q.setupPence + q.discountPence))}
        {q.discountPence ? row(`Volume discount, ${q.discountPct}%`, `−${formatMoney(q.discountPence)}`, true) : null}
        {q.setupPence ? row("Set-up, once per design", formatMoney(q.setupPence)) : null}
        {row(`GST at ${q.gstRate}%`, formatMoney(q.vatPence))}
      </dl>
      {q.nextTier ? <p className="mt-2 text-sm text-soft">Order {q.nextTier.min_qty.toLocaleString("en-IN")} or more and save {q.nextTier.discount_pct}%.</p> : null}
    </div>
  );
}

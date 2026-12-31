"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { api } from "@/lib/api";
import { defaultConfig } from "@/lib/pricing";
import type { DesignDoc, Division, Product } from "@/lib/types";
import { GST_RATES } from "@/lib/gst";
import { NumberInput, PriceBreakdown } from "./configurator";
import { ErrorNote } from "./ui";

/** Price, limits and discounts for one product, with a live price check. */
export function ProductEditor({ product, divisions, designs }: { product: Product; divisions: Division[]; designs: { id: string; name: string; doc: DesignDoc }[] }) {
  const router = useRouter();
  const [p, setP] = useState(product), [test, setTest] = useState(100);
  const [busy, setBusy] = useState(false), [error, setError] = useState<string>(), [ok, setOk] = useState<string>();
  const [copy, setCopy] = useState({ name: "", fileCode: "", division: product.division_slug }), [template, setTemplate] = useState({ designId: "", name: "" });
  const run = async (work: () => Promise<unknown>, done: string) => { setBusy(true); setError(undefined); setOk(undefined); try { await work(); setOk(done); router.refresh(); } catch (e) { setError((e as Error).message); } finally { setBusy(false); } };
  const change = (patch: Partial<Product>) => { setP({ ...p, ...patch }); setOk(undefined); };
  const num = (label: string, value: number, set: (n: number) => void) => <label className="block"><span className="label">{label}</span><NumberInput value={value} onChange={set} /></label>;
  const params = (patch: Partial<Product["params"]>) => change({ params: { ...p.params, ...patch } }), size = (patch: Partial<Product["params"]["size"]>) => params({ size: { ...p.params.size, ...patch } }), price = (patch: Partial<Product["price"]>) => change({ price: { ...p.price, ...patch } });
  const save = () => run(() => api(`/api/admin/products/${p.id}`, { method: "PATCH", body: {
    name: p.name, blurb: p.blurb, active: p.active, gst_rate: p.gst_rate, size: { min_w: p.params.size.min_w, max_w: p.params.size.max_w, min_h: p.params.size.min_h, max_h: p.params.size.max_h },
    bleed_mm: p.params.bleed_mm, safe_mm: p.params.safe_mm, dpi: p.params.dpi, min_font_pt: p.params.min_font_pt, max_font_pt: p.params.max_font_pt,
    price: { setup_pence: p.price.setup_pence, base_pence: p.price.base_pence, per_cm2_pence: p.price.per_cm2_pence, min_qty: p.price.min_qty }, tiers: p.tiers, materials: p.params.materials.map(({ id, factor }) => ({ id, factor })) } }), "Saved. New prices are live.");
  const addTemplate = () => run(async () => {
    const design = designs.find((d) => d.id === template.designId);
    if (!design) throw new Error("Choose a design first.");
    // Positions become fractions of the print area, so the template fits any size.
    const cfg = (design as unknown as { config: { w: number; h: number } }).config, s = product.params.safe_mm, w = cfg.w - 2 * s, h = cfg.h - 2 * s;
    await api(`/api/admin/products/${p.id}`, { method: "PUT", body: { action: "add", name: template.name, doc: { ...design.doc, elements: design.doc.elements.map((e) => ({ ...e, x: (e.x - s) / w, y: (e.y - s) / h, w: e.w / w, h: e.h / h })) } } });
    setTemplate({ designId: "", name: "" });
  }, "Template added.");
  return (
    <div className="grid gap-5 xl:grid-cols-[1.6fr_1fr] xl:items-start">
      <div className="space-y-5">
        <section className="panel space-y-4"><h2 className="text-2xl">Details</h2><label className="block"><span className="label">Name</span><input className="field" value={p.name} onChange={(e) => change({ name: e.target.value })} /></label><label className="block"><span className="label">Description</span><input className="field" value={p.blurb} onChange={(e) => change({ blurb: e.target.value })} /></label><label className="flex min-h-11 items-center gap-3 font-semibold"><input type="checkbox" className="size-5 accent-accent" checked={p.active} onChange={(e) => change({ active: e.target.checked })} />On sale</label></section>
        <section className="panel space-y-4"><h2 className="text-2xl">Price, before GST</h2><div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">{num("Set-up, ₹", p.price.setup_pence / 100, (n) => price({ setup_pence: Math.round(n * 100) }))}{num("Each, ₹", p.price.base_pence / 100, (n) => price({ base_pence: +(n * 100).toFixed(3) }))}{num("Per cm², ₹", +(p.price.per_cm2_pence / 100).toFixed(6), (n) => price({ per_cm2_pence: +(n * 100).toFixed(4) }))}{num("Smallest order", p.price.min_qty, (n) => price({ min_qty: Math.round(n) }))}</div>
          <fieldset><legend className="label">GST rate</legend><div className="flex flex-wrap gap-2">{GST_RATES.map((r) => <button key={r} type="button" className="chip" aria-pressed={p.gst_rate === r} onClick={() => change({ gst_rate: r })}>{r}%</button>)}</div>
            <p className="mt-1.5 text-sm text-soft">Added to the price above. New orders use the new rate, and past orders keep theirs. India withdrew the 12% rate for most goods on 22 September 2025, so check the right rate with your accountant.</p></fieldset>
          <h3 className="pt-2 text-lg">Material multipliers</h3><div className="grid gap-4 sm:grid-cols-3">{p.params.materials.map((m, i) => <div key={m.id}>{num(m.name, m.factor, (n) => params({ materials: p.params.materials.map((x, k) => (k === i ? { ...x, factor: n } : x)) }))}</div>)}</div>
          <h3 className="pt-2 text-lg">Volume discounts</h3><ul className="space-y-2">{p.tiers.map((t, i) => <li key={i} className="grid grid-cols-[1fr_1fr_auto] items-end gap-3">{num("From quantity", t.min_qty, (n) => change({ tiers: p.tiers.map((x, k) => (k === i ? { ...x, min_qty: Math.round(n) } : x)) }))}{num("Discount, %", t.discount_pct, (n) => change({ tiers: p.tiers.map((x, k) => (k === i ? { ...x, discount_pct: n } : x)) }))}<button type="button" className="btn btn-quiet px-3" onClick={() => change({ tiers: p.tiers.filter((_, k) => k !== i) })}>Remove</button></li>)}</ul><button type="button" className="btn btn-quiet" onClick={() => { const last = p.tiers.at(-1); change({ tiers: [...p.tiers, { min_qty: (last?.min_qty ?? 50) * 2, discount_pct: Math.min(60, (last?.discount_pct ?? 5) + 5) }] }); }}>Add a discount</button></section>
        <section className="panel space-y-4"><h2 className="text-2xl">Size and print limits</h2><div className="grid grid-cols-2 gap-4 lg:grid-cols-4">{num("Min width, mm", p.params.size.min_w, (n) => size({ min_w: n }))}{num("Max width, mm", p.params.size.max_w, (n) => size({ max_w: n }))}{num("Min height, mm", p.params.size.min_h, (n) => size({ min_h: n }))}{num("Max height, mm", p.params.size.max_h, (n) => size({ max_h: n }))}{num("Bleed, mm", p.params.bleed_mm, (n) => params({ bleed_mm: n }))}{num("Safe margin, mm", p.params.safe_mm, (n) => params({ safe_mm: n }))}{num("Output dpi", p.params.dpi, (n) => params({ dpi: Math.round(n) }))}<span />{num("Smallest text, pt", p.params.min_font_pt, (n) => params({ min_font_pt: n }))}{num("Largest text, pt", p.params.max_font_pt, (n) => params({ max_font_pt: n }))}</div></section>
      </div>
      <div className="space-y-5 xl:sticky xl:top-24">
        <section className="panel space-y-4"><h2 className="text-2xl">Price check</h2>{num("Quantity", test, (n) => setTest(Math.round(n)))}<PriceBreakdown product={p} config={defaultConfig(p)} quantity={test} /><ErrorNote>{error}</ErrorNote><p role="status" className="font-semibold text-good">{ok}</p><button type="button" className="btn btn-primary w-full" disabled={busy} onClick={save}>{busy ? "Saving…" : "Save product"}</button></section>
        <section className="panel space-y-4"><h2 className="text-2xl">Templates</h2><ul className="divide-y divide-line">{product.templates.map((t) => <li key={t.id} className="flex items-center justify-between gap-3 py-2"><span className={t.active ? "font-semibold" : "text-soft"}>{t.name}{t.active ? "" : ", hidden"}</span><button type="button" className="link min-h-11 text-sm" disabled={busy} onClick={() => run(() => api(`/api/admin/products/${p.id}`, { method: "PUT", body: { action: "toggle", templateId: t.id, active: !t.active } }), t.active ? "Template hidden." : "Template shown.")}>{t.active ? "Hide" : "Show"}</button></li>)}</ul>
          {designs.length ? <div className="space-y-3 border-t border-line pt-4"><label className="block"><span className="label">New template from your saved design</span><select className="field" value={template.designId} onChange={(e) => setTemplate({ ...template, designId: e.target.value })}><option value="">Choose a design</option>{designs.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}</select></label><label className="block"><span className="label">Template name</span><input className="field" value={template.name} onChange={(e) => setTemplate({ ...template, name: e.target.value })} /></label><button type="button" className="btn btn-quiet" disabled={busy} onClick={addTemplate}>Add template</button></div> : <p className="text-sm text-soft">To add one, design it for this product, save it, and come back here.</p>}</section>
        <section className="panel space-y-3"><h2 className="text-2xl">Copy this product</h2><p className="text-sm text-soft">The copy starts hidden, so you can set it up first.</p><label className="block"><span className="label">Name</span><input className="field" value={copy.name} onChange={(e) => setCopy({ ...copy, name: e.target.value })} /></label><label className="block"><span className="label">Code for file names</span><input className="field" placeholder="Wristband" value={copy.fileCode} onChange={(e) => setCopy({ ...copy, fileCode: e.target.value })} /></label><label className="block"><span className="label">Division</span><select className="field" value={copy.division} onChange={(e) => setCopy({ ...copy, division: e.target.value })}>{divisions.map((d) => <option key={d.slug} value={d.slug}>{d.name}</option>)}</select></label><button type="button" className="btn btn-quiet w-full" disabled={busy} onClick={() => run(async () => { const { id } = await api<{ id: string }>(`/api/admin/products/${p.id}`, { body: copy }); router.push(`/admin/products/${id}`); }, "Copied.")}>Make a copy</button></section>
      </div>
    </div>
  );
}

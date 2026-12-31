"use client";

import { ChevronLeft, ChevronRight, Circle, Eye, FileUp, Grid2x2, Hash, ImagePlus, PaintBucket, PencilRuler, Redo2, Ruler, Save, ShoppingBag, Square, Table2, Type, Undo2, UserRound } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ConfigFields, NumberInput, PriceBreakdown, QuantityField } from "@/components/configurator";
import { LiveArt } from "@/components/live-art";
import { Dialog, ErrorNote } from "@/components/ui";
import { useFonts } from "@/components/use-fonts";
import { refreshMe } from "@/lib/me";
import { api, ApiError, uploadArtwork } from "@/lib/api";
import { configProblem, formatMoney, quote } from "@/lib/pricing";
import { placeTemplate, printArea, pullInside, rescale } from "@/lib/print/geometry";
import { docPlaceholders, hasErrors, preflight, readiness } from "@/lib/print/preflight";
import { SAMPLE_ROW } from "@/lib/print/mockup";
import type { Config, DesignDoc, DesignElement, Product, UploadedArtwork, VarRow } from "@/lib/types";
import { DataPanel } from "./data-panel";
import { BackgroundPanel, Inspector } from "./inspector";
import { Stage } from "./stage";
import { useHistory } from "./use-history";

export interface DesignerInit {
  config: Config; quantity: number; doc: DesignDoc | null; rows: VarRow[]; name: string; templateId?: string; mode: "design" | "upload";
  designId?: string; urls: Record<string, string>;
}
interface Draft { config: Config; quantity: number; doc: DesignDoc; rows: VarRow[]; name: string }

const newId = () => Math.random().toString(36).slice(2, 10);
const EMPTY_UPLOAD: DesignDoc = { background: { style: "none", a: "#FFFFFF", b: "#FFFFFF", ratio: 0.25 }, elements: [] };
type Tab = "edit" | "background" | "data" | "size";

export function Designer({ product, init, signedIn, revise }: { product: Product; init: DesignerInit; signedIn: boolean; revise?: { itemId: string; orderId: string; orderNo: string; line: number; returnTo: string } }) {
  const router = useRouter();
  const { params } = product;
  const { fonts, failed } = useFonts();
  const [config, setConfig] = useState(init.config);
  const [quantity, setQuantity] = useState(init.quantity);
  const [copies, setCopies] = useState(init.rows.length ? Math.max(1, Math.round(init.quantity / init.rows.length)) : 1);
  const [rows, setRows] = useState(init.rows);
  const [name, setName] = useState(init.name);
  const [designId, setDesignId] = useState(init.designId);
  const [urls, setUrls] = useState(init.urls);
  const [mode, setMode] = useState(init.mode);
  const [selected, setSelected] = useState<string | null>(null);
  const [tab, setTab] = useState<Tab>("edit");
  const [preview, setPreview] = useState(false);
  const [rowIndex, setRowIndex] = useState(0);
  const [busy, setBusy] = useState<"" | "save" | "basket" | "upload" | "revise">("");
  const [error, setError] = useState<string>();
  const [saved, setSaved] = useState<string>();
  const [askLogin, setAskLogin] = useState(false);
  const file = useRef<HTMLInputElement>(null);
  const area = printArea(config, params);

  const fromTemplate = useCallback((id?: string): DesignDoc => {
    const t = product.templates.find((x) => x.id === id) ?? product.templates[0];
    if (!t) return { ...EMPTY_UPLOAD, elements: [] };
    return { ...t.doc, elements: placeTemplate(t.doc.elements, printArea(init.config, params), newId) };
  }, [product.templates, init.config, params]);
  const history = useHistory<DesignDoc>(init.doc ?? (init.mode === "upload" ? EMPTY_UPLOAD : fromTemplate(init.templateId)));
  const doc = history.value;
  const { set: setDoc, reset } = history;

  // Drafts survive the trip to the login page.
  const draftKey = `sixfold-draft:${product.slug}`;
  useEffect(() => {
    if (!new URLSearchParams(window.location.search).has("resume")) return;
    try {
      const draft = JSON.parse(localStorage.getItem(draftKey) ?? "null") as Draft | null;
      if (draft && !configProblem(product, draft.config)) { setConfig(draft.config); setQuantity(draft.quantity); setRows(draft.rows); setName(draft.name); reset(draft.doc); if (draft.rows.length) setCopies(Math.max(1, Math.round(draft.quantity / draft.rows.length))); }
    } catch { /* A damaged draft is ignored. */ }
    localStorage.removeItem(draftKey);
  }, [draftKey, product, reset]);

  const fields = useMemo(() => docPlaceholders(doc), [doc]);
  const activeRows = fields.length && !doc.upload ? rows : [];
  const count = activeRows.length ? activeRows.length * copies : quantity;
  const row = fields.length ? activeRows[Math.min(rowIndex, activeRows.length - 1)] ?? SAMPLE_ROW : undefined;
  const sizeProblem = configProblem(product, config);
  const checks = useMemo(() => (fonts && !sizeProblem && (mode === "design" || doc.upload) ? preflight(doc, config, params, fonts, activeRows) : []), [fonts, sizeProblem, mode, doc, config, params, activeRows]);
  const score = readiness(checks);
  const blocked = !checks.length || hasErrors(checks);
  const orderProblem = configProblem(product, config, count);
  const element = doc.elements.find((e) => e.id === selected) ?? null;

  const changeElement = useCallback((el: DesignElement, tag?: string) => { setSaved(undefined); setDoc((d) => ({ ...d, elements: d.elements.map((e) => (e.id === el.id ? el : e)) }), tag); }, [setDoc]);
  const remove = useCallback((id: string) => { setDoc((d) => ({ ...d, elements: d.elements.filter((e) => e.id !== id) })); setSelected(null); }, [setDoc]);
  const add = (el: DesignElement) => { const placed = pullInside(el, area); setDoc((d) => ({ ...d, elements: [...d.elements, placed] })); setSelected(placed.id); setTab("edit"); };
  const addText = (content: string) => add({ id: newId(), type: "text", content, font: "poppins-semibold", color: params.inks[0], align: "center", x: area.x + area.w * 0.15, y: area.y + area.h * 0.4, w: area.w * 0.7, h: area.h * 0.2 });
  const addShape = (shape: "rect" | "ellipse") => add({ id: newId(), type: "shape", shape, color: params.inks[Math.min(2, params.inks.length - 1)], x: area.x + area.w * 0.35, y: area.y + area.h * 0.35, w: Math.min(area.w, area.h) * 0.3, h: Math.min(area.w, area.h) * 0.3 });
  const changeConfig = (next: Config) => {
    // Artwork follows the size, and only valid sizes ever reach it.
    if (!configProblem(product, next)) setDoc((d) => ({ ...d, elements: rescale(d.elements, printArea(configProblem(product, config) ? init.config : config, params), printArea(next, params)) }), "config");
    setConfig(next);
  };

  // Undo and redo from the keyboard, except while typing.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!(e.metaKey || e.ctrlKey) || e.key.toLowerCase() !== "z" || /INPUT|TEXTAREA|SELECT/.test((e.target as Element).tagName)) return;
      e.preventDefault(); (e.shiftKey ? history.redo : history.undo)();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [history.undo, history.redo]);

  const needLogin = () => {
    const draft: Draft = { config, quantity: count, doc, rows, name };
    try { localStorage.setItem(draftKey, JSON.stringify(draft)); } catch { /* Storage full or blocked: they start again after login. */ }
    setAskLogin(true);
  };
  const guard = async (kind: typeof busy, work: () => Promise<void>) => {
    if (!signedIn) return needLogin();
    setBusy(kind); setError(undefined); setSaved(undefined);
    try { await work(); } catch (e) { if (e instanceof ApiError && e.status === 401) needLogin(); else setError((e as Error).message); } finally { setBusy(""); }
  };

  const save = async () => {
    const body = { productId: product.id, name: name.trim() || product.name, config, doc, rows: activeRows };
    const design = await api<{ id: string }>(designId ? `/api/designs/${designId}` : "/api/designs", { method: designId ? "PUT" : "POST", body });
    setDesignId(design.id);
    window.history.replaceState(null, "", `/design/${product.slug}?design=${design.id}&qty=${count}`);
    return design.id;
  };
  const upload = (f: File) => guard("upload", async () => {
    const up = await uploadArtwork(f, revise?.orderId);
    setUrls((u) => ({ ...u, [up.preview]: up.url }));
    if (mode === "upload") {
      const artwork: UploadedArtwork = { path: up.path, preview: up.preview, name: f.name.slice(0, 200), mime: up.mime, pxW: up.pxW, pxH: up.pxH, mmW: up.mmW, mmH: up.mmH };
      setDoc({ ...EMPTY_UPLOAD, upload: artwork });
    } else {
      // Logos start at 45% of the print area, or smaller when the file has few pixels.
      const fit = Math.min((area.w * 0.45) / up.pxW, (area.h * 0.45) / up.pxH, 25.4 / 200);
      const w = Math.max(up.pxW * fit, 4), h = (w * up.pxH) / up.pxW;
      add({ id: newId(), type: "image", path: up.preview, name: f.name.slice(0, 200), pxW: up.pxW, pxH: up.pxH, w, h, x: area.x + (area.w - w) / 2, y: area.y + (area.h - h) / 2 });
    }
  });
  const tabIcon = { edit: mode === "upload" ? <FileUp /> : <PencilRuler />, background: <PaintBucket />, data: <Table2 />, size: <Ruler /> };
  const switchMode = (next: "design" | "upload") => { if (next === mode) return; setMode(next); setSelected(null); setTab("edit"); setDoc(next === "upload" ? EMPTY_UPLOAD : fromTemplate()); };

  const tabs: [Tab, string][] = mode === "upload" ? [["edit", "File"], ...(revise ? [] : ([["size", "Size"]] as [Tab, string][]))]
    : [["edit", "Edit"], ["background", "Background"], ...(params.variable_data ? ([["data", "CSV data"]] as [Tab, string][]) : []), ...(revise ? [] : ([["size", "Size"]] as [Tab, string][]))];
  const price = orderProblem ? null : quote(product, config, count);
  const shownConfig = sizeProblem ? init.config : config;
  const here = `/design/${product.slug}?resume=1${mode === "upload" ? "&mode=upload" : ""}`;

  return (
    <div className="wrap max-w-[100rem] pb-32 pt-4 lg:pb-10">
      <div className="mb-4 flex flex-wrap items-center gap-x-4 gap-y-3">
        <div className="min-w-0 flex-1 basis-56">
          <h1 className="sr-only">{product.name} designer</h1>
          {revise ? <p className="font-display text-2xl font-extrabold tracking-tight">New artwork for {revise.orderNo}, line {revise.line}</p>
            : <><label htmlFor="design-name" className="sr-only">Design name</label><input id="design-name" value={name} maxLength={80} onChange={(e) => { setName(e.target.value); setSaved(undefined); }} className="w-full border-0 border-b-2 border-transparent bg-transparent py-1 font-display text-2xl font-extrabold tracking-tight hover:border-line focus:border-accent focus:outline-none" /></>}
          <p className="text-sm text-soft">{product.name}, {config.w} × {config.h} mm</p>
        </div>
        <div className="flex gap-2" role="group" aria-label="Artwork source">
          <button type="button" className="chip" aria-pressed={mode === "design"} onClick={() => switchMode("design")}><PencilRuler />Design here</button><button type="button" className="chip" aria-pressed={mode === "upload"} onClick={() => switchMode("upload")}><FileUp />Upload a file</button>
        </div>
      </div>

      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_26rem] lg:items-start">
        <section aria-label="Artwork" className="sticky top-16 z-10 -mx-4 sm:mx-0 lg:top-20">
          <div className="mat relative overflow-hidden sm:rounded-xl">
            <div className="flex items-center gap-1 p-2 text-white">
              {mode === "design" ? <>
                <button type="button" className="inline-flex min-h-10 items-center gap-1.5 rounded px-3 text-sm font-semibold transition-colors hover:bg-white/10 disabled:opacity-40 [&_svg]:size-4" disabled={!history.canUndo} onClick={history.undo}><Undo2 />Undo</button>
                <button type="button" className="inline-flex min-h-10 items-center gap-1.5 rounded px-3 text-sm font-semibold transition-colors hover:bg-white/10 disabled:opacity-40 [&_svg]:size-4" disabled={!history.canRedo} onClick={history.redo}><Redo2 />Redo</button></> : null}
              <div className="ml-auto flex rounded-md bg-black/30 p-1" role="group" aria-label="View">
                {[["Edit", false], ["Proof", true]].map(([label, value]) => <button key={String(label)} type="button" aria-pressed={preview === value} onClick={() => setPreview(value as boolean)} className="inline-flex min-h-9 items-center gap-1.5 rounded px-3 text-sm font-bold transition-colors aria-pressed:bg-white aria-pressed:text-ink [&_svg]:size-4">{value ? <Eye /> : <PencilRuler />}{label}</button>)}
              </div>
            </div>
            <div className="h-[38dvh] min-h-64 px-2 pb-2 sm:h-[48dvh] lg:h-[calc(100dvh-15rem)]">
              {failed ? <p className="grid h-full place-items-center px-6 text-center font-semibold text-white">The print fonts didn&apos;t load. Check your connection and refresh the page.</p>
                : !fonts ? <p className="grid h-full place-items-center text-white/70">Loading print fonts…</p>
                  : mode === "upload" && !doc.upload ? <button type="button" onClick={() => file.current?.click()} disabled={busy === "upload"} className="grid h-full w-full place-content-center gap-2 rounded-lg border-2 border-dashed border-white/40 text-center text-white hover:border-white" onDragOver={(e) => e.preventDefault()} onDrop={(e) => { e.preventDefault(); const f = e.dataTransfer.files[0]; if (f) upload(f); }}><span className="font-display text-2xl font-extrabold">{busy === "upload" ? "Checking your file…" : "Choose your artwork"}</span><span className="text-white/75">PDF, SVG, AI or PNG, up to 25 MB</span></button>
                    : preview ? <LiveArt className="size-full" params={params} config={shownConfig} doc={doc} fonts={fonts} row={row} urls={urls} title="Proof preview on the finished product" />
                      : <Stage params={params} config={shownConfig} doc={doc} fonts={fonts} row={row} urls={urls} selected={selected} onSelect={(id) => { setSelected(id); if (id) setTab("edit"); }} onChange={changeElement} onRemove={remove} />}
            </div>
            {activeRows.length > 1 ? (
              <div className="flex items-center justify-center gap-2 pb-3 text-sm text-white">
                <button type="button" aria-label="Previous row" className="grid size-10 place-items-center rounded hover:bg-white/10" onClick={() => setRowIndex((i) => (i - 1 + activeRows.length) % activeRows.length)}><ChevronLeft /></button>
                <span className="tabular-nums" role="status">Row {Math.min(rowIndex, activeRows.length - 1) + 1} of {activeRows.length}</span>
                <button type="button" aria-label="Next row" className="grid size-10 place-items-center rounded hover:bg-white/10" onClick={() => setRowIndex((i) => (i + 1) % activeRows.length)}><ChevronRight /></button>
              </div>
            ) : null}
          </div>
          {!preview && mode === "design" ? <p className="mt-2 hidden text-sm text-soft lg:block">The dashed line is the print area. Items stop at its edge. Arrow keys nudge the selected item.</p> : null}
        </section>

        <section aria-label="Tools" className="panel space-y-5">
          <div className="-mx-1 flex gap-1 overflow-x-auto border-b border-line [scrollbar-width:none]" role="tablist">
            {tabs.map(([id, label]) => <button key={id} type="button" role="tab" id={`tab-${id}`} aria-selected={tab === id} aria-controls="tool-panel" onClick={() => setTab(id)} className="flex min-h-11 shrink-0 items-center gap-1.5 border-b-4 border-transparent px-2.5 font-semibold text-soft transition-colors hover:border-ink/20 hover:text-ink aria-selected:border-accent aria-selected:text-ink [&_svg]:size-4">{tabIcon[id]}{label}</button>)}
          </div>
          <input ref={file} type="file" className="sr-only" tabIndex={-1} aria-label="Artwork file" accept=".pdf,.svg,.ai,.png,.jpg,.jpeg" onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ""; if (f) upload(f); }} />
          <div role="tabpanel" id="tool-panel" aria-labelledby={`tab-${tab}`}>
            {tab === "edit" && mode === "upload" ? (
              <div className="space-y-4">
                {doc.upload ? <p className="font-semibold break-words">{doc.upload.name}</p> : <p>Send artwork that is ready to print. Best size: <strong>{config.w + 2 * params.bleed_mm} × {config.h + 2 * params.bleed_mm} mm</strong>{params.bleed_mm ? `, which includes ${params.bleed_mm} mm bleed on each side` : ""}.</p>}
                <button type="button" className="btn btn-quiet" disabled={busy === "upload"} onClick={() => file.current?.click()}>{busy === "upload" ? "Checking your file…" : doc.upload ? "Replace the file" : "Choose a file"}</button>
              </div>
            ) : null}
            {tab === "edit" && mode === "design" ? (
              element && fonts ? <>
                <button type="button" className="link mb-4 text-sm" onClick={() => setSelected(null)}>Done with this item</button>
                <Inspector key={element.id} el={element} params={params} area={area} fonts={fonts} row={row} onChange={changeElement} onRemove={() => remove(element.id)}
                  onDuplicate={() => add({ ...element, id: newId(), x: element.x + 3, y: element.y + 3 })}
                  onOrder={(dir) => setDoc((d) => { const i = d.elements.findIndex((e) => e.id === element.id), j = i + dir; if (j < 0 || j >= d.elements.length) return d; const list = [...d.elements]; [list[i], list[j]] = [list[j], list[i]]; return { ...d, elements: list }; })} />
              </> : (
                <div className="space-y-6">
                  <div><p className="label">Add</p><div className="flex flex-wrap gap-2">
                    <button type="button" className="chip" onClick={() => addText("Your text")}><Type />Text</button><button type="button" className="chip" disabled={busy === "upload"} onClick={() => file.current?.click()}><ImagePlus />{busy === "upload" ? "Uploading…" : "Logo"}</button>
                    <button type="button" className="chip" onClick={() => addShape("rect")}><Square />Box</button><button type="button" className="chip" onClick={() => addShape("ellipse")}><Circle />Circle</button>
                    {params.variable_data ? <><button type="button" className="chip" onClick={() => addText("{{number}}")}><Hash />Number from CSV</button><button type="button" className="chip" onClick={() => addText("{{name}}")}><UserRound />Name from CSV</button></> : null}
                  </div></div>
                  {doc.elements.length ? <div><p className="label">Items</p><ul className="divide-y divide-line rounded-md border border-line">{[...doc.elements].reverse().map((e) => <li key={e.id}><button type="button" className="flex min-h-11 w-full items-center gap-3 px-3 text-left hover:bg-paper" onClick={() => setSelected(e.id)}><span className="w-12 shrink-0 text-sm text-soft">{e.type === "text" ? "Text" : e.type === "image" ? "Logo" : "Shape"}</span><span className="truncate font-semibold">{e.type === "text" ? e.content.replace(/\n/g, " ") : e.type === "image" ? e.name : e.shape === "rect" ? "Box" : "Circle"}</span></button></li>)}</ul></div> : null}
                  {product.templates.length ? <div><p className="label">Start from a template</p><div className="flex flex-wrap gap-2">{product.templates.map((t) => <button key={t.id} type="button" className="chip" onClick={() => { setDoc({ ...t.doc, elements: placeTemplate(t.doc.elements, area, newId) }); setSelected(null); }}><Grid2x2 />{t.name}</button>)}</div><p className="mt-1.5 text-sm text-soft">Replaces what&apos;s on the design. Undo brings it back.</p></div> : null}
                </div>)
            ) : null}
            {tab === "background" ? <BackgroundPanel value={doc.background} params={params} onChange={(background, tag) => setDoc((d) => ({ ...d, background }), tag)} /> : null}
            {tab === "data" ? <div className="space-y-5"><DataPanel fields={fields} rows={rows} lockedCount={revise && init.rows.length ? init.rows.length : undefined} onRows={(r) => { setRows(r); setRowIndex(0); setSaved(undefined); }} />
              {activeRows.length && !revise ? <div><label className="label" htmlFor="copies">Copies of each</label><NumberInput id="copies" value={copies} onChange={(n) => setCopies(Math.max(1, Math.min(1000, Math.round(n))))} /></div> : null}</div> : null}
            {tab === "size" ? <div className="space-y-6"><ConfigFields product={product} config={config} onChange={changeConfig} compact />
              {activeRows.length ? <p><strong>{count.toLocaleString("en-IN")} pieces</strong> from {activeRows.length} CSV rows.</p> : <QuantityField product={product} quantity={quantity} onChange={setQuantity} />}
              <PriceBreakdown product={product} config={config} quantity={count} /></div> : null}
          </div>

          {checks.length ? (
            <details className="rounded-md border border-line" open={blocked}>
              <summary className="flex min-h-12 items-center justify-between gap-3 px-3.5 font-semibold"><span>{blocked ? "Fix before ordering" : score === 100 ? "Ready to print" : "Ready, with a note"}</span><span className={`tabular-nums ${blocked ? "text-bad" : score === 100 ? "text-good" : "text-warn"}`}>{score}/100</span></summary>
              <ul className="space-y-2 border-t border-line px-3.5 py-3 text-sm">{checks.map((c, i) => <li key={i}><strong className={c.level === "error" ? "text-bad" : c.level === "warn" ? "text-warn" : "text-good"}>{c.level === "error" ? "Fix" : c.level === "warn" ? "Check" : "Good"}: {c.label}.</strong> {c.detail}</li>)}</ul>
            </details>
          ) : null}
          <ErrorNote>{error}</ErrorNote>
          <p role="status" className={saved ? "font-semibold text-good" : "sr-only"}>{saved}</p>

          <div className="fixed inset-x-0 bottom-0 z-30 flex items-center gap-3 border-t border-line bg-sheet px-4 pb-[max(0.75rem,env(safe-area-inset-bottom))] pt-3 lg:static lg:z-auto lg:flex-wrap lg:border-0 lg:p-0">
            {revise ? <button type="button" className="btn btn-primary w-full" disabled={!!busy || blocked} onClick={() => guard("revise", async () => { await api(`/api/order-items/${revise.itemId}/revision`, { body: { doc, rows: activeRows } }); router.push(revise.returnTo); router.refresh(); })}>{busy === "revise" ? "Making the proof…" : "Send as a new proof"}</button> : <>
              <p className="mr-auto leading-tight">{price ? <><span key={price.grossPence} className="tick font-display text-xl font-extrabold tabular-nums">{formatMoney(price.grossPence)}</span><span className="block text-sm text-soft">{count.toLocaleString("en-IN")} pieces, inc GST</span></> : <span className="block max-w-44 text-sm font-semibold text-warn">{orderProblem}</span>}</p>
              <button type="button" className="btn btn-quiet px-4" disabled={!!busy || !!sizeProblem || (mode === "upload" && !doc.upload)} onClick={() => guard("save", async () => { await save(); setSaved("Saved to your designs."); })}><Save />{busy === "save" ? "Saving…" : "Save"}</button>
              <button type="button" className="btn btn-primary px-4 sm:px-5" disabled={!!busy || blocked || !!orderProblem} onClick={() => guard("basket", async () => { const id = await save(); await api("/api/cart", { body: { designId: id, quantity: count } }); router.push("/basket"); router.refresh(); void refreshMe(); })}><ShoppingBag />{busy === "basket" ? "Adding…" : "Add to basket"}</button></>}
          </div>
        </section>
      </div>

      <Dialog open={askLogin} onClose={() => setAskLogin(false)} title="Keep this design">
        <p>Create an account or log in and we&apos;ll bring you straight back. Your design is waiting on this device.</p>
        <div className="mt-6 grid gap-2 sm:grid-cols-2"><Link className="btn btn-primary" href={`/signup?next=${encodeURIComponent(here)}`}>Create an account</Link><Link className="btn btn-quiet" href={`/login?next=${encodeURIComponent(here)}`}>Log in</Link></div>
      </Dialog>
    </div>
  );
}

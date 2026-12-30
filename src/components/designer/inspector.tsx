"use client";

import { useId } from "react";
import { NumberInput } from "@/components/configurator";
import { fitText, type FontMap } from "@/lib/print/fit";
import { PRINT_FONTS } from "@/lib/print/fonts";
import { constrainTransform, type PrintArea } from "@/lib/print/geometry";
import type { Background, BackgroundStyle, DesignElement, ProductParams, VarRow } from "@/lib/types";

export function ColourPicker({ label, value, inks, onChange, locked }: { label: string; value: string; inks: string[]; onChange: (c: string) => void; locked?: boolean }) {
  const id = useId();
  if (locked) return null;
  return (
    <fieldset>
      <legend className="label">{label}</legend>
      <div className="flex flex-wrap items-center gap-2">
        {inks.map((c) => <button key={c} type="button" onClick={() => onChange(c)} aria-label={`Colour ${c}`} aria-pressed={c.toLowerCase() === value.toLowerCase()} className="size-10 rounded-md border border-ink/25 aria-pressed:ring-2 aria-pressed:ring-ink aria-pressed:ring-offset-2" style={{ background: c }} />)}
        <label htmlFor={id} className="chip relative overflow-hidden">Custom<input id={id} type="color" value={value} onChange={(e) => onChange(e.target.value)} className="absolute inset-0 size-full cursor-pointer opacity-0" /></label>
      </div>
    </fieldset>
  );
}

/** Controls for the selected item. */
export function Inspector({ el, params, area, fonts, row, onChange, onRemove, onDuplicate, onOrder }: {
  el: DesignElement; params: ProductParams; area: PrintArea; fonts: FontMap; row?: VarRow;
  onChange: (el: DesignElement, tag?: string) => void; onRemove: () => void; onDuplicate: () => void; onOrder: (dir: 1 | -1) => void;
}) {
  const id = useId();
  const mono = params.colour_mode === "mono";
  const fitted = el.type === "text" && fonts[el.font] ? fitText(el, fonts[el.font], params, row) : null;
  const centre = () => onChange(constrainTransform(el, { ...el, x: area.x + (area.w - el.w) / 2, y: area.y + (area.h - el.h) / 2 }, area));
  return (
    <div className="space-y-5">
      {el.type === "text" ? (
        <>
          <div>
            <label className="label" htmlFor={`${id}t`}>Text</label>
            <textarea id={`${id}t`} rows={2} maxLength={300} className="field resize-y" value={el.content} onChange={(e) => onChange({ ...el, content: e.target.value }, `text-${el.id}`)} />
            {params.variable_data ? <p className="mt-1 text-sm text-soft">Use {"{{number}}"} or {"{{name}}"} to fill from a CSV.</p> : null}
            {fitted ? <p role="status" className={`mt-1 text-sm ${fitted.fits && !fitted.missing.length ? "text-soft" : "font-semibold text-bad"}`}>
              {fitted.missing.length ? `This font can't print ${fitted.missing.join(" ")}. Choose another font.` : fitted.fits ? `Prints at ${fitted.pt.toFixed(0)} pt${el.maxPt && fitted.pt < el.maxPt - 0.5 ? ", shrunk to fit" : ""}` : `Too long for this box at ${params.min_font_pt} pt. Make the box bigger or shorten the text.`}</p> : null}
          </div>
          <div>
            <label className="label" htmlFor={`${id}f`}>Font</label>
            <select id={`${id}f`} className="field" value={el.font} onChange={(e) => onChange({ ...el, font: e.target.value })}>{PRINT_FONTS.map((f) => <option key={f.id} value={f.id}>{f.name}</option>)}</select>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div><label className="label" htmlFor={`${id}m`}>Largest size, pt</label><NumberInput id={`${id}m`} value={Math.round(el.maxPt ?? fitted?.pt ?? params.max_font_pt)} onChange={(n) => n >= params.min_font_pt && onChange({ ...el, maxPt: Math.min(n, params.max_font_pt) }, `size-${el.id}`)} /></div>
            <div><label className="label" htmlFor={`${id}k`}>Letter spacing</label><input id={`${id}k`} type="range" min={-40} max={300} step={5} value={el.tracking ?? 0} className="mt-3 w-full accent-accent" onChange={(e) => onChange({ ...el, tracking: Number(e.target.value) }, `track-${el.id}`)} /></div>
          </div>
          {el.maxPt ? <button type="button" className="link text-sm" onClick={() => onChange({ ...el, maxPt: undefined })}>Fill the box again</button> : null}
          <fieldset><legend className="label">Align</legend><div className="flex gap-2">{(["left", "center", "right"] as const).map((a) => <button key={a} type="button" className="chip" aria-pressed={el.align === a} onClick={() => onChange({ ...el, align: a })}>{a === "center" ? "Centre" : a === "left" ? "Left" : "Right"}</button>)}</div></fieldset>
        </>
      ) : null}
      {el.type !== "image" ? <ColourPicker label="Colour" value={el.color} inks={params.inks} locked={mono} onChange={(color) => onChange({ ...el, color }, `colour-${el.id}`)} /> : null}
      <div>
        <label className="label" htmlFor={`${id}r`}>Rotation, {Math.round(el.rot ?? 0)}°</label>
        <input id={`${id}r`} type="range" min={-180} max={180} value={el.rot ?? 0} className="w-full accent-accent" onChange={(e) => onChange(constrainTransform(el, { ...el, rot: Number(e.target.value) }, area), `rot-${el.id}`)} />
      </div>
      <div className="flex flex-wrap gap-2">
        <button type="button" className="chip" onClick={centre}>Centre it</button><button type="button" className="chip" onClick={() => onOrder(1)}>Forward</button><button type="button" className="chip" onClick={() => onOrder(-1)}>Back</button>
        <button type="button" className="chip" onClick={onDuplicate}>Duplicate</button><button type="button" className="chip text-bad" onClick={onRemove}>Delete</button>
      </div>
    </div>
  );
}

const STYLES: [BackgroundStyle, string][] = [["none", "Bare material"], ["solid", "One colour"], ["header", "Top band"], ["footer", "Bottom band"], ["diagonal", "Slanted band"]];

export function BackgroundPanel({ value, params, onChange }: { value: Background; params: ProductParams; onChange: (b: Background, tag?: string) => void }) {
  const id = useId();
  if (params.colour_mode === "mono") return <p className="text-soft">This product prints in one colour on the bare material, so there is no background to set.</p>;
  return (
    <div className="space-y-5">
      <fieldset><legend className="label">Style</legend><div className="flex flex-wrap gap-2">{STYLES.map(([s, n]) => <button key={s} type="button" className="chip" aria-pressed={value.style === s} onClick={() => onChange({ ...value, style: s })}>{n}</button>)}</div></fieldset>
      {value.style !== "none" ? <ColourPicker label="Main colour" value={value.a} inks={params.inks} onChange={(a) => onChange({ ...value, a }, "bg-a")} /> : null}
      {["header", "footer", "diagonal"].includes(value.style) ? <>
        <ColourPicker label="Band colour" value={value.b} inks={params.inks} onChange={(b) => onChange({ ...value, b }, "bg-b")} />
        <div><label className="label" htmlFor={id}>Band height, {Math.round(value.ratio * 100)}%</label><input id={id} type="range" min={8} max={80} value={Math.round(value.ratio * 100)} className="w-full accent-accent" onChange={(e) => onChange({ ...value, ratio: Number(e.target.value) / 100 }, "bg-r")} /></div>
      </> : null}
      {params.bleed_mm ? <p className="text-sm text-soft">Backgrounds run {params.bleed_mm} mm past the cut on their own, so you never get a white edge.</p> : null}
    </div>
  );
}

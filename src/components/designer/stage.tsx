"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import type { FontMap } from "@/lib/print/fit";
import { constrainMove, constrainTransform, corners, printArea } from "@/lib/print/geometry";
import { artworkMarkup, trimPath } from "@/lib/print/svg";
import type { Config, DesignDoc, DesignElement, ProductParams, VarRow } from "@/lib/types";

type Gesture =
  | { kind: "move"; id: string; start: DesignElement; px: number; py: number; tag: string }
  | { kind: "resize"; id: string; start: DesignElement; sx: 1 | -1; sy: 1 | -1; tag: string }
  | { kind: "rotate"; id: string; start: DesignElement; tag: string };

const MIN = 3; // mm
let gestures = 0;

/** The editing surface. Every gesture passes through the print-area constraints before it is drawn. */
export function Stage({ params, config, doc, fonts, row, urls, selected, onSelect, onChange, onRemove }: {
  params: ProductParams; config: Config; doc: DesignDoc; fonts: FontMap; row?: VarRow; urls: Record<string, string>; selected: string | null;
  onSelect: (id: string | null) => void; onChange: (el: DesignElement, tag?: string) => void; onRemove: (id: string) => void;
}) {
  const svg = useRef<SVGSVGElement>(null);
  const [gesture, setGesture] = useState<Gesture | null>(null);
  const [guides, setGuides] = useState({ v: false, h: false });
  const [scale, setScale] = useState(1); // screen pixels per mm, keeps handles finger-sized
  const area = printArea(config, params), b = params.bleed_mm;
  const pad = Math.max(config.w, config.h) * 0.09 + b;
  const view = { x: -pad, y: -pad, w: config.w + 2 * pad, h: config.h + 2 * pad };

  useEffect(() => {
    const el = svg.current;
    if (!el) return;
    const measure = () => setScale(Math.min(el.clientWidth / view.w, el.clientHeight / view.h) || 1);
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    return () => observer.disconnect();
  }, [view.w, view.h]);

  const art = useMemo(() => artworkMarkup(doc, config, params, fonts, (p) => urls[p], row), [doc, config, params, fonts, urls, row]);
  const material = params.materials.find((m) => m.id === config.material)?.colour ?? "#FFFFFF";
  const current = doc.elements.find((e) => e.id === selected) ?? null;

  const toMm = (e: React.PointerEvent) => {
    const p = new DOMPoint(e.clientX, e.clientY).matrixTransform(svg.current!.getScreenCTM()!.inverse());
    return { x: p.x, y: p.y };
  };
  const begin = (e: React.PointerEvent, make: (tag: string, p: { x: number; y: number }) => Gesture) => {
    if (e.button !== 0) return;
    e.preventDefault(); e.stopPropagation();
    svg.current!.setPointerCapture(e.pointerId);
    setGesture(make(`g${++gestures}`, toMm(e)));
  };

  const move = (e: React.PointerEvent) => {
    if (!gesture) return;
    const p = toMm(e), start = gesture.start;
    if (gesture.kind === "move") {
      let x = start.x + p.x - gesture.px, y = start.y + p.y - gesture.py;
      const snap = 7 / scale, cx = area.x + area.w / 2, cy = area.y + area.h / 2;
      const v = Math.abs(x + start.w / 2 - cx) < snap, h = Math.abs(y + start.h / 2 - cy) < snap;
      if (v) x = cx - start.w / 2;
      if (h) y = cy - start.h / 2;
      setGuides({ v, h });
      onChange(constrainMove(start, { x, y }, area), gesture.tag);
    } else if (gesture.kind === "rotate") {
      const a = (Math.atan2(p.y - (start.y + start.h / 2), p.x - (start.x + start.w / 2)) * 180) / Math.PI + 90;
      const near = Math.round(a / 45) * 45, rot = ((Math.round(Math.abs(a - near) < 4 ? near : a) % 360) + 360) % 360;
      onChange(constrainTransform(start, { ...start, rot: rot > 180 ? rot - 360 : rot }, area), gesture.tag);
    } else {
      // Resize from the dragged corner while the opposite corner stays put, also when rotated.
      const { sx, sy } = gesture, angle = ((start.rot ?? 0) * Math.PI) / 180, cos = Math.cos(angle), sin = Math.sin(angle);
      const anchor = corners(start)[sx === 1 ? (sy === 1 ? 0 : 3) : sy === 1 ? 1 : 2];
      const dx = p.x - anchor[0], dy = p.y - anchor[1];
      let w = Math.max(MIN, (dx * cos + dy * sin) * sx), h = Math.max(MIN, (-dx * sin + dy * cos) * sy);
      if (start.type === "image") { const k = Math.max(w / start.w, h / start.h, MIN / Math.min(start.w, start.h)); w = start.w * k; h = start.h * k; }
      const cx = anchor[0] + ((sx * w) / 2) * cos - ((sy * h) / 2) * sin, cy = anchor[1] + ((sx * w) / 2) * sin + ((sy * h) / 2) * cos;
      onChange(constrainTransform(start, { ...start, w, h, x: cx - w / 2, y: cy - h / 2 }, area), gesture.tag);
    }
  };
  const end = () => { setGesture(null); setGuides({ v: false, h: false }); };

  const onKey = (e: React.KeyboardEvent, el: DesignElement) => {
    const step = e.shiftKey ? 5 : 0.5;
    const by: Record<string, [number, number]> = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] };
    if (by[e.key]) { e.preventDefault(); onChange(constrainMove(el, { x: el.x + by[e.key][0], y: el.y + by[e.key][1] }, area), "keys"); }
    else if (e.key === "Delete" || e.key === "Backspace") { e.preventDefault(); onRemove(el.id); }
    else if (e.key === "Escape") onSelect(null);
  };

  const px = (n: number) => n / scale;
  const outline = area.shape === "circle"
    ? <ellipse cx={area.x + area.w / 2} cy={area.y + area.h / 2} rx={area.w / 2} ry={area.h / 2} />
    : <rect x={area.x} y={area.y} width={area.w} height={area.h} />;

  return (
    <svg ref={svg} viewBox={`${view.x} ${view.y} ${view.w} ${view.h}`} className="size-full select-none" onPointerMove={move} onPointerUp={end} onPointerCancel={end}
      onPointerDown={(e) => { if (e.target === svg.current || (e.target as Element).hasAttribute("data-back")) onSelect(null); }} role="group" aria-label={`Design area, ${config.w} by ${config.h} millimetres`}>
      <defs><clipPath id="stage-trim"><path d={trimPath(config)} /></clipPath></defs>
      {/* Bleed shows faintly outside the cut so people can see what gets trimmed. */}
      {b && !doc.upload ? <g opacity="0.35" pointerEvents="none" dangerouslySetInnerHTML={{ __html: artworkMarkup({ ...doc, elements: [] }, config, params, fonts, () => undefined) }} /> : null}
      <path data-back d={trimPath(config)} fill={material} />
      <g clipPath="url(#stage-trim)" pointerEvents="none" dangerouslySetInnerHTML={{ __html: art }} />
      <path d={trimPath(config)} fill="none" stroke="#fff" strokeOpacity="0.7" strokeWidth={px(1)} pointerEvents="none" />
      {!doc.upload ? <g fill="none" stroke="#1b9cff" strokeWidth={px(1.25)} strokeDasharray={`${px(5)} ${px(4)}`} pointerEvents="none">{outline}</g> : null}
      {guides.v ? <line x1={area.x + area.w / 2} x2={area.x + area.w / 2} y1={view.y} y2={view.y + view.h} stroke="#ff2d95" strokeWidth={px(1)} /> : null}
      {guides.h ? <line y1={area.y + area.h / 2} y2={area.y + area.h / 2} x1={view.x} x2={view.x + view.w} stroke="#ff2d95" strokeWidth={px(1)} /> : null}

      {doc.elements.map((el) => (
        <rect key={el.id} x={el.x} y={el.y} width={el.w} height={el.h} fill="transparent" transform={`rotate(${el.rot ?? 0} ${el.x + el.w / 2} ${el.y + el.h / 2})`}
          stroke={el.id === selected ? "none" : "#1b9cff"} strokeOpacity="0" strokeWidth={px(1.25)} className="cursor-move outline-none hover:[stroke-opacity:0.8] focus-visible:[stroke-opacity:1]" style={{ touchAction: "none" }}
          tabIndex={0} role="button" aria-pressed={el.id === selected} aria-label={el.type === "text" ? `Text: ${el.content}` : el.type === "image" ? `Logo: ${el.name}` : "Shape"}
          onFocus={() => onSelect(el.id)} onKeyDown={(e) => onKey(e, el)}
          onPointerDown={(e) => { onSelect(el.id); (e.currentTarget as SVGElement).focus({ preventScroll: true }); begin(e, (tag, p) => ({ kind: "move", id: el.id, start: el, px: p.x, py: p.y, tag })); }} />
      ))}

      {current ? (
        <g transform={`rotate(${current.rot ?? 0} ${current.x + current.w / 2} ${current.y + current.h / 2})`}>
          <rect x={current.x} y={current.y} width={current.w} height={current.h} fill="none" stroke="#ff2d95" strokeWidth={px(1.75)} pointerEvents="none" />
          <line x1={current.x + current.w / 2} x2={current.x + current.w / 2} y1={current.y} y2={current.y - px(26)} stroke="#ff2d95" strokeWidth={px(1.75)} pointerEvents="none" />
          <g className="cursor-grab" style={{ touchAction: "none" }} onPointerDown={(e) => begin(e, (tag) => ({ kind: "rotate", id: current.id, start: current, tag }))}>
            <circle cx={current.x + current.w / 2} cy={current.y - px(26)} r={px(20)} fill="transparent" /><circle cx={current.x + current.w / 2} cy={current.y - px(26)} r={px(7)} fill="#fff" stroke="#ff2d95" strokeWidth={px(2)} />
          </g>
          {([[-1, -1], [1, -1], [1, 1], [-1, 1]] as const).map(([sx, sy]) => {
            const x = current.x + (sx === 1 ? current.w : 0), y = current.y + (sy === 1 ? current.h : 0);
            return (
              <g key={`${sx}${sy}`} style={{ touchAction: "none", cursor: sx === sy ? "nwse-resize" : "nesw-resize" }} onPointerDown={(e) => begin(e, (tag) => ({ kind: "resize", id: current.id, start: current, sx, sy, tag }))}>
                <circle cx={x} cy={y} r={px(17)} fill="transparent" /><rect x={x - px(5.5)} y={y - px(5.5)} width={px(11)} height={px(11)} rx={px(2)} fill="#fff" stroke="#ff2d95" strokeWidth={px(2)} />
              </g>
            );
          })}
        </g>
      ) : null}
    </svg>
  );
}

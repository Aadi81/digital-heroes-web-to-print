import "server-only";
import { PDFDocument, PDFName, PDFNumber, PDFOperator, PDFOperatorNames as Op, PDFString, type PDFImage, type PDFPage } from "pdf-lib";
import sharp from "sharp";
import type { Config, DesignDoc, ProductParams, VarRow } from "@/lib/types";
import { fitText } from "@/lib/print/fit";
import { artworkMarkup, backgroundPaths, drawOps, trimPath } from "@/lib/print/svg";
import { placeUpload } from "@/lib/print/upload";
import { serverFonts } from "./fonts";
import type { Assets } from "./storage";

const MM = 72 / 25.4;      // mm to PDF points
const SLUG = 8;            // mm around the bleed that carries crop marks

export interface PrintSpec { doc: DesignDoc; config: Config; params: ProductParams; assets: Assets }

/** Images as data URIs, so the renderer never touches the network. */
function inline(assets: Assets) {
  const cache: Record<string, string> = {};
  return (path: string) => assets[path] && (cache[path] ??= `data:image/png;base64,${assets[path].toString("base64")}`);
}

/** For print, uploads are swapped from the preview to the full-resolution original. */
async function forPrint(spec: PrintSpec): Promise<PrintSpec> {
  const up = spec.doc.upload;
  if (!up || up.mime === "application/pdf") return spec;
  let original = spec.assets[up.path];
  if (up.mime === "image/svg+xml") {
    const { rect } = placeUpload(up, spec.config, spec.params.bleed_mm);
    const width = Math.min(8000, Math.round((rect.w / 25.4) * spec.params.dpi));
    const native = (await sharp(original).metadata()).width || width;
    original = await sharp(original, { density: Math.min(2400, Math.max(1, (72 * width) / native)) }).resize(width).png().toBuffer();
  }
  return { ...spec, assets: { ...spec.assets, [up.preview]: original } };
}

/** High-resolution PNG at the product's own dpi, cropped to the bleed. */
export async function renderPng(input: PrintSpec, row?: VarRow): Promise<Buffer> {
  const spec = await forPrint(input);
  const { config, params, doc, assets } = spec;
  const b = params.bleed_mm, w = config.w + 2 * b, h = config.h + 2 * b;
  const px = (mm: number) => Math.round((mm / 25.4) * params.dpi);
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${px(w)}" height="${px(h)}" viewBox="${-b} ${-b} ${w} ${h}">` +
    artworkMarkup(doc, config, params, await serverFonts(), inline(assets), row) + "</svg>";
  return sharp(Buffer.from(svg), { unlimited: true }).png({ compressionLevel: 6 }).withMetadata({ density: params.dpi }).toBuffer();
}

const fixed = (v: number) => PDFNumber.of(+v.toFixed(4));

/** Converts our absolute M/L/H/V/Q/C/Z paths (mm, y down) to PDF operators (points, y up). */
function pathOperators(d: string, X: (x: number) => number, Y: (y: number) => number): PDFOperator[] {
  const ops: PDFOperator[] = [];
  let cx = 0, cy = 0, sx = 0, sy = 0;
  const put = (name: Op, ...pts: number[]) => ops.push(PDFOperator.of(name, pts.map((v, i) => fixed(i % 2 ? Y(v) : X(v)))));
  for (const [, cmd, args] of d.matchAll(/([MLHVQCZ])([^MLHVQCZ]*)/g)) {
    const a = args.trim() ? args.trim().split(/[\s,]+/).map(Number) : [];
    if (cmd === "M") { [cx, cy] = a; [sx, sy] = a; put(Op.MoveTo, cx, cy); }
    else if (cmd === "L") { [cx, cy] = a; put(Op.LineTo, cx, cy); }
    else if (cmd === "H") { cx = a[0]; put(Op.LineTo, cx, cy); }
    else if (cmd === "V") { cy = a[0]; put(Op.LineTo, cx, cy); }
    else if (cmd === "C") { put(Op.AppendBezierCurve, ...a); [, , , , cx, cy] = a; }
    else if (cmd === "Q") {
      const [qx, qy, x, y] = a; // quadratic (TrueType) to cubic (PDF)
      put(Op.AppendBezierCurve, cx + (2 / 3) * (qx - cx), cy + (2 / 3) * (qy - cy), x + (2 / 3) * (qx - x), y + (2 / 3) * (qy - y), x, y);
      cx = x; cy = y;
    } else { ops.push(PDFOperator.of(Op.ClosePath)); cx = sx; cy = sy; }
  }
  return ops;
}

const rgb = (hex: string) => [1, 3, 5].map((i) => fixed(parseInt(hex.slice(i, i + 2), 16) / 255));

/** Registers the CutContour spot colour that cutters and RIPs look for. */
function cutContour(pdf: PDFDocument, page: PDFPage) {
  const tint = pdf.context.obj({ FunctionType: 2, Domain: [0, 1], C0: [0, 0, 0, 0], C1: [0, 1, 0, 0], N: 1 });
  const space = pdf.context.obj([PDFName.of("Separation"), PDFName.of("CutContour"), PDFName.of("DeviceCMYK"), tint]);
  page.node.normalizedEntries().Resources.set(PDFName.of("ColorSpace"), pdf.context.obj({ CSCut: space }));
}

/**
 * Production PDF: vector artwork, TrimBox and BleedBox set, crop marks in the slug
 * and the cutting line as a CutContour spot colour.
 */
export async function renderPdf(input: PrintSpec, title: string, row?: VarRow): Promise<Uint8Array> {
  const spec = await forPrint(input);
  const { config, params, doc, assets } = spec;
  const b = params.bleed_mm, m = b + SLUG;
  const pdf = await PDFDocument.create();
  pdf.setTitle(title); pdf.setProducer("Sixfold print engine"); pdf.setCreator("Sixfold");
  const W = (config.w + 2 * m) * MM, H = (config.h + 2 * m) * MM;
  const page = pdf.addPage([W, H]);
  page.setBleedBox(SLUG * MM, SLUG * MM, (config.w + 2 * b) * MM, (config.h + 2 * b) * MM);
  page.setTrimBox(m * MM, m * MM, config.w * MM, config.h * MM);
  const X = (x: number) => (x + m) * MM, Y = (y: number) => H - (y + m) * MM;

  const fill = (d: string, colour: string) =>
    d && page.pushOperators(PDFOperator.of(Op.PushGraphicsState), PDFOperator.of(Op.NonStrokingColorRgb, rgb(colour)),
      ...pathOperators(d, X, Y), PDFOperator.of(Op.FillNonZero), PDFOperator.of(Op.PopGraphicsState));

  // Everything printed is clipped to the bleed.
  page.pushOperators(PDFOperator.of(Op.PushGraphicsState), ...pathOperators(`M${-b} ${-b}H${config.w + b}V${config.h + b}H${-b}Z`, X, Y),
    PDFOperator.of(Op.ClipNonZero), PDFOperator.of(Op.EndPath));
  for (const p of backgroundPaths(doc.background, config.w, config.h, b)) fill(p.d, p.color);
  const embedded: Record<string, PDFImage> = {};
  for (const op of drawOps(doc, config, params, await serverFonts(), row)) {
    if (op.kind === "path") { fill(op.d, op.color); continue; }
    if (op.id === "upload" && doc.upload?.mime === "application/pdf") {
      const [original] = await pdf.embedPdf(assets[doc.upload.path]); // stays vector
      page.drawPage(original, { x: X(op.x), y: Y(op.y + op.h), width: op.w * MM, height: op.h * MM });
      continue;
    }
    const image = (embedded[op.path] ??= await pdf.embedPng(assets[op.path]));
    // Rotate around the element's centre; PDF angles run the other way.
    const a = (-op.rot * Math.PI) / 180, c = Math.cos(a), s = Math.sin(a), w = op.w * MM, h = op.h * MM;
    const px = X(op.x + op.w / 2) - (w / 2) * c + (h / 2) * s, py = Y(op.y + op.h / 2) - (w / 2) * s - (h / 2) * c;
    page.pushOperators(PDFOperator.of(Op.PushGraphicsState),
      PDFOperator.of(Op.ConcatTransformationMatrix, [w * c, w * s, -h * s, h * c, px, py].map(fixed)));
    const key = page.node.newXObject("Img", image.ref);
    page.pushOperators(PDFOperator.of(Op.DrawObject, [key]), PDFOperator.of(Op.PopGraphicsState));
  }
  page.pushOperators(PDFOperator.of(Op.PopGraphicsState));

  // Cutting line.
  cutContour(pdf, page);
  page.pushOperators(PDFOperator.of(Op.PushGraphicsState), PDFOperator.of(Op.StrokingColorspace, [PDFName.of("CSCut")]),
    PDFOperator.of(Op.StrokingColorN, [fixed(1)]), PDFOperator.of(Op.SetLineWidth, [fixed(0.25)]),
    ...pathOperators(trimPath(config), X, Y), PDFOperator.of(Op.StrokePath), PDFOperator.of(Op.PopGraphicsState));

  // Crop marks, clear of the bleed.
  let marks = "";
  for (const x of [0, config.w]) for (const [y1, y2] of [[-b - 2, -b - 7], [config.h + b + 2, config.h + b + 7]]) marks += `M${x} ${y1}L${x} ${y2}`;
  for (const y of [0, config.h]) for (const [x1, x2] of [[-b - 2, -b - 7], [config.w + b + 2, config.w + b + 7]]) marks += `M${x1} ${y}L${x2} ${y}`;
  page.pushOperators(PDFOperator.of(Op.PushGraphicsState), PDFOperator.of(Op.StrokingColorRgb, rgb("#000000")),
    PDFOperator.of(Op.SetLineWidth, [fixed(0.25)]), ...pathOperators(marks, X, Y), PDFOperator.of(Op.StrokePath), PDFOperator.of(Op.PopGraphicsState));
  pdf.catalog.set(PDFName.of("Lang"), PDFString.of("en-IN"));
  return pdf.save();
}

export interface ProofLabel { orderNo: string; line: number; version: number; product: string; sample?: string }

/** Watermarked preview the customer decides on. Low resolution on purpose: it is not a print file. */
export async function renderProof(spec: PrintSpec, label: ProofLabel, row?: VarRow): Promise<Buffer> {
  const { config, params, doc, assets } = spec;
  const fonts = await serverFonts();
  const pad = Math.max(config.w, config.h) * 0.07, foot = Math.max(config.w, config.h) * 0.1;
  const W = Math.max(config.w + 2 * pad, 0.8 * (config.h + 2 * pad)), H = config.h + 2 * pad + foot;
  const left = -(W - config.w) / 2;
  const line = (content: string, y: number, size: number, colour: string) =>
    `<path fill="${colour}" d="${fitText({ id: "", type: "text", content, x: left + pad, y, w: W - 2 * pad, h: size, font: "poppins-semibold", color: colour, align: "left" }, fonts["poppins-semibold"], { min_font_pt: 1, max_font_pt: 999 }).d}"/>`;
  const mark = fitText({ id: "", type: "text", content: `PROOF v${label.version}`, x: 0, y: config.h * 0.3, w: config.w, h: config.h * 0.4, font: "archivo-black", color: "#000000", align: "center", rot: -24 },
    fonts["archivo-black"], { min_font_pt: 1, max_font_pt: 9999 }).d;
  const material = params.materials.find((m) => m.id === config.material)?.colour ?? "#FFFFFF";
  const hair = Math.max(config.w, config.h) / 700;
  const scale = 1200 / Math.max(W, H);
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${Math.round(W * scale)}" height="${Math.round(H * scale)}" viewBox="${left} ${-pad} ${W} ${H}">` +
    `<defs><clipPath id="trim"><path d="${trimPath(config)}"/></clipPath></defs><rect x="${left}" y="${-pad}" width="${W}" height="${H}" fill="#E9EAEC"/>` +
    `<g clip-path="url(#trim)"><path d="${trimPath(config)}" fill="${material}"/>${artworkMarkup(doc, config, params, fonts, inline(assets), row)}` +
    `<path d="${mark}" fill="#808080" fill-opacity="0.16"/></g>` +
    `<path d="${trimPath(config)}" fill="none" stroke="#15171A" stroke-opacity="0.35" stroke-width="${hair}"/>` +
    line(`${label.orderNo} · line ${label.line} · proof v${label.version}${label.sample ? ` · ${label.sample}` : ""}`, config.h + pad * 1.05, foot * 0.36, "#15171A") +
    line(`${label.product}, ${config.w} × ${config.h} mm. For approval only, not for print.`, config.h + pad * 1.05 + foot * 0.5, foot * 0.28, "#5B616A") + "</svg>";
  return sharp(Buffer.from(svg), { unlimited: true }).png({ compressionLevel: 9 }).toBuffer();
}

/** Which CSV rows to show on a proof: the first, the longest (most likely to look wrong) and the last. */
export function proofSamples(rows: VarRow[]): number[] {
  if (!rows.length) return [];
  const length = (r: VarRow) => Object.values(r).join("").length;
  const longest = rows.reduce((best, r, i) => (length(r) > length(rows[best]) ? i : best), 0);
  return [...new Set([0, longest, rows.length - 1])];
}

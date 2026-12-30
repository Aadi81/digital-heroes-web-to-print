/** Checks artwork against what the press can produce and turns the result into a readiness score. */
import type { Check, Config, DesignDoc, ProductParams, VarRow } from "../types";
import { fitText, placeholdersIn, type FontMap } from "./fit";
import { isInside, printArea } from "./geometry";
import { isFont } from "./fonts";
import { placeUpload } from "./upload";

export function docPlaceholders(doc: DesignDoc): string[] {
  return [...new Set(doc.elements.flatMap((el) => (el.type === "text" ? placeholdersIn(el.content) : [])))];
}

export function preflight(doc: DesignDoc, config: Config, params: ProductParams, fonts: FontMap, rows: VarRow[]): Check[] {
  const checks: Check[] = [];
  const area = printArea(config, params);
  const add = (level: Check["level"], label: string, detail: string) => checks.push({ level, label, detail });

  if (doc.upload) {
    const { rect, check } = placeUpload(doc.upload, config, params.bleed_mm);
    checks.push(check);
    if (doc.upload.mime === "image/png") {
      const dpi = Math.round(Math.min(doc.upload.pxW / (rect.w / 25.4), doc.upload.pxH / (rect.h / 25.4)));
      if (dpi < 100) add("error", "Image resolution", `The file is only ${dpi} dpi at this size and would print blurred. Upload a larger one.`);
      else if (dpi < 200) add("warn", "Image resolution", `The file is ${dpi} dpi at this size. 200 dpi or more prints sharper.`);
      else add("ok", "Image resolution", `${dpi} dpi at print size.`);
    } else add("ok", "Image resolution", doc.upload.mime === "application/pdf" ? "PDF artwork prints from the original file." : `Vector artwork, output at ${params.dpi} dpi.`);
    return checks;
  }
  if (!doc.elements.some((el) => el.type !== "text" || el.content.trim())) {
    add("error", "Artwork", "The design is empty. Add some text or a logo.");
    return checks;
  }

  const outside = doc.elements.filter((el) => !isInside(el, area));
  if (outside.length) add("error", "Print area", `${outside.length} item${outside.length > 1 ? "s sit" : " sits"} outside the print area.`);
  else add("ok", "Print area", `Everything is inside the ${area.w.toFixed(0)} × ${area.h.toFixed(0)} mm print area.`);

  // Text is tested against every CSV row, so the longest name is caught before printing.
  const tight = new Set<string>(), missing = new Set<string>();
  const badRows = new Set<number>();
  for (const el of doc.elements) {
    if (el.type !== "text") continue;
    if (!isFont(el.font) || !fonts[el.font]) { add("error", "Fonts", "One item uses a font that isn't available."); continue; }
    const list: (VarRow | undefined)[] = placeholdersIn(el.content).length && rows.length ? rows : [undefined];
    list.forEach((row, i) => {
      const r = fitText(el, fonts[el.font], params, row);
      if (!r.fits) { tight.add(el.id); if (row) badRows.add(i + 1); }
      r.missing.forEach((ch) => missing.add(ch));
    });
  }
  if (tight.size) add("error", "Text fit", `Text is too long for its box at ${params.min_font_pt} pt` +
    (badRows.size ? ` on CSV row${badRows.size > 1 ? "s" : ""} ${[...badRows].slice(0, 5).join(", ")}${badRows.size > 5 ? "…" : ""}` : "") + ". Make the box bigger or shorten the text.");
  else add("ok", "Text fit", "All text fits its box.");
  if (missing.size) add("error", "Characters", `The chosen font can't print ${[...missing].slice(0, 6).join(" ")}. Pick another font.`);

  const images = doc.elements.filter((el) => el.type === "image");
  if (images.length) {
    const lowest = Math.min(...images.map((el) => (el.type === "image" ? Math.min(el.pxW / (el.w / 25.4), el.pxH / (el.h / 25.4)) : Infinity)));
    if (lowest < 100) add("error", "Image resolution", `A logo is only ${Math.round(lowest)} dpi at this size and would print blurred. Make it smaller or upload a larger file.`);
    else if (lowest < 200) add("warn", "Image resolution", `A logo is ${Math.round(lowest)} dpi at this size. 200 dpi or more prints sharper.`);
    else add("ok", "Image resolution", `Logos are ${Math.round(lowest)} dpi or better.`);
  }

  const fields = docPlaceholders(doc);
  if (fields.length) {
    if (!rows.length) add("error", "Variable data", `Upload a CSV with ${fields.map((f) => `"${f}"`).join(" and ")} to fill the placeholders.`);
    else {
      const absent = fields.filter((f) => !(f in rows[0]));
      const blanks = rows.filter((r) => fields.some((f) => f in r && !r[f].trim())).length;
      if (absent.length) add("error", "Variable data", `The CSV has no column called ${absent.map((f) => `"${f}"`).join(", ")}.`);
      else if (blanks) add("warn", "Variable data", `${blanks} row${blanks > 1 ? "s have" : " has"} an empty value.`);
      else add("ok", "Variable data", `${rows.length} rows merged.`);
      if (fields.includes("number") && !absent.includes("number")) {
        const seen = new Set<string>(), twice = new Set<string>();
        rows.forEach((r) => (seen.has(r.number) ? twice.add(r.number) : seen.add(r.number)));
        if (twice.size) add("warn", "Duplicate numbers", `${[...twice].slice(0, 5).join(", ")} appear${twice.size > 1 ? "" : "s"} more than once.`);
      }
    }
  }
  return checks;
}

/** 100 is press-ready. Errors block ordering, warnings only lower the score. */
export function readiness(checks: Check[]): number {
  const errors = checks.filter((c) => c.level === "error").length, warns = checks.filter((c) => c.level === "warn").length;
  return Math.max(0, 100 - errors * 40 - warns * 15);
}
export const hasErrors = (checks: Check[]) => checks.some((c) => c.level === "error");

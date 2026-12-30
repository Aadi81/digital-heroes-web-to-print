/** CSV parsing for variable data. Used for the instant preview and again, authoritatively, on the server. */
import Papa from "papaparse";
import type { VarRow } from "../types";

export const MAX_ROWS = 500;
const MAX_CELL = 120;

export function parseCsv(input: string): { rows: VarRow[]; fields: string[]; error?: string } {
  const text = input.replace(/^\uFEFF/, "");
  const parsed = Papa.parse<Record<string, string>>(text, {
    header: true, skipEmptyLines: "greedy", transformHeader: (h) => h.trim().toLowerCase(),
  });
  const fields = (parsed.meta.fields ?? []).filter((f) => /^[\w -]+$/.test(f));
  if (!fields.length) return { rows: [], fields: [], error: "The first line of the CSV must name its columns, for example: number,name" };
  const broken = parsed.errors.find((e) => e.type === "Quotes" || e.type === "FieldMismatch");
  if (broken) return { rows: [], fields, error: `Row ${(broken.row ?? 0) + 2} of the CSV is broken: ${broken.message}.` };
  const rows = parsed.data.map((r) => Object.fromEntries(fields.map((f) => [f, String(r[f] ?? "").trim().slice(0, MAX_CELL)])));
  if (!rows.length) return { rows: [], fields, error: "The CSV has a header but no rows." };
  if (rows.length > MAX_ROWS) return { rows: [], fields, error: `The CSV has ${rows.length} rows. Split it into files of ${MAX_ROWS} or fewer.` };
  return { rows, fields };
}

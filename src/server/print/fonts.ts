import "server-only";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { parse } from "opentype.js";
import { PRINT_FONTS } from "@/lib/print/fonts";
import type { FontMap } from "@/lib/print/fit";

let loading: Promise<FontMap> | null = null;

/** Parses the print fonts once per server instance. */
export function serverFonts(): Promise<FontMap> {
  return (loading ??= (async () => {
    const entries = await Promise.all(PRINT_FONTS.map(async (f) => {
      const file = await readFile(path.join(process.cwd(), "public/fonts/print", f.file));
      return [f.id, parse(file.buffer.slice(file.byteOffset, file.byteOffset + file.byteLength) as ArrayBuffer)] as const;
    }));
    return Object.fromEntries(entries);
  })().catch((error) => { loading = null; throw error; }));
}

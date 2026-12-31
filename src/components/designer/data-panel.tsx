"use client";

import { Download, FileSpreadsheet, WandSparkles } from "lucide-react";
import { useRef, useState } from "react";
import { ErrorNote } from "@/components/ui";
import { MAX_ROWS, parseCsv } from "@/lib/print/csv";
import type { VarRow } from "@/lib/types";

const DEMO_NAMES = ["Alex Moreno", "Priya Raghunathan", "Sam Okafor", "Mei Lin", "Christopher Featherstonehaugh", "Ana Souza", "Tomasz Wójcik", "Bo Li", "Fatima Al-Sayed", "Jo King"];

/** CSV variable data: one printed piece per row. */
export function DataPanel({ fields, rows, onRows, lockedCount }: { fields: string[]; rows: VarRow[]; onRows: (rows: VarRow[]) => void; lockedCount?: number }) {
  const input = useRef<HTMLInputElement>(null);
  const [error, setError] = useState<string>();
  const wanted = fields.length ? fields : ["number", "name"];
  const accept = (text: string) => {
    const result = parseCsv(text);
    if (result.error) return setError(result.error);
    const absent = fields.filter((f) => !result.fields.includes(f));
    if (absent.length) return setError(`The CSV needs a column called ${absent.map((f) => `“${f}”`).join(" and ")}. It has: ${result.fields.join(", ")}.`);
    if (lockedCount && result.rows.length !== lockedCount) return setError(`Your order has ${lockedCount} rows, and this CSV has ${result.rows.length}.`);
    setError(undefined); onRows(result.rows);
  };
  const example = () => [wanted.join(","), ...DEMO_NAMES.map((name, i) => wanted.map((f) => (f === "number" ? 101 + i : f === "name" ? name : f === "date" ? "Mar 2027" : `${f} ${i + 1}`)).join(","))].join("\n");
  return (
    <div className="space-y-4">
      {!fields.length ? <p className="rounded-md bg-ink/5 p-3 text-sm">Your design has no placeholders yet. Put {"{{number}}"} or {"{{name}}"} in a text item, or start from a race template.</p>
        : <p>Each row prints one piece. Columns needed: <strong>{fields.join(", ")}</strong>.</p>}
      <input ref={input} type="file" accept=".csv,text/csv,text/plain" className="sr-only" tabIndex={-1} aria-label="CSV file" onChange={async (e) => { const f = e.target.files?.[0]; e.target.value = ""; if (f) accept(await f.text()); }} />
      <div className="flex flex-wrap gap-2">
        <button type="button" className="btn btn-primary" onClick={() => input.current?.click()}><FileSpreadsheet />{rows.length ? "Replace CSV" : "Upload CSV"}</button>
        {!lockedCount ? <button type="button" className="btn btn-quiet" onClick={() => accept(example())}><WandSparkles />Try 10 sample rows</button> : null}
        <a className="btn btn-quiet" download="sixfold-example.csv" href={`data:text/csv;charset=utf-8,${encodeURIComponent(example())}`}><Download />Example file</a>
      </div>
      <ErrorNote>{error}</ErrorNote>
      {rows.length ? (
        <>
          <div className="max-h-64 overflow-auto rounded-md border border-line"><table className="w-full text-left text-sm"><thead className="sticky top-0 bg-paper"><tr><th className="px-3 py-2 font-semibold">Row</th>{Object.keys(rows[0]).map((k) => <th key={k} className="px-3 py-2 font-semibold">{k}</th>)}</tr></thead>
            <tbody>{rows.slice(0, 100).map((r, i) => <tr key={i} className="border-t border-line"><td className="px-3 py-1.5 tabular-nums text-soft">{i + 1}</td>{Object.values(r).map((v, k) => <td key={k} className="px-3 py-1.5">{v}</td>)}</tr>)}</tbody></table></div>
          <p className="text-sm text-soft">{rows.length} rows loaded{rows.length > 100 ? ", first 100 shown" : ""}. {!lockedCount ? <button type="button" className="link" onClick={() => onRows([])}>Remove them</button> : null}</p>
        </>
      ) : <p className="text-sm text-soft">Up to {MAX_ROWS} rows per file.</p>}
    </div>
  );
}

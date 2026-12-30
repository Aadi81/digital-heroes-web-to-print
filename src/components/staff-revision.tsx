"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { api, uploadArtwork } from "@/lib/api";
import type { DesignDoc } from "@/lib/types";
import { ErrorNote } from "./ui";

/** Staff issue the next proof: from the designer, or from a corrected file. */
export function StaffRevision({ itemId, orderId, designHref, version, variable }: { itemId: string; orderId: string; designHref: string; version: number; variable: boolean }) {
  const router = useRouter(), input = useRef<HTMLInputElement>(null);
  const [note, setNote] = useState(""), [busy, setBusy] = useState(false), [error, setError] = useState<string>();
  const send = async (work: () => Promise<DesignDoc | undefined>) => { setBusy(true); setError(undefined); try { await api(`/api/order-items/${itemId}/revision`, { body: { doc: await work(), note } }); setNote(""); router.refresh(); } catch (e) { setError((e as Error).message); } finally { setBusy(false); } };
  return (
    <div className="space-y-3 rounded-md border border-line p-4">
      <p className="font-bold">Issue proof v{version}</p>
      <div><label className="label" htmlFor={`note-${itemId}`}>Note to the customer, optional</label><input id={`note-${itemId}`} className="field" maxLength={500} value={note} onChange={(e) => setNote(e.target.value)} /></div>
      <input ref={input} type="file" className="sr-only" tabIndex={-1} aria-label="Corrected artwork" accept=".pdf,.svg,.ai,.png,.jpg,.jpeg" onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ""; if (f) send(async () => { const up = await uploadArtwork(f, orderId); return { background: { style: "none", a: "#FFFFFF", b: "#FFFFFF", ratio: 0.25 }, elements: [], upload: { path: up.path, preview: up.preview, name: f.name.slice(0, 200), mime: up.mime, pxW: up.pxW, pxH: up.pxH, mmW: up.mmW, mmH: up.mmH } }; }); }} />
      <div className="flex flex-wrap gap-2"><Link className="btn btn-quiet" href={designHref}>Edit in the designer</Link>{!variable ? <button type="button" className="btn btn-quiet" disabled={busy} onClick={() => input.current?.click()}>Upload corrected file</button> : null}<button type="button" className="btn btn-quiet" disabled={busy} onClick={() => send(async () => undefined)}>{busy ? "Making the proof…" : "Reissue as it is"}</button></div>
      <ErrorNote>{error}</ErrorNote>
    </div>
  );
}

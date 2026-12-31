"use client";

import { BadgeCheck, MessageSquareText, Send } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { api } from "@/lib/api";
import { Dialog, ErrorNote } from "./ui";

/** The customer's side of the approval gate. */
export function ProofDecision({ proofId, version, productName }: { proofId: string; version: number; productName: string }) {
  const router = useRouter();
  const [open, setOpen] = useState<"approve" | "changes" | null>(null), [busy, setBusy] = useState(false), [error, setError] = useState<string>(), [comment, setComment] = useState("");
  const send = async (body: object) => { setBusy(true); setError(undefined); try { await api(`/api/proofs/${proofId}`, { body }); setOpen(null); router.refresh(); } catch (e) { setError((e as Error).message); } finally { setBusy(false); } };
  return (
    <>
      <div className="flex flex-wrap gap-2"><button type="button" className="btn btn-primary flex-1 whitespace-nowrap" onClick={() => setOpen("approve")}><BadgeCheck />Approve v{version}</button><button type="button" className="btn btn-quiet flex-1 whitespace-nowrap" onClick={() => setOpen("changes")}><MessageSquareText />Request changes</button></div>
      <Dialog open={open === "approve"} onClose={() => setOpen(null)} title={`Approve proof v${version}?`}>
        <p>Check spelling, numbers and colours once more. We print exactly what the proof shows, and the artwork for these {productName.toLowerCase()} can&apos;t be changed afterwards.</p><div className="mt-4"><ErrorNote>{error}</ErrorNote></div>
        <div className="mt-4 grid gap-2 sm:grid-cols-2"><button type="button" className="btn btn-primary" disabled={busy} onClick={() => send({ action: "approve" })}><BadgeCheck />{busy ? "Approving…" : "Approve and print"}</button><button type="button" className="btn btn-quiet" onClick={() => setOpen(null)}>Keep checking</button></div>
      </Dialog>
      <Dialog open={open === "changes"} onClose={() => setOpen(null)} title="What should we change?">
        <form onSubmit={(e) => { e.preventDefault(); send({ action: "changes", comment }); }} className="space-y-4">
          <div><label className="label" htmlFor="change-text">Your change</label><textarea id="change-text" className="field" rows={4} required minLength={5} maxLength={1000} value={comment} onChange={(e) => setComment(e.target.value)} placeholder="Make the club name larger and move the logo to the left." /></div>
          <ErrorNote>{error}</ErrorNote><button className="btn btn-primary w-full" disabled={busy}><Send />{busy ? "Sending…" : "Send to the studio"}</button><p className="text-sm text-soft">We&apos;ll send a new proof version. You can also edit the design yourself afterwards.</p>
        </form>
      </Dialog>
    </>
  );
}

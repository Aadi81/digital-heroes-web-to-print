import { ProofBadge, when } from "./badges";
import type { Proof } from "@/server/services/proofs";

export interface ProofEvent { id: number; proof_id: string; version: number; action: "issued" | "approved" | "changes_requested"; actor_name: string; comment: string; created_at: string }
const VERB = { issued: "issued", approved: "approved", changes_requested: "asked for changes to" };

/** Proof images for a version. Links open the full proof. */
export function ProofImages({ proof, urls, product }: { proof: Proof; urls: Record<string, string>; product: string }) {
  return (
    <div className={`grid gap-3 ${proof.images.length > 1 ? "sm:grid-cols-3" : "max-w-xl"}`}>
      {/* eslint-disable-next-line @next/next/no-img-element -- signed, short-lived URLs can't go through the image optimiser */}
      {proof.images.map((path) => urls[path] ? <a key={path} href={urls[path]} target="_blank" rel="noreferrer" className="block overflow-hidden rounded-md border border-line"><img src={urls[path]} alt={`${product}, proof version ${proof.version}`} loading="lazy" className="w-full" /></a> : null)}
    </div>
  );
}

/** Every version and decision, in order. */
export function ProofLog({ events, proofs }: { events: ProofEvent[]; proofs: Proof[] }) {
  return (
    <ol className="space-y-3 text-sm">{events.map((e) => (
      <li key={e.id} className="border-l-4 border-line pl-3"><p><strong>{e.actor_name}</strong> {VERB[e.action]} <strong>v{e.version}</strong> <span className="text-soft">{when(e.created_at)}</span></p>{e.comment ? <p className="mt-1 break-words">{e.comment}</p> : null}</li>))}
      {proofs.length > 1 ? <li className="flex flex-wrap gap-2 pt-1">{[...proofs].reverse().map((p) => <span key={p.id} className="inline-flex items-center gap-1.5">v{p.version} <ProofBadge status={p.status} /></span>)}</li> : null}
    </ol>
  );
}

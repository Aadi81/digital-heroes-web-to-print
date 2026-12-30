import type { ProofStatus, Stage } from "./types";

export const STAGES: { id: Stage; name: string; customer: string }[] = [
  { id: "quote", name: "Quote", customer: "Waiting for payment" },
  { id: "order", name: "Order", customer: "Order received" },
  { id: "artwork", name: "Artwork", customer: "Artwork being changed" },
  { id: "proof", name: "Proof", customer: "Proofing" },
  { id: "production", name: "Production", customer: "Being printed" },
  { id: "completed", name: "Completed", customer: "Completed" },
];
export const stageInfo = (id: Stage) => STAGES.find((s) => s.id === id)!;
export const PROOF_LABEL: Record<ProofStatus, string> = { pending: "Waiting for approval", changes_requested: "Changes requested", approved: "Approved", superseded: "Replaced" };

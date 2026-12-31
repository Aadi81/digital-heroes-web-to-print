import { StageIcon } from "./icons";
import { PROOF_LABEL, stageInfo, STAGES } from "@/lib/status";
import type { ProofStatus, Stage } from "@/lib/types";

const tone = { neutral: "bg-ink/8 text-ink", accent: "bg-accent/10 text-accent-deep", good: "bg-good/10 text-good", warn: "bg-warn/10 text-warn" };
export function Badge({ children, kind = "neutral" }: { children: React.ReactNode; kind?: keyof typeof tone }) {
  return <span className={`inline-flex items-center gap-1.5 rounded px-2 py-1 text-sm font-bold leading-none whitespace-nowrap ${tone[kind]}`}>{children}</span>;
}
export const StageBadge = ({ stage, staff = false }: { stage: Stage; staff?: boolean }) =>
  <Badge kind={stage === "completed" ? "good" : stage === "quote" || stage === "artwork" ? "warn" : stage === "proof" ? "accent" : "neutral"}><StageIcon stage={stage} className="size-3.5" />{staff ? stageInfo(stage).name : stageInfo(stage).customer}</Badge>;
export const ProofBadge = ({ status }: { status: ProofStatus }) =>
  <Badge kind={status === "approved" ? "good" : status === "pending" ? "accent" : status === "changes_requested" ? "warn" : "neutral"}>{PROOF_LABEL[status]}</Badge>;

/** Where the order is in the pipeline. */
export function Pipeline({ stage }: { stage: Stage }) {
  const at = STAGES.findIndex((s) => s.id === stage);
  return (
    <ol className="grid grid-cols-6 gap-1 sm:gap-2" aria-label="Progress">
      {STAGES.map((s, i) => <li key={s.id} aria-current={i === at ? "step" : undefined} className={`relative pt-3 ${i > at ? "text-soft" : ""}`}><span aria-hidden="true" className="absolute inset-x-0 top-0 h-1 bg-line" />{i <= at ? <span aria-hidden="true" style={{ "--i": i * 3 } as React.CSSProperties} className={`grow-x absolute inset-x-0 top-0 h-1 ${i === at && stage !== "completed" ? "bg-accent" : "bg-ink"}`} /> : null}<StageIcon stage={s.id} className={`mb-1.5 size-5 ${i === at && stage !== "completed" ? "text-accent" : ""}`} />
        <span className={`hidden text-sm sm:block ${i === at ? "font-bold" : ""}`}>{s.name}</span>{i === at ? <span className="block text-sm font-bold whitespace-nowrap sm:hidden" style={i > 3 ? { direction: "rtl" } : undefined}>{s.name}</span> : null}</li>)}
    </ol>
  );
}
export const when = (iso: string) => new Date(iso).toLocaleString("en-IN", { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit", timeZone: "Asia/Kolkata" });
export const day = (iso: string) => new Date(iso).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric", timeZone: "Asia/Kolkata" });

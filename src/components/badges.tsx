import { PROOF_LABEL, stageInfo, STAGES } from "@/lib/status";
import type { ProofStatus, Stage } from "@/lib/types";

const tone = { neutral: "bg-ink/8 text-ink", accent: "bg-accent/10 text-accent-deep", good: "bg-good/10 text-good", warn: "bg-warn/10 text-warn" };
export function Badge({ children, kind = "neutral" }: { children: React.ReactNode; kind?: keyof typeof tone }) {
  return <span className={`inline-flex items-center rounded px-2 py-1 text-sm font-bold leading-none whitespace-nowrap ${tone[kind]}`}>{children}</span>;
}
export const StageBadge = ({ stage, staff = false }: { stage: Stage; staff?: boolean }) =>
  <Badge kind={stage === "completed" ? "good" : stage === "quote" || stage === "artwork" ? "warn" : stage === "proof" ? "accent" : "neutral"}>{staff ? stageInfo(stage).name : stageInfo(stage).customer}</Badge>;
export const ProofBadge = ({ status }: { status: ProofStatus }) =>
  <Badge kind={status === "approved" ? "good" : status === "pending" ? "accent" : status === "changes_requested" ? "warn" : "neutral"}>{PROOF_LABEL[status]}</Badge>;

/** Where the order is in the pipeline. */
export function Pipeline({ stage }: { stage: Stage }) {
  const at = STAGES.findIndex((s) => s.id === stage);
  return (
    <ol className="grid grid-cols-6 gap-1 sm:gap-2" aria-label="Progress">
      {STAGES.map((s, i) => <li key={s.id} aria-current={i === at ? "step" : undefined} className={`border-t-4 pt-2 ${i < at || stage === "completed" ? "border-ink" : i === at ? "border-accent" : "border-line text-soft"}`}>
        <span className={`hidden text-sm sm:block ${i === at ? "font-bold" : ""}`}>{s.name}</span>{i === at ? <span className="block text-sm font-bold whitespace-nowrap sm:hidden" style={i > 3 ? { direction: "rtl" } : undefined}>{s.name}</span> : null}</li>)}
    </ol>
  );
}
export const when = (iso: string) => new Date(iso).toLocaleString("en-GB", { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit", timeZone: "Europe/London" });
export const day = (iso: string) => new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "Europe/London" });

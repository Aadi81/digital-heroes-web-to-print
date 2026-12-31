import type { ReactNode } from "react";

/** The heading every inner page starts with: icon, title, one line of context, and the page's main actions. */
export function PageTitle({ icon, title, children, actions, large = false }: { icon?: ReactNode; title: ReactNode; children?: ReactNode; actions?: ReactNode; large?: boolean }) {
  return (
    <header className="mb-7 flex flex-wrap items-end justify-between gap-x-6 gap-y-4">
      <div className="flex min-w-0 items-start gap-4">
        {icon ? <span className="page-icon mt-0.5 hidden size-12 shrink-0 place-items-center rounded-lg bg-ink text-white sm:grid" aria-hidden="true">{icon}</span> : null}
        <div className="min-w-0"><h1 className={large ? "text-5xl sm:text-6xl" : "text-4xl sm:text-5xl"}>{title}</h1>{children ? <div className={`mt-2 max-w-2xl text-soft ${large ? "text-lg" : ""}`}>{children}</div> : null}</div>
      </div>
      {actions ? <div className="flex flex-wrap items-start gap-2">{actions}</div> : null}
    </header>
  );
}

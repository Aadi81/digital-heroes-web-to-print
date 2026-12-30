"use client";

import { useRouter } from "next/navigation";
import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import { api } from "@/lib/api";

/** Inline error, announced to screen readers. */
export function ErrorNote({ children }: { children?: ReactNode }) {
  return <div role="alert" aria-live="assertive">{children ? <p className="rounded-md border border-bad/40 bg-bad/5 px-3 py-2 text-sm font-semibold text-bad">{children}</p> : null}</div>;
}

export function Field({ label, hint, ...props }: { label: string; hint?: string } & React.InputHTMLAttributes<HTMLInputElement>) {
  const id = useId();
  return (
    <div>
      <label className="label" htmlFor={id}>{label}</label>
      <input id={id} className="field" aria-describedby={hint ? `${id}-hint` : undefined} {...props} />
      {hint ? <p id={`${id}-hint`} className="mt-1 text-sm text-soft">{hint}</p> : null}
    </div>
  );
}

/** Runs one API call, shows progress and errors in place, then refreshes or moves on. */
export function ActionButton({ path, method = "POST", body = {}, children, busy = "Working…", className = "btn btn-quiet", then, disabled }: {
  path: string; method?: string; body?: unknown; children: ReactNode; busy?: string; className?: string; then?: string; disabled?: boolean;
}) {
  const router = useRouter();
  const [state, setState] = useState<{ busy: boolean; error?: string }>({ busy: false });
  return (
    <div className="space-y-2">
      <button type="button" className={className} disabled={state.busy || disabled} onClick={async () => {
        setState({ busy: true });
        try {
          const result = await api<{ url?: string } | null>(path, { method, body });
          if (result?.url) { window.location.assign(result.url); return; }
          if (then) router.push(then);
          router.refresh();
          setState({ busy: false });
        } catch (e) { setState({ busy: false, error: (e as Error).message }); }
      }}>{state.busy ? busy : children}</button>
      <ErrorNote>{state.error}</ErrorNote>
    </div>
  );
}

/** Native dialog: focus trapping and Escape come from the browser. */
export function Dialog({ open, onClose, title, children }: { open: boolean; onClose: () => void; title: string; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) d.showModal(); else if (!open && d.open) d.close();
  }, [open]);
  return (
    <dialog ref={ref} onClose={onClose} onClick={(e) => e.target === ref.current && onClose()} aria-label={title}
      className="m-auto w-[min(34rem,calc(100vw-2rem))] rounded-xl bg-sheet p-0 text-ink backdrop:bg-ink/60">
      <div className="p-5 sm:p-7">
        <div className="mb-4 flex items-start justify-between gap-4">
          <h2 className="text-2xl">{title}</h2>
          <button type="button" className="-m-2 p-2 text-soft hover:text-ink" onClick={onClose} aria-label="Close"><svg width="22" height="22" viewBox="0 0 22 22" aria-hidden="true"><path d="M5 5l12 12M17 5L5 17" stroke="currentColor" strokeWidth="2" strokeLinecap="round" /></svg></button>
        </div>
        {open ? children : null}
      </div>
    </dialog>
  );
}

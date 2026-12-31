"use client";

import { useRouter } from "next/navigation";
import { LoaderCircle, TriangleAlert, X } from "lucide-react";
import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import { api } from "@/lib/api";
import { refreshMe } from "@/lib/me";

/** Inline error, announced to screen readers. */
export function ErrorNote({ children }: { children?: ReactNode }) {
  return <div role="alert" aria-live="assertive">{children ? <p className="drop flex gap-2 rounded-md border border-bad/40 bg-bad/5 px-3 py-2 text-sm font-semibold text-bad"><TriangleAlert className="mt-0.5 size-4 shrink-0" />{children}</p> : null}</div>;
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

export function SelectField({ label, options, ...props }: { label: string; options: readonly string[] } & React.SelectHTMLAttributes<HTMLSelectElement>) {
  const id = useId();
  return <div><label className="label" htmlFor={id}>{label}</label><select id={id} className="field" {...props}><option value="">Choose</option>{options.map((o) => <option key={o}>{o}</option>)}</select></div>;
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
          void refreshMe();
          setState({ busy: false });
        } catch (e) { setState({ busy: false, error: (e as Error).message }); }
      }}>{state.busy ? <><LoaderCircle className="animate-spin" />{busy}</> : children}</button>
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
          <button type="button" className="-m-2 p-2 text-soft hover:text-ink" onClick={onClose} aria-label="Close"><X className="size-6 transition-transform hover:rotate-90" /></button>
        </div>
        {open ? children : null}
      </div>
    </dialog>
  );
}

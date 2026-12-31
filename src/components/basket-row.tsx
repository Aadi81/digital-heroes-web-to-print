"use client";

import { Trash2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { api } from "@/lib/api";
import { refreshMe } from "@/lib/me";
import { NumberInput } from "./configurator";
import { ErrorNote } from "./ui";

export function BasketControls({ id, quantity, step, name }: { id: string; quantity: number; step: number; name: string }) {
  const router = useRouter();
  const [value, setValue] = useState(quantity), [busy, setBusy] = useState(false), [error, setError] = useState<string>();
  const run = async (method: string, body: object) => { setBusy(true); setError(undefined); try { await api("/api/cart", { method, body }); router.refresh(); void refreshMe(); } catch (e) { setError((e as Error).message); } finally { setBusy(false); } };
  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center gap-2">
        <label className="sr-only" htmlFor={`q${id}`}>Quantity of {name}</label>
        <div className="w-28"><NumberInput id={`q${id}`} value={value} step={step} onChange={(n) => setValue(Math.round(n))} /></div>
        {value !== quantity ? <button type="button" className="btn btn-quiet" disabled={busy} onClick={() => run("PATCH", { id, quantity: value })}>Update</button> : null}
        <button type="button" className="group inline-flex min-h-11 items-center gap-1.5 px-2 font-semibold text-soft transition-colors hover:text-bad" disabled={busy} onClick={() => run("DELETE", { id })}><Trash2 className="size-4 transition-transform group-hover:-rotate-12" />Remove</button>
      </div>
      <ErrorNote>{error}</ErrorNote>
    </div>
  );
}

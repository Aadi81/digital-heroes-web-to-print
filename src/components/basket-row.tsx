"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { api } from "@/lib/api";
import { NumberInput } from "./configurator";
import { ErrorNote } from "./ui";

export function BasketControls({ id, quantity, step, name }: { id: string; quantity: number; step: number; name: string }) {
  const router = useRouter();
  const [value, setValue] = useState(quantity), [busy, setBusy] = useState(false), [error, setError] = useState<string>();
  const run = async (method: string, body: object) => { setBusy(true); setError(undefined); try { await api("/api/cart", { method, body }); router.refresh(); } catch (e) { setError((e as Error).message); } finally { setBusy(false); } };
  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center gap-2">
        <label className="sr-only" htmlFor={`q${id}`}>Quantity of {name}</label>
        <div className="w-28"><NumberInput id={`q${id}`} value={value} step={step} onChange={(n) => setValue(Math.round(n))} /></div>
        {value !== quantity ? <button type="button" className="btn btn-quiet" disabled={busy} onClick={() => run("PATCH", { id, quantity: value })}>Update</button> : null}
        <button type="button" className="min-h-11 px-2 font-semibold text-soft underline underline-offset-4 hover:text-bad" disabled={busy} onClick={() => run("DELETE", { id })}>Remove</button>
      </div>
      <ErrorNote>{error}</ErrorNote>
    </div>
  );
}

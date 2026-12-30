"use client";

import Link from "next/link";
import { useState } from "react";
import { api } from "@/lib/api";
import { ErrorNote, Field } from "./ui";

export function SetupForm() {
  const [state, setState] = useState<{ busy: boolean; error?: string; done?: boolean }>({ busy: false });
  if (state.done) return <div className="panel"><h2 className="text-2xl">Your print house is open</h2><p className="mt-3">Both accounts work now. Write their passwords in your submission, because they aren&apos;t shown again.</p><Link href="/login" className="btn btn-primary mt-5">Log in</Link></div>;
  return (
    <form className="panel space-y-5" onSubmit={async (e) => {
      e.preventDefault(); const f = new FormData(e.currentTarget); setState({ busy: true });
      try { await api("/api/setup", { body: { ...Object.fromEntries(f), samples: f.has("samples") } }); setState({ busy: false, done: true }); } catch (err) { setState({ busy: false, error: (err as Error).message }); }
    }}>
      <Field label="Setup token" name="token" type="password" required autoComplete="off" hint="The SETUP_TOKEN you added in Vercel" />
      <div className="grid gap-4 sm:grid-cols-2"><Field label="Admin email" name="adminEmail" type="email" required defaultValue="admin@sixfold.test" /><Field label="Admin password" name="adminPassword" required minLength={10} autoComplete="off" /><Field label="Test customer email" name="customerEmail" type="email" required defaultValue="customer@sixfold.test" /><Field label="Test customer password" name="customerPassword" required minLength={10} autoComplete="off" /></div>
      <label className="flex min-h-11 cursor-pointer items-center gap-3"><input type="checkbox" name="samples" defaultChecked className="size-5 accent-accent" />Add six sample orders, one for each stage of the pipeline</label>
      <ErrorNote>{state.error}</ErrorNote><button className="btn btn-primary w-full" disabled={state.busy}>{state.busy ? "Setting up, this takes up to a minute…" : "Set up"}</button>
    </form>
  );
}

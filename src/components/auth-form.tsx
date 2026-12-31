"use client";

import { LoaderCircle, LogIn, UserRoundPlus } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { api } from "@/lib/api";
import { ErrorNote, Field } from "./ui";

export function AuthForm({ kind, next }: { kind: "login" | "signup"; next: string }) {
  const [state, setState] = useState<{ busy: boolean; error?: string }>({ busy: false });
  const signup = kind === "signup";
  return (
    <form className="space-y-4" onSubmit={async (e) => {
      e.preventDefault();
      const data = Object.fromEntries(new FormData(e.currentTarget));
      setState({ busy: true });
      try {
        const result = await api<{ role?: string }>(`/api/auth/${kind}`, { body: data });
        window.location.assign(next || (result?.role === "admin" ? "/admin" : "/account")); // full load so every part of the page sees the session
      } catch (err) { setState({ busy: false, error: (err as Error).message }); }
    }}>
      {signup ? <Field label="Your name" name="name" autoComplete="name" required minLength={2} /> : null}
      <Field label="Email" name="email" type="email" autoComplete="email" inputMode="email" required />
      <Field label="Password" name="password" type="password" autoComplete={signup ? "new-password" : "current-password"} required minLength={signup ? 8 : 1} hint={signup ? "At least 8 characters" : undefined} />
      <ErrorNote>{state.error}</ErrorNote>
      <button className="btn btn-primary w-full" disabled={state.busy}>{state.busy ? <><LoaderCircle className="animate-spin" />One moment…</> : signup ? <><UserRoundPlus />Create account</> : <><LogIn />Log in</>}</button>
      <p className="text-center text-sm">{signup ? "Already have an account? " : "New here? "}<Link className="link inline-block py-2" href={`/${signup ? "login" : "signup"}${next ? `?next=${encodeURIComponent(next)}` : ""}`}>{signup ? "Log in" : "Create an account"}</Link></p>
    </form>
  );
}

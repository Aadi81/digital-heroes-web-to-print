"use client";

import { useRouter } from "next/navigation";
import { useState, type ReactNode } from "react";
import { api } from "@/lib/api";
import type { CheckoutDefaults } from "./checkout-form";
import { ErrorNote, Field, SelectField } from "./ui";
import { STATES } from "@/lib/gst";

function Form({ children, label, done, submit }: { children: ReactNode; label: string; done: string; submit: (v: (k: string) => string) => Promise<unknown> }) {
  const router = useRouter();
  const [state, setState] = useState<{ busy: boolean; error?: string; ok?: boolean }>({ busy: false });
  return (
    <form className="panel space-y-4" onSubmit={async (e) => { e.preventDefault(); const form = e.currentTarget, f = new FormData(form); setState({ busy: true }); try { await submit((k) => String(f.get(k) ?? "")); setState({ busy: false, ok: true }); router.refresh(); } catch (err) { setState({ busy: false, error: (err as Error).message }); } }}>
      {children}<ErrorNote>{state.error}</ErrorNote><div className="flex flex-wrap items-center gap-4"><button className="btn btn-primary" disabled={state.busy}>{state.busy ? "Saving…" : label}</button><p role="status" className="font-semibold text-good">{state.ok ? done : ""}</p></div>
    </form>
  );
}

export function SettingsForms({ defaults: d, accountName, kind }: { defaults: CheckoutDefaults; accountName: string; kind: string }) {
  return (
    <div className="grid gap-5 lg:grid-cols-[1.5fr_1fr] lg:items-start">
      <Form label="Save changes" done="Saved." submit={(v) => api("/api/account", { method: "PATCH", body: { name: v("name"), phone: v("phone"), accountName: v("accountName"), kind: v("kind"), vatNumber: v("vat"), address: v("line1") ? { line1: v("line1"), line2: v("line2"), city: v("city"), state: v("state"), postcode: v("postcode") } : null } })}>
        <h2 className="text-2xl">Profile</h2>
        <div className="grid gap-4 sm:grid-cols-2"><Field label="Name" name="name" required defaultValue={d.name} autoComplete="name" /><Field label="Phone" name="phone" type="tel" defaultValue={d.phone} autoComplete="tel" /><Field label="Account name" name="accountName" required defaultValue={accountName} hint="Shown on shared company accounts" />
          <div><label className="label" htmlFor="kind">Account type</label><select id="kind" name="kind" className="field" defaultValue={kind}><option value="personal">Personal</option><option value="business">Business</option></select></div><Field label="GSTIN" name="vat" autoCapitalize="characters" maxLength={15} defaultValue={d.vatNumber} hint="15 characters, printed on invoices" /></div>
        <h2 className="pt-2 text-2xl">Address</h2>
        <div className="grid gap-4 sm:grid-cols-2"><Field label="Address" name="line1" defaultValue={d.address.line1} autoComplete="address-line1" /><Field label="Address line 2" name="line2" defaultValue={d.address.line2} autoComplete="address-line2" /><Field label="Town or city" name="city" defaultValue={d.address.city} autoComplete="address-level2" /><SelectField label="State" name="state" defaultValue={d.address.state ?? ""} autoComplete="address-level1" options={STATES} /><Field label="PIN code" name="postcode" inputMode="numeric" maxLength={6} defaultValue={d.address.postcode} autoComplete="postal-code" /></div>
      </Form>
      <Form label="Change password" done="Password changed." submit={(v) => api("/api/account/password", { body: { current: v("current"), next: v("next") } })}><h2 className="text-2xl">Password</h2><Field label="Current password" name="current" type="password" required autoComplete="current-password" /><Field label="New password" name="next" type="password" required minLength={8} autoComplete="new-password" hint="At least 8 characters" /></Form>
    </div>
  );
}

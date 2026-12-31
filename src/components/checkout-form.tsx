"use client";

import { useState } from "react";
import { api } from "@/lib/api";
import { ErrorNote, Field, SelectField } from "./ui";
import { STATES } from "@/lib/gst";
import { ArrowRight, BadgeCheck, LoaderCircle, LockKeyhole, Truck } from "lucide-react";

export interface CheckoutDefaults { name: string; email: string; phone: string; vatNumber: string; address: { line1?: string; line2?: string; city?: string; state?: string; postcode?: string; country?: string } }

export function CheckoutForm({ defaults: d, total }: { defaults: CheckoutDefaults; total: string }) {
  const [state, setState] = useState<{ busy: boolean; error?: string }>({ busy: false });
  return (
    <form className="space-y-5" onSubmit={async (e) => {
      e.preventDefault();
      const f = new FormData(e.currentTarget), v = (k: string) => String(f.get(k) ?? "");
      setState({ busy: true });
      try {
        const { url } = await api<{ url: string }>("/api/checkout", { body: { name: v("name"), phone: v("phone"), vatNumber: v("vat"), notes: v("notes"), approveNow: f.has("approve"),
          address: { line1: v("line1"), line2: v("line2"), city: v("city"), state: v("state"), postcode: v("postcode") } } });
        window.location.assign(url);
      } catch (err) { setState({ busy: false, error: (err as Error).message }); }
    }}>
      <div className="panel space-y-4"><h2 className="flex items-center gap-2.5 text-2xl"><Truck className="text-accent" />Deliver to</h2>
        <div className="grid gap-4 sm:grid-cols-2"><Field label="Name" name="name" autoComplete="name" required defaultValue={d.name} /><Field label="Phone, optional" name="phone" type="tel" autoComplete="tel" defaultValue={d.phone} /></div>
        <Field label="Address" name="line1" autoComplete="address-line1" required minLength={3} defaultValue={d.address.line1} /><Field label="Address line 2, optional" name="line2" autoComplete="address-line2" defaultValue={d.address.line2} />
        <div className="grid gap-4 sm:grid-cols-3"><Field label="Town or city" name="city" autoComplete="address-level2" required defaultValue={d.address.city} /><SelectField label="State" name="state" autoComplete="address-level1" required defaultValue={d.address.state ?? ""} options={STATES} /><Field label="PIN code" name="postcode" autoComplete="postal-code" inputMode="numeric" pattern="[1-9][0-9]{5}" title="6 digits" maxLength={6} required defaultValue={d.address.postcode} /></div>
        <div className="grid gap-4 sm:grid-cols-2"><Field label="GSTIN, optional" name="vat" autoCapitalize="characters" maxLength={15} defaultValue={d.vatNumber} hint="Printed on your invoice" /><Field label="Note for the printer, optional" name="notes" maxLength={500} /></div>
      </div>
      <div className="panel"><h2 className="flex items-center gap-2.5 text-2xl"><BadgeCheck className="text-accent" />Your proof</h2>
        <p className="mt-2 text-soft">After payment we send you a proof. We print once you approve it, and you can ask for changes first.</p>
        <label className="mt-4 flex cursor-pointer gap-3 rounded-md border border-ink/25 p-4 hover:border-ink"><input type="checkbox" name="approve" className="mt-0.5 size-5 shrink-0 accent-accent" /><span><strong className="block">I&apos;ve checked the artwork. Print it without another proof.</strong><span className="text-sm text-soft">Saves time on work you&apos;re sure about. This counts as approving proof v1.</span></span></label>
      </div>
      <ErrorNote>{state.error}</ErrorNote>
      <button className="btn btn-primary w-full text-lg" disabled={state.busy}>{state.busy ? <><LoaderCircle className="animate-spin" />Opening payment…</> : <><LockKeyhole />Pay {total}<ArrowRight className="go" /></>}</button>
      <p className="text-center text-sm text-soft">Order updates go to {d.email}.</p>
    </form>
  );
}

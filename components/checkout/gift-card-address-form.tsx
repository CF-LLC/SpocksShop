"use client";

import { useState, type FormEvent } from "react";
import { US_SHIP_STATES } from "@/lib/gift-card/states";

export function GiftCardAddressForm({ orderNumber }: { orderNumber: string }) {
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    const form = new FormData(e.currentTarget);
    const address = {
      email: String(form.get("email") ?? ""),
      name: String(form.get("name") ?? ""),
      line1: String(form.get("line1") ?? ""),
      line2: String(form.get("line2") ?? ""),
      city: String(form.get("city") ?? ""),
      state: String(form.get("state") ?? ""),
      postalCode: String(form.get("postalCode") ?? ""),
      country: "US",
    };
    try {
      const res = await fetch("/api/checkout/gift-card-address", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ orderNumber, address }),
      });
      const data = (await res.json().catch(() => ({}))) as { url?: string; error?: string };
      if (res.ok && data.url) {
        window.location.assign(data.url);
        return;
      }
      setError(data.error ?? "Enter a complete US shipping address.");
    } catch {
      setError("Network problem. Your gift card was not charged.");
    }
    setBusy(false);
  }

  return (
    <form onSubmit={submit} className="panel grid gap-4 p-5 sm:p-6" aria-labelledby="ship-to-title">
      <div>
        <h2 id="ship-to-title" className="t-h3">Where should we ship it?</h2>
        <p className="muted mt-1 text-sm">Your gift card covers this order. We still need a US address and email before it is placed. Items stay held for 30 minutes.</p>
      </div>
      <label className="grid gap-1 text-sm">
        <span className="font-semibold">Email</span>
        <input required name="email" type="email" autoComplete="email" maxLength={254} className="min-h-[44px] rounded-xl border border-[var(--line)] bg-[var(--space-1)] px-3" placeholder="you@example.com" />
      </label>
      <label className="grid gap-1 text-sm">
        <span className="font-semibold">Full name</span>
        <input required name="name" autoComplete="name" maxLength={100} className="min-h-[44px] rounded-xl border border-[var(--line)] bg-[var(--space-1)] px-3" />
      </label>
      <label className="grid gap-1 text-sm">
        <span className="font-semibold">Street address</span>
        <input required name="line1" autoComplete="address-line1" maxLength={150} className="min-h-[44px] rounded-xl border border-[var(--line)] bg-[var(--space-1)] px-3" />
      </label>
      <label className="grid gap-1 text-sm">
        <span className="font-semibold">Apt, suite <span className="muted font-normal">(optional)</span></span>
        <input name="line2" autoComplete="address-line2" maxLength={150} className="min-h-[44px] rounded-xl border border-[var(--line)] bg-[var(--space-1)] px-3" />
      </label>
      <div className="grid gap-4 sm:grid-cols-3">
        <label className="grid gap-1 text-sm sm:col-span-1">
          <span className="font-semibold">City</span>
          <input required name="city" autoComplete="address-level2" maxLength={80} className="min-h-[44px] rounded-xl border border-[var(--line)] bg-[var(--space-1)] px-3" />
        </label>
        <label className="grid gap-1 text-sm">
          <span className="font-semibold">State</span>
          <select required name="state" autoComplete="address-level1" defaultValue="" className="min-h-[44px] rounded-xl border border-[var(--line)] bg-[var(--space-1)] px-3">
            <option value="" disabled>State</option>
            {US_SHIP_STATES.map((code) => <option key={code} value={code}>{code}</option>)}
          </select>
        </label>
        <label className="grid gap-1 text-sm">
          <span className="font-semibold">ZIP</span>
          <input required name="postalCode" autoComplete="postal-code" inputMode="numeric" maxLength={10} className="min-h-[44px] rounded-xl border border-[var(--line)] bg-[var(--space-1)] px-3" placeholder="72712" />
        </label>
      </div>
      <p className="dim text-xs">US shipping only. This does not change the Dec 15 cutoff for Christmas delivery of physical items.</p>
      <button type="submit" className="btn btn-primary" disabled={busy}>{busy ? "Placing your order…" : "Place order with gift card"}</button>
      {error ? <p role="alert" className="text-sm text-[var(--danger)]">{error}</p> : null}
    </form>
  );
}

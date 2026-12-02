"use client";

import { useState, type FormEvent } from "react";
import { formatCents } from "@/lib/commerce/money";
import { GIFT_CARD_AMOUNTS_CENTS } from "@/lib/gift-card/quote";

export function GiftCardBuyForm({ checkoutEnabled }: { checkoutEnabled: boolean }) {
  const [amount, setAmount] = useState<(typeof GIFT_CARD_AMOUNTS_CENTS)[number]>(2500);
  const [buyerEmail, setBuyerEmail] = useState("");
  const [recipientName, setRecipientName] = useState("");
  const [recipientEmail, setRecipientEmail] = useState("");
  const [message, setMessage] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function buy(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/gift-cards/checkout", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          amountCents: amount,
          buyerEmail,
          recipientName,
          recipientEmail,
          message,
        }),
      });
      const data = (await res.json().catch(() => ({}))) as { url?: string; error?: string };
      if (res.ok && data.url) {
        window.location.assign(data.url);
        return;
      }
      setError(data.error ?? "Checkout failed. Nothing was charged.");
    } catch {
      setError("Network problem. Nothing was charged; please try again.");
    }
    setBusy(false);
  }

  return (
    <form onSubmit={buy} className="panel grid gap-6 p-6 sm:p-8" aria-labelledby="gift-card-form-title">
      <div>
        <h2 id="gift-card-form-title" className="t-h3">Choose an amount</h2>
        <p className="muted mt-1 text-sm">Face value only. No shipping, and the code is emailed after payment clears.</p>
        <div className="mt-4 grid grid-cols-3 gap-3" role="radiogroup" aria-label="Gift card amount">
          {GIFT_CARD_AMOUNTS_CENTS.map((cents) => {
            const selected = amount === cents;
            return (
              <button
                key={cents}
                type="button"
                role="radio"
                aria-checked={selected}
                onClick={() => setAmount(cents)}
                className={`min-h-[72px] rounded-2xl border px-3 py-3 text-center font-display text-xl font-bold transition ${selected ? "border-[var(--gold)] bg-[color-mix(in_srgb,var(--gold)_16%,var(--space-2))] text-[var(--gold-strong)]" : "border-[var(--line)] bg-[var(--space-1)] text-[var(--text)] hover:border-[var(--line-strong)]"}`}
              >
                {formatCents(cents).replace(".00", "")}
              </button>
            );
          })}
        </div>
      </div>

      <label className="grid gap-1 text-sm">
        <span className="font-semibold">Your email</span>
        <input required type="email" autoComplete="email" maxLength={254} value={buyerEmail} onChange={(e) => setBuyerEmail(e.target.value)} className="min-h-[44px] rounded-xl border border-[var(--line)] bg-[var(--space-1)] px-3" placeholder="you@example.com" />
        <span className="dim">Stripe sends the receipt here. If you leave the recipient blank, the gift card code comes here too.</span>
      </label>

      <fieldset className="grid gap-3 rounded-2xl border border-[var(--line)] p-4">
        <legend className="px-1 font-semibold">Send it to someone <span className="muted font-normal">(optional)</span></legend>
        <label className="grid gap-1 text-sm">
          <span>Their name</span>
          <input maxLength={80} value={recipientName} onChange={(e) => setRecipientName(e.target.value)} className="min-h-[44px] rounded-xl border border-[var(--line)] bg-[var(--space-1)] px-3" placeholder="Name on the note" autoComplete="name" />
        </label>
        <label className="grid gap-1 text-sm">
          <span>Their email</span>
          <input type="email" maxLength={254} value={recipientEmail} onChange={(e) => setRecipientEmail(e.target.value)} className="min-h-[44px] rounded-xl border border-[var(--line)] bg-[var(--space-1)] px-3" placeholder="friend@example.com" autoComplete="off" />
        </label>
        <label className="grid gap-1 text-sm">
          <span>A short note</span>
          <textarea maxLength={240} rows={3} value={message} onChange={(e) => setMessage(e.target.value)} className="rounded-xl border border-[var(--line)] bg-[var(--space-1)] px-3 py-2" placeholder="Live long and prosper." />
        </label>
      </fieldset>

      {checkoutEnabled ? (
        <button type="submit" className="btn btn-primary" disabled={busy}>
          {busy ? "Opening secure checkout…" : `Pay ${formatCents(amount).replace(".00", "")} with Stripe`}
        </button>
      ) : (
        <div data-testid="gift-card-coming-soon">
          <button type="button" className="btn btn-primary" disabled aria-disabled="true">Checkout coming soon</button>
          <p className="muted mt-3 text-sm">Online gift cards are almost ready. Nothing is charged until checkout is open.</p>
        </div>
      )}
      {error ? <p role="alert" className="text-sm text-[var(--danger)]">{error}</p> : null}
      <p className="dim text-xs">You&apos;ll pay on Stripe. The code is created only after payment is confirmed, not when this page loads.</p>
    </form>
  );
}

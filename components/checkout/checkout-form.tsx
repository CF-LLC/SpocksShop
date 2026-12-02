"use client";

import { track } from "@/components/analytics";

import Link from "next/link";
import { useState } from "react";
import { useCart } from "@/contexts/cart-context";
import { formatCents } from "@/lib/commerce/money";
import { EmptyState } from "@/components/ui/empty-state";
import { CartBundleNudge } from "@/components/shop/cart-bundle-nudge";
import { HolidayCutoffBanner } from "@/components/shop/holiday-cutoff-banner";

export function CheckoutForm({ checkoutEnabled, shippingRates }: { checkoutEnabled: boolean; shippingRates: { name: string; amountCents: number }[] }) {
  const cart = useCart();
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [giftCardCode, setGiftCardCode] = useState("");

  if (cart.lines.length === 0) {
    return (
      <EmptyState
        icon="🛸"
        title="Your cart is empty"
        body="Add something from Closet Picks to check out."
        actions={[{ href: "/shop?tab=closet", label: "Shop Closet Picks" }, { href: "/shop?tab=amazon", label: "Amazon Picks" }]}
      />
    );
  }

  const unavailable = cart.lines.filter((l) => cart.verified[l.productId] && !cart.verified[l.productId].purchasable);

  async function pay() {
    track("checkout_start");
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/checkout", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ items: cart.lines, method: "ship", ...(giftCardCode.trim() ? { giftCardCode: giftCardCode.trim() } : {}) }),
      });
      const data = (await res.json().catch(() => ({}))) as { url?: string; error?: string };
      if (res.ok && data.url) {
        window.location.assign(data.url);
        return;
      }
      setError(data.error ?? "Checkout failed. Nothing was charged.");
      void cart.refresh();
    } catch {
      setError("Network problem. Nothing was charged; please try again.");
    }
    setBusy(false);
  }

  return (
    <div className="grid gap-6 md:grid-cols-[1fr_320px]">
      <section className="panel p-5" aria-labelledby="review-title">
        <div className="mb-4 grid gap-2">
          <HolidayCutoffBanner compact />
          <CartBundleNudge />
        </div>
        <h2 id="review-title" className="t-h3 mb-3">Review items</h2>
        <ul className="divide-y divide-[var(--line)]">
          {cart.lines.map((l) => {
            const p = cart.products[l.productId];
            const v = cart.verified[l.productId];
            return (
              <li key={l.productId} className="flex items-center gap-3 py-3">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={p?.image ?? "/placeholder.svg"} alt="" className="h-14 w-14 flex-none rounded-lg object-cover" />
                <div className="min-w-0 flex-1">
                  <Link href={`/shop/${p?.slug ?? ""}`} className="line-clamp-1 font-semibold hover:underline">{p?.title}</Link>
                  <p className="dim text-sm">Qty {l.quantity}{v && !v.purchasable ? " · not available for checkout" : ""}</p>
                </div>
                <span className="price">{formatCents((p?.priceCents ?? 0) * l.quantity)}</span>
              </li>
            );
          })}
        </ul>

        <section className="mt-6" aria-labelledby="delivery-title">
          <h2 id="delivery-title" className="t-h3 mb-3">Delivery</h2>
          <div className="panel flex min-h-[44px] gap-3 border-[var(--gold)] p-4" data-testid="shipping-info">
            <span aria-hidden="true">📦</span>
            <span><span className="block font-semibold">Ships to you (US)</span><span className="muted text-sm">{shippingRates.length ? `By weight: ${shippingRates.map((r) => `${r.name} ${formatCents(r.amountCents)}`).join(", ")}.` : "Rate by weight, shown on the payment page."}</span></span>
          </div>
        </section>
      </section>

      <aside className="panel h-fit p-5" aria-labelledby="summary-title">
        <h2 id="summary-title" className="t-h3 mb-3">Summary</h2>
        <dl className="grid gap-2 text-sm">
          <div className="flex justify-between"><dt className="muted">Items</dt><dd>{formatCents(cart.subtotalCents)}</dd></div>
          <div className="flex justify-between"><dt className="muted">Shipping</dt><dd>Calculated next</dd></div>
          <div className="flex justify-between"><dt className="muted">Sales tax</dt><dd>Calculated next</dd></div>
          <div className="flex justify-between"><dt className="muted">Gift card</dt><dd>{giftCardCode.trim() ? "Applied next" : "None"}</dd></div>
        </dl>
        <label className="mt-4 grid gap-1 text-sm">
          <span className="font-semibold">Gift card code <span className="muted font-normal">(optional)</span></span>
          <input
            value={giftCardCode}
            onChange={(e) => setGiftCardCode(e.target.value.toUpperCase())}
            autoComplete="off"
            spellCheck={false}
            maxLength={80}
            placeholder="SPK-····"
            className="min-h-[44px] rounded-xl border border-[var(--line)] bg-[var(--space-1)] px-3 font-mono tracking-wide"
            aria-describedby="gift-card-hint"
          />
          <span id="gift-card-hint" className="dim">Works on Closet Picks and merch. Not on Amazon Picks. If it covers the order, we ask for your US shipping address next. A remaining balance is paid on Stripe.</span>
        </label>
        {checkoutEnabled ? (
          <>
            <button type="button" onClick={pay} disabled={busy || unavailable.length > 0} className="btn btn-primary btn-block mt-5">
              {busy ? "Opening secure checkout…" : "Pay securely with Stripe"}
            </button>
            <p className="dim mt-2 text-center text-xs">You&apos;ll enter payment details on Stripe. Items are held for you for 30 minutes.</p>
          </>
        ) : (
          <div className="mt-5" data-testid="checkout-coming-soon">
            <button type="button" className="btn btn-primary btn-block" disabled aria-disabled="true">Checkout coming soon</button>
            <p className="muted mt-3 text-sm">Online payment is almost ready. Your cart is saved on this device. Want an item now? <Link className="link" href="/contact">Contact us</Link> to ask about it.</p>
          </div>
        )}
        {unavailable.length ? <p className="mt-3 text-sm text-[var(--warn)]">Remove items marked not available to continue.</p> : null}
        {error ? <p role="alert" className="mt-3 text-sm text-[var(--danger)]">{error}</p> : null}
        <Link href="/shop" className="btn btn-ghost btn-block mt-2">Keep shopping</Link>
      </aside>
    </div>
  );
}

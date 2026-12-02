import type { Metadata } from "next";
import Link from "next/link";
import { GiftCardAddressForm } from "@/components/checkout/gift-card-address-form";
import { EmptyState } from "@/components/ui/empty-state";
import { db } from "@/lib/db";
import { giftCardCoverPageState, isOrderNumber } from "@/lib/gift-card/cover-order";
import { redirect } from "next/navigation";

export const metadata: Metadata = { title: "Shipping address", robots: { index: false } };
export const dynamic = "force-dynamic";

/** Collects a ship-to for a gift card that covered the order. Loading this page does not mark it paid. */
export default async function GiftCardAddressPage({ searchParams }: { searchParams: Promise<{ order?: string }> }) {
  const orderNumber = ((await searchParams).order ?? "").trim();
  if (!isOrderNumber(orderNumber)) {
    return (
      <div className="mx-auto max-w-xl py-6">
        <EmptyState icon="📦" title="We couldn't find that checkout" body="Start again from your cart. If a gift card was held, it is released when the checkout expires." actions={[{ href: "/checkout", label: "Return to checkout" }]} />
      </div>
    );
  }
  let state: "open" | "done" | "expired" | "missing" = "missing";
  try {
    state = await giftCardCoverPageState(db, orderNumber);
  } catch {
    state = "open";
  }
  if (state === "done") redirect(`/checkout/success?order=${encodeURIComponent(orderNumber)}`);
  if (state === "expired" || state === "missing") {
    return (
      <div className="mx-auto max-w-xl py-6">
        <EmptyState
          icon="🛰️"
          title={state === "expired" ? "This checkout expired" : "We couldn't find that checkout"}
          body="The gift card was not charged, and the items are available again if the hold expired."
          actions={[{ href: "/checkout", label: "Return to checkout" }, { href: "/shop", label: "Keep shopping" }]}
        />
      </div>
    );
  }
  return (
    <div className="mx-auto max-w-xl">
      <p className="t-eyebrow mb-2">Checkout</p>
      <h1 className="t-h1 mb-2">Shipping address</h1>
      <p className="muted mb-6 text-sm">Order <strong className="text-[var(--text)]">{orderNumber}</strong>. <Link href="/checkout" className="underline">Back to the cart</Link></p>
      <GiftCardAddressForm orderNumber={orderNumber} />
    </div>
  );
}

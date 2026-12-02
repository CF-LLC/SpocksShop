import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = { title: "Gift card", robots: { index: false } };

/** Confirms the browser returned from Stripe. Does not create or reveal a code. */
export default function GiftCardSuccessPage() {
  return (
    <div className="mx-auto max-w-xl py-6 text-center">
      <p className="text-5xl" aria-hidden>🖖</p>
      <h1 className="t-h1 mt-4">Payment received. The code is on its way.</h1>
      <p className="muted mt-3">
        If the payment went through, we email the gift card code after Stripe confirms it. That email goes to the recipient when you added one, and you get a confirmation either way.
      </p>
      <p className="muted mt-2">This page does not create the code. If the email hasn&apos;t arrived in a few minutes, check spam, then contact us with your Stripe receipt.</p>
      <div className="mt-8 flex flex-wrap justify-center gap-3">
        <Link href="/shop" className="btn btn-primary">Shop Closet Picks</Link>
        <Link href="/gift-cards" className="btn btn-outline">Buy another</Link>
      </div>
    </div>
  );
}

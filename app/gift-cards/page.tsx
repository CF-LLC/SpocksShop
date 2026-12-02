import type { Metadata } from "next";
import Link from "next/link";
import { GiftCardBuyForm } from "@/components/gift-card/buy-form";
import { GIFT_CARD_PAGE_DESCRIPTION, GIFT_CARD_REDEEM_NOTE, GIFT_CARD_SHIPPING_NOTE } from "@/lib/gift-card/copy";
import { pageSeo } from "@/lib/seo";
import { stripeSettings } from "@/lib/stripe";

export const metadata: Metadata = pageSeo("/gift-cards", "Digital gift cards", GIFT_CARD_PAGE_DESCRIPTION);

export default function GiftCardPage() {
  const checkoutEnabled = stripeSettings().checkoutEnabled;
  return (
    <div className="mx-auto grid max-w-5xl gap-8 lg:grid-cols-[1fr_minmax(0,28rem)] lg:items-start">
      <header className="space-y-4">
        <p className="t-eyebrow">Gift card</p>
        <h1 className="t-h1">A gift that doesn&apos;t need a shipping label</h1>
        <p className="t-lead">
          $10, $25, or $50, emailed after payment. Spend it later on Closet Picks and merch.
        </p>
        <div className="panel space-y-3 p-5 text-sm">
          <p>{GIFT_CARD_REDEEM_NOTE}</p>
          <p className="muted">{GIFT_CARD_SHIPPING_NOTE}</p>
          <p className="dim">Based in Bentonville, Arkansas. The code arrives by email. This page never shows it.</p>
        </div>
        <p className="text-sm">
          <Link href="/shop" className="underline">Shop Closet Picks</Link>
          {" · "}
          <Link href="/drop" className="underline">Shop merch</Link>
          {" · "}
          <Link href="/holiday" className="underline">Holiday gifts</Link>
        </p>
      </header>
      <GiftCardBuyForm checkoutEnabled={checkoutEnabled} />
    </div>
  );
}

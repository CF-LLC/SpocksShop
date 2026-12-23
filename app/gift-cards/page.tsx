import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";
import { GiftCardBuyForm } from "@/components/gift-card/buy-form";
import { GIFT_CARD_PAGE_DESCRIPTION, GIFT_CARD_REDEEM_NOTE, GIFT_CARD_SHIPPING_NOTE, GIFT_CARD_SHIPPING_NOTE_AFTER } from "@/lib/gift-card/copy";
import { pageSeo } from "@/lib/seo";
import { isAfterChristmas } from "@/lib/shop/after-christmas";
import { shopNow } from "@/lib/shop/now";
import { stripeSettings } from "@/lib/stripe";

export const dynamic = "force-dynamic";

export const metadata: Metadata = pageSeo("/gift-cards", "Digital gift cards", GIFT_CARD_PAGE_DESCRIPTION);

export default async function GiftCardPage() {
  await connection();
  const checkoutEnabled = stripeSettings().checkoutEnabled;
  const afterChristmas = isAfterChristmas(shopNow());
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
          <p className="muted">{afterChristmas ? GIFT_CARD_SHIPPING_NOTE_AFTER : GIFT_CARD_SHIPPING_NOTE}</p>
          <p className="dim">Based in Bentonville, Arkansas. The code arrives by email. This page never shows it.</p>
        </div>
        <p className="text-sm">
          <Link href="/shop" className="underline">Shop Closet Picks</Link>
          {" · "}
          <Link href="/drop" className="underline">Shop merch</Link>
          {" · "}
          <Link href="/holiday" className="underline">{afterChristmas ? "Spend a gift card" : "Holiday gifts"}</Link>
        </p>
      </header>
      <GiftCardBuyForm checkoutEnabled={checkoutEnabled} />
    </div>
  );
}

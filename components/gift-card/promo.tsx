import Link from "next/link";
import { GIFT_CARD_PATH, GIFT_CARD_PROMO_BODY, GIFT_CARD_PROMO_BODY_AFTER, GIFT_CARD_PROMO_KICKER, GIFT_CARD_PROMO_TITLE, GIFT_CARD_REDEEM_NOTE } from "@/lib/gift-card/copy";
import { isAfterChristmas } from "@/lib/shop/after-christmas";
import { shopNow } from "@/lib/shop/now";

/** Homepage and shop entry. Does not replace the physical-shipping cutoff. */
export function GiftCardPromo({ compact = false }: { compact?: boolean }) {
  const afterChristmas = isAfterChristmas(shopNow());
  return (
    <section aria-labelledby="gift-card-promo-title" data-testid="gift-card-promo" className="panel relative overflow-hidden p-6 sm:p-8">
      <span aria-hidden className="absolute top-0 right-0 h-24 w-24 rounded-bl-full bg-[color-mix(in_srgb,var(--gold)_18%,transparent)]" />
      <p className="t-eyebrow">{GIFT_CARD_PROMO_KICKER}</p>
      <h2 id="gift-card-promo-title" className="t-h2 mt-2 max-w-2xl">{GIFT_CARD_PROMO_TITLE}</h2>
      <p className="t-lead mt-3 max-w-2xl">{afterChristmas ? GIFT_CARD_PROMO_BODY_AFTER : GIFT_CARD_PROMO_BODY}</p>
      {compact ? null : <p className="muted mt-2 max-w-2xl text-sm">{GIFT_CARD_REDEEM_NOTE}</p>}
      <div className="mt-6 flex flex-wrap items-center gap-3">
        <Link href={GIFT_CARD_PATH} className="btn btn-primary">Buy a gift card</Link>
        <span className="dim text-sm">$10 · $25 · $50 · emailed</span>
      </div>
    </section>
  );
}

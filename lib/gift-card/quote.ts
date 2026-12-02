/** Face values a shopper can buy. Not a price from the client at redemption time. */
export const GIFT_CARD_AMOUNTS_CENTS = [1000, 2500, 5000] as const;
export type GiftCardAmountCents = (typeof GIFT_CARD_AMOUNTS_CENTS)[number];

export const STRIPE_MIN_CHARGE_CENTS = 50;

/** Stripe Tax code "Gift card". Nontaxable at face value in US jurisdictions, including Arkansas. */
export const GIFT_CARD_TAX_CODE = "txcd_10502000";

export function isGiftCardAmount(cents: number): cents is GiftCardAmountCents {
  return (GIFT_CARD_AMOUNTS_CENTS as readonly number[]).includes(cents);
}

export type TenderQuote = {
  /** Cents to take off the pre-tax order total. Never more than the balance or the order. */
  appliedCents: number;
  /**
   * True only when tax is off and the card covers merch + shipping, so no Stripe charge is required.
   * When Stripe Tax is on, the card never skips Checkout: tax is still due on the goods.
   */
  coversAll: boolean;
};

/**
 * How much of this order the balance can pay.
 * Gift cards are a tender against the pre-tax total (items + shipping), not a price cut.
 * A leftover card charge under Stripe's $0.50 minimum is avoided by leaving $0.50 on the card
 * when tax is off. When tax is on, Checkout adds tax after the coupon, so we do not reshape it.
 */
export function quoteTender(balanceCents: number, orderCents: number, opts: { taxEnabled: boolean }): TenderQuote {
  if (balanceCents <= 0 || orderCents <= 0) return { appliedCents: 0, coversAll: false };
  if (!opts.taxEnabled && balanceCents >= orderCents) return { appliedCents: orderCents, coversAll: true };
  let applied = Math.min(balanceCents, orderCents);
  const remainder = orderCents - applied;
  if (!opts.taxEnabled && remainder > 0 && remainder < STRIPE_MIN_CHARGE_CENTS) {
    applied = orderCents - STRIPE_MIN_CHARGE_CENTS;
    if (applied <= 0) return { appliedCents: 0, coversAll: false };
  }
  if (applied > balanceCents || applied < 0) return { appliedCents: 0, coversAll: false };
  return { appliedCents: applied, coversAll: false };
}

/** What Stripe Checkout should charge: order total (pre-tax) + tax Stripe computed − gift card tender. */
export function chargedAmountMatches(
  order: { totalCents: number; giftCardCents?: number | null },
  session: { amount_total: number | null; total_details?: { amount_tax?: number | null } | null },
): boolean {
  if (session.amount_total == null) return true;
  const tax = session.total_details?.amount_tax ?? 0;
  const gift = order.giftCardCents ?? 0;
  return session.amount_total === order.totalCents + tax - gift;
}

export type HoldPlan =
  | { type: "idempotent"; appliedCents: number; balanceAfter: number }
  | { type: "hold"; appliedCents: number; balanceAfter: number; coversAll: boolean }
  | { type: "empty" };

export function planHold(
  card: { balanceCents: number; holds: { reference: string; amountCents: number; state: string }[] },
  orderCents: number,
  reference: string,
  opts: { taxEnabled: boolean },
): HoldPlan {
  const existing = card.holds.find((h) => h.reference === reference);
  if (existing && existing.state !== "void") {
    return { type: "idempotent", appliedCents: existing.amountCents, balanceAfter: card.balanceCents };
  }
  const quote = quoteTender(card.balanceCents, orderCents, opts);
  if (quote.appliedCents <= 0) return { type: "empty" };
  if (quote.appliedCents > card.balanceCents) return { type: "empty" };
  const balanceAfter = card.balanceCents - quote.appliedCents;
  if (balanceAfter < 0) return { type: "empty" };
  return { type: "hold", appliedCents: quote.appliedCents, balanceAfter, coversAll: quote.coversAll };
}

/** Channels that take a gift card. Amazon Picks are affiliate links, not checkout. */
export function giftCardChannelAllowed(channel: string): boolean {
  return channel === "closet" || channel === "drop";
}

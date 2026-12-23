import { shopNow } from "./now";

export const AFTER_CHRISTMAS_TZ = "America/Chicago";

/**
 * After-Christmas merchandising starts at midnight America/Chicago on Dec 26, 2026.
 * December is CST (UTC-6), so that instant is 06:00 UTC.
 */
export const AFTER_CHRISTMAS_START = new Date("2026-12-26T06:00:00.000Z");

export const AFTER_CHRISTMAS_NAV_LABEL = "Gift finds";
export const AFTER_CHRISTMAS_FOOTER_LABEL = "Gift finds";

export const AFTER_CHRISTMAS_KICKER = "After Christmas";
export const AFTER_CHRISTMAS_TITLE = "Got a gift card? Spend it here.";
export const AFTER_CHRISTMAS_LEAD =
  "Redeem a SpockShop gift card on Closet Picks and merch. You can still buy a digital gift card, too.";

export const AFTER_CHRISTMAS_SHARE_TITLE = "Got a gift card? Spend it here";
export const AFTER_CHRISTMAS_SHARE_DESCRIPTION =
  "Spend a SpockShop gift card on Closet Picks and merch from Bentonville, Arkansas. Digital gift cards are still available.";

export const AFTER_CHRISTMAS_SHARE_CARD = {
  kicker: "After Christmas",
  title: "Got a gift card? Spend it here",
  subtitle: "Closet Picks and merch, plus digital gift cards",
  alt: "Spend a SpockShop gift card on Closet Picks and merch",
} as const;

/** True from Dec 26, 2026 00:00 America/Chicago onward. */
export function isAfterChristmas(now: Date = shopNow()): boolean {
  return now.getTime() >= AFTER_CHRISTMAS_START.getTime();
}

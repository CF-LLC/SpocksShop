import { connection } from "next/server";
import { SHARE_CARDS, SHARE_CARD_CONTENT_TYPE, SHARE_CARD_SIZE, renderShareCard, renderShareCardCopy } from "@/lib/brand/share-card";
import { AFTER_CHRISTMAS_SHARE_CARD, isAfterChristmas } from "@/lib/shop/after-christmas";
import { shopNow } from "@/lib/shop/now";

export const alt = SHARE_CARDS.holiday.alt;
export const size = SHARE_CARD_SIZE;
export const contentType = SHARE_CARD_CONTENT_TYPE;
export const dynamic = "force-dynamic";

export default async function Image() {
  await connection();
  if (isAfterChristmas(shopNow())) return renderShareCardCopy(AFTER_CHRISTMAS_SHARE_CARD);
  return renderShareCard("holiday");
}

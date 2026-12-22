import { SHARE_CARDS, SHARE_CARD_CONTENT_TYPE, SHARE_CARD_SIZE, renderShareCard } from "@/lib/brand/share-card";

export const alt = SHARE_CARDS["gift-cards"].alt;
export const size = SHARE_CARD_SIZE;
export const contentType = SHARE_CARD_CONTENT_TYPE;

export default function Image() {
  return renderShareCard("gift-cards");
}

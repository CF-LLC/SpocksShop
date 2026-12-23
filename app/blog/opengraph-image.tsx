import { SHARE_CARD_CONTENT_TYPE, SHARE_CARD_SIZE, renderShareCardCopy } from "@/lib/brand/share-card";
import { BLOG_INDEX_SHARE } from "@/lib/blog/share";

export const alt = BLOG_INDEX_SHARE.alt;
export const size = SHARE_CARD_SIZE;
export const contentType = SHARE_CARD_CONTENT_TYPE;
export const dynamic = "force-dynamic";

export default function Image() {
  return renderShareCardCopy(BLOG_INDEX_SHARE);
}

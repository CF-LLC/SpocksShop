import { SHARE_CARD_CONTENT_TYPE, SHARE_CARD_SIZE, renderShareCardCopy } from "@/lib/brand/share-card";
import { publishedBySlug } from "@/lib/blog/repo";
import { BLOG_INDEX_SHARE, blogPostShareCard } from "@/lib/blog/share";

export const alt = "SpockShop Blog post";
export const size = SHARE_CARD_SIZE;
export const contentType = SHARE_CARD_CONTENT_TYPE;
export const dynamic = "force-dynamic";

export default async function Image({ params }: { params: Promise<{ slug: string }> }) {
  const post = await publishedBySlug((await params).slug);
  return renderShareCardCopy(post ? blogPostShareCard(post) : BLOG_INDEX_SHARE);
}

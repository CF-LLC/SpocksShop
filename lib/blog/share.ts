import { blogCanonical, blogOrigin } from "./config";
import { blogKindLabel } from "./kind";
import type { ShareCardCopy } from "@/lib/brand/share-card";

export const BLOG_INDEX_SHARE: ShareCardCopy = {
  kicker: "SpockShop Blog",
  title: "Space gifts, guides & explainers",
  subtitle: "Buying guides, how-tos, and plain-English astronomy notes",
  alt: "SpockShop Blog — space gifts, guides, and explainers",
};

export function blogIndexShareImageUrl(): string {
  return `${blogOrigin()}/opengraph-image`;
}

export function blogPostShareImageUrl(slug: string): string {
  return `${blogOrigin()}/${slug}/opengraph-image`;
}

export function blogPostShareCard(post: { title: string; description: string; kind: string }): ShareCardCopy {
  const subtitle = post.description.trim() || "A guide from Spock's Resale Shop";
  return {
    kicker: blogKindLabel(post.kind),
    title: post.title,
    subtitle: subtitle.length > 140 ? `${subtitle.slice(0, 137).trimEnd()}…` : subtitle,
    alt: `${post.title} — SpockShop Blog`,
  };
}

export function blogPostCanonicalShare(slug: string): string {
  return blogCanonical(slug);
}

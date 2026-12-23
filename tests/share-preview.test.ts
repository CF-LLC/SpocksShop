import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { SHARE_CARDS } from "../lib/brand/share-card";
import { pageSeo, SITE, SITE_DESCRIPTION, SITE_NAME } from "../lib/seo";

const src = (p: string) => readFileSync(p, "utf8");

describe("storefront share previews", () => {
  it("pageSeo sets matching Open Graph and Twitter titles without pinning an image", () => {
    const meta = pageSeo("/holiday", "Holiday gift guide", "Holiday gifts from the Closet.");
    expect(meta.openGraph).toMatchObject({ title: "Holiday gift guide", description: "Holiday gifts from the Closet.", url: `${SITE}/holiday` });
    expect(meta.twitter).toMatchObject({ card: "summary_large_image", title: "Holiday gift guide", description: "Holiday gifts from the Closet." });
    expect(meta.openGraph).not.toHaveProperty("images");
    expect(meta.twitter).not.toHaveProperty("images");
  });

  it("gives /, /shop, /holiday, and /gift-cards their own generated preview images", () => {
    const files = [
      "app/opengraph-image.tsx",
      "app/twitter-image.tsx",
      "app/shop/opengraph-image.tsx",
      "app/shop/twitter-image.tsx",
      "app/holiday/opengraph-image.tsx",
      "app/holiday/twitter-image.tsx",
      "app/gift-cards/opengraph-image.tsx",
      "app/gift-cards/twitter-image.tsx",
    ];
    for (const file of files) {
      const body = src(file);
      expect(body).toContain("renderShareCard");
      expect(body).toContain("SHARE_CARD_SIZE");
    }
    expect(src("app/opengraph-image.tsx")).toContain('renderShareCard("home")');
    expect(src("app/shop/opengraph-image.tsx")).toContain('renderShareCard("shop")');
    expect(src("app/holiday/opengraph-image.tsx")).toContain('renderShareCard("holiday")');
    expect(src("app/gift-cards/opengraph-image.tsx")).toContain('renderShareCard("gift-cards")');
  });

  it("gives the blog index and posts generated preview images", () => {
    const files = [
      "app/blog/opengraph-image.tsx",
      "app/blog/twitter-image.tsx",
      "app/blog/[slug]/opengraph-image.tsx",
      "app/blog/[slug]/twitter-image.tsx",
    ];
    for (const file of files) {
      const body = src(file);
      expect(body).toContain("renderShareCardCopy");
      expect(body).toContain("SHARE_CARD_SIZE");
    }
    expect(src("app/blog/page.tsx")).toContain("blogIndexShareImageUrl");
    expect(src("app/blog/[slug]/page.tsx")).toContain("blogPostShareImageUrl");
    expect(src("app/blog/[slug]/page.tsx")).toContain("twitter:");
  });

  it("uses distinct on-brand card copy and never mentions Depop or Vinted", () => {
    const titles = Object.values(SHARE_CARDS).map((c) => c.title);
    expect(new Set(titles).size).toBe(titles.length);
    const dumped = JSON.stringify(SHARE_CARDS).toLowerCase();
    expect(dumped).not.toMatch(/depop|vinted/);
    expect(SHARE_CARDS.home.alt).toContain(SITE_NAME);
    expect(src("lib/brand/share-card.tsx")).toContain("iconDataUri");
  });

  it("keeps closet product pages on the product photo for Open Graph and Twitter", () => {
    const product = src("app/shop/[slug]/page.tsx");
    expect(product).toContain("openGraph:");
    expect(product).toContain("twitter:");
    expect(product).toContain("images: [image]");
  });

  it("gives /holiday its own share title and description, distinct from the homepage", () => {
    const holiday = src("app/holiday/page.tsx");
    expect(holiday).toContain("pageSeo(HOLIDAY_PATH, HOLIDAY_SHARE_TITLE, HOLIDAY_SHARE_DESCRIPTION)");
    expect(holiday).toContain('HOLIDAY_SHARE_TITLE = "Holiday gift guide"');
    expect(holiday).toContain("Holiday gifts from Closet Picks and Amazon Picks");
    expect(holiday).not.toContain(SITE_DESCRIPTION);
    const home = pageSeo("/", SITE_NAME, SITE_DESCRIPTION, { absolute: true });
    expect(home.openGraph).toMatchObject({ title: SITE_NAME });
    expect("Holiday gift guide").not.toBe(SITE_NAME);
  });
});

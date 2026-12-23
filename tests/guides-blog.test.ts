import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { blogCanonical } from "../lib/blog/config";
import { blogKindLabel } from "../lib/blog/kind";
import { BLOG_INDEX_SHARE, blogIndexShareImageUrl, blogPostShareCard, blogPostShareImageUrl } from "../lib/blog/share";

const src = (p: string) => readFileSync(p, "utf8");

describe("guides index lists published blog posts", () => {
  it("loads published posts only and links each to the public blog URL", () => {
    const page = src("app/guides/page.tsx");
    expect(page).toContain("allPublished");
    expect(page).toContain("blogCanonical");
    expect(page).toContain("publishedGuides");
    expect(page).toContain("/shop?tab=amazon");
    expect(page).not.toMatch(/status:\s*[\"']draft[\"']/);
    expect(src("lib/blog/repo.ts")).toMatch(/allPublished[\s\S]*eq\(blogPosts\.status, "published"\)/);
    expect(src("app/sitemap.ts")).toContain('"/guides"');
    expect(blogCanonical("star-trek-merchandise")).toBe("https://blog.spockshop.com/star-trek-merchandise");
  });

  it("labels post kinds for the guides cards", () => {
    expect(blogKindLabel("buying_guide")).toBe("Buying guide");
    expect(blogKindLabel("how_to")).toBe("How to");
    expect(blogKindLabel("explainer")).toBe("Explainer");
  });
});

describe("blog share metadata helpers", () => {
  it("points Open Graph images at the blog host routes that return a card", () => {
    expect(blogIndexShareImageUrl()).toBe("https://blog.spockshop.com/opengraph-image");
    expect(blogPostShareImageUrl("star-trek-merchandise")).toBe("https://blog.spockshop.com/star-trek-merchandise/opengraph-image");
    const card = blogPostShareCard({ title: "Choosing the Best Star Trek Merchandise for Your Home", description: "Upgrade your home.", kind: "buying_guide" });
    expect(card.kicker).toBe("Buying guide");
    expect(card.title).toContain("Star Trek Merchandise");
    expect(JSON.stringify([BLOG_INDEX_SHARE, card]).toLowerCase()).not.toMatch(/depop|vinted/);
  });
});

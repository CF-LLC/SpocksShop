import { describe, expect, it } from "vitest";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { readFileSync } from "node:fs";
import { ValentinesBanner, ValentinesCard, isValentinesSeason } from "../components/shop/valentines";

describe("Valentine's homepage", () => {
  it("shows the seasonal promotion through February 14 in Chicago", () => {
    expect(isValentinesSeason(new Date("2026-12-25T23:59:59-06:00"))).toBe(false);
    expect(isValentinesSeason(new Date("2026-12-29T09:00:00-06:00"))).toBe(true);
    expect(isValentinesSeason(new Date("2027-02-14T23:59:59-06:00"))).toBe(true);
    expect(isValentinesSeason(new Date("2027-02-15T00:00:00-06:00"))).toBe(false);
  });

  it("links the banner and body card to the gift guide and retains gift cards", () => {
    const banner = renderToStaticMarkup(createElement(ValentinesBanner));
    const card = renderToStaticMarkup(createElement(ValentinesCard));
    for (const html of [banner, card]) {
      expect(html).toContain('href="/gifts/valentines-and-galentines-gifts"');
      expect(html.toLowerCase()).not.toMatch(/depop|vinted|star trek/);
    }
    expect(banner).toContain("printed");
    expect(banner).toContain("order ahead");
    expect(banner.indexOf("Got a gift card?")).toBeGreaterThan(banner.indexOf("/gifts/valentines-and-galentines-gifts"));
    expect(banner).toContain('href="/gift-cards"');
    expect(banner).toContain("Live long and prosper.");
    const home = readFileSync("app/page.tsx", "utf8");
    expect(home).toContain("<ValentinesBanner />");
    expect(home).toContain("<ValentinesCard />");
  });
});

import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  AFTER_CHRISTMAS_START,
  AFTER_CHRISTMAS_TITLE,
  isAfterChristmas,
} from "../lib/shop/after-christmas";
import { shopNow } from "../lib/shop/now";
import { mainNav } from "../lib/nav";
import { GIFT_CARD_PROMO_BODY, GIFT_CARD_PROMO_BODY_AFTER } from "../lib/gift-card/copy";

const src = (p: string) => readFileSync(p, "utf8");

describe("after-Christmas date switch", () => {
  it("starts at midnight America/Chicago on Dec 26, 2026", () => {
    expect(AFTER_CHRISTMAS_START.toISOString()).toBe("2026-12-26T06:00:00.000Z");
    const startInChicago = new Intl.DateTimeFormat("en-US", {
      timeZone: "America/Chicago",
      year: "numeric",
      month: "long",
      day: "numeric",
      hour: "numeric",
      minute: "numeric",
      second: "numeric",
      hourCycle: "h23",
      timeZoneName: "short",
    }).format(AFTER_CHRISTMAS_START);
    expect(startInChicago).toMatch(/December 26, 2026/);
    expect(startInChicago).toMatch(/00:00:00/);
  });

  it("keeps Christmas merchandising through Dec 25 CT and switches at Dec 26 00:00 CT", () => {
    expect(isAfterChristmas(new Date("2026-12-25T23:59:59.999-06:00"))).toBe(false);
    expect(isAfterChristmas(new Date("2026-12-26T05:59:59.999Z"))).toBe(false);
    expect(isAfterChristmas(new Date("2026-12-26T06:00:00.000Z"))).toBe(true);
    expect(isAfterChristmas(new Date("2026-12-26T00:00:00.000-06:00"))).toBe(true);
    expect(isAfterChristmas(new Date("2026-12-27T12:00:00.000Z"))).toBe(true);
  });

  it("switches the Holiday nav link to Valentine's gifts only after the switch", () => {
    const before = mainNav(false, false, new Date("2026-12-25T18:00:00.000Z"));
    const after = mainNav(false, false, new Date("2026-12-26T06:00:00.000Z"));
    expect(before.find((l) => l.href === "/holiday")?.label).toBe("Holiday");
    expect(after.find((l) => l.href === "/gifts/valentines-and-galentines-gifts")?.label).toBe("Valentine's gifts");
    expect(after.some((l) => l.href === "/holiday")).toBe(false);
  });

  it("wires the homepage, holiday page, and layout to the request-time clock", () => {
    expect(src("app/page.tsx")).toContain("isAfterChristmas");
    expect(src("app/page.tsx")).toContain("AfterChristmasBanner");
    expect(src("app/page.tsx")).toContain("HolidayGiftBanner");
    expect(src("app/page.tsx")).toContain("connection()");
    expect(src("app/holiday/page.tsx")).toContain("isAfterChristmas");
    expect(src("app/holiday/page.tsx")).toContain("AFTER_CHRISTMAS_TITLE");
    expect(AFTER_CHRISTMAS_TITLE).toBe("Got a gift card? Spend it here.");
    expect(src("app/layout.tsx")).toContain("connection()");
    expect(src("app/layout.tsx")).toContain("afterChristmas");
    expect(src("app/holiday/opengraph-image.tsx")).toContain("connection()");
    expect(AFTER_CHRISTMAS_TITLE).toMatch(/gift card/i);
    expect(GIFT_CARD_PROMO_BODY).toMatch(/Dec 15/);
    expect(GIFT_CARD_PROMO_BODY_AFTER).toMatch(/gift card/i);
    expect(GIFT_CARD_PROMO_BODY_AFTER.toLowerCase()).not.toMatch(/depop|vinted/);
    expect(src("components/shop/after-christmas-banner.tsx").toLowerCase()).not.toMatch(/depop|vinted/);
    expect(src("app/holiday/page.tsx").toLowerCase()).not.toMatch(/vinted/);
  });

  it("lets SPOCKSHOP_NOW override the clock for local preview only when it parses", () => {
    expect(shopNow({ SPOCKSHOP_NOW: "2026-12-27T12:00:00.000Z" }).toISOString()).toBe("2026-12-27T12:00:00.000Z");
    expect(shopNow({ SPOCKSHOP_NOW: "not-a-date" }).getTime()).toBeGreaterThan(0);
  });
});

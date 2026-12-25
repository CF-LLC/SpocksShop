import { describe, expect, it } from "vitest";
import { absoluteHttpsUrl, closetMerchantReturnPolicy, closetProductJsonLd } from "../lib/shop/product-jsonld";
import type { ShippingRateRow } from "../lib/commerce/shipping";

const liveRates: ShippingRateRow[] = [
  { id: "a", name: "Up to 1 lb", minWeightLb: "0", maxWeightLb: "1", amountCents: 599, isActive: true },
  { id: "b", name: "1–5 lb", minWeightLb: "1.01", maxWeightLb: "5", amountCents: 999, isActive: true },
  { id: "c", name: "5–20 lb", minWeightLb: "5.01", maxWeightLb: "20", amountCents: 1999, isActive: true },
];

const product = {
  title: "olive bomber jacket",
  description: "Warm layer.",
  brand: "Other",
  condition: "Good",
  priceCents: 1200,
  categoryName: "Clothing",
  status: "listed" as const,
  available: 1,
  slug: "olive-bomber",
  sku: "SRS-1",
  hasPhotos: true,
  weightLb: 0.5,
  source: "closet" as const,
  images: [
    { id: "1", src: "/media/closet/abc/one.jpg", alt: "front", width: 1200, height: 1000 },
    { id: "2", src: "https://spockshop.com/media/closet/abc/two.jpg", alt: "back", width: 1200, height: 1000 },
  ],
};

describe("absoluteHttpsUrl", () => {
  it("turns relative and protocol-relative paths into https://spockshop.com URLs", () => {
    expect(absoluteHttpsUrl("/media/closet/abc/one.jpg")).toBe("https://spockshop.com/media/closet/abc/one.jpg");
    expect(absoluteHttpsUrl("media/closet/abc/one.jpg")).toBe("https://spockshop.com/media/closet/abc/one.jpg");
    expect(absoluteHttpsUrl("//spockshop.com/media/x.jpg")).toBe("https://spockshop.com/media/x.jpg");
    expect(absoluteHttpsUrl("http://spockshop.com/media/x.jpg")).toBe("https://spockshop.com/media/x.jpg");
    expect(absoluteHttpsUrl("https://cdn.example/x.jpg")).toBe("https://cdn.example/x.jpg");
  });
});

describe("closet Product JSON-LD", () => {
  it("uses absolute image URLs, live weight-table shipping, and the 30-day Closet return policy", () => {
    const ld = closetProductJsonLd(product, liveRates);
    expect(ld.image).toEqual([
      "https://spockshop.com/media/closet/abc/one.jpg",
      "https://spockshop.com/media/closet/abc/two.jpg",
    ]);
    expect(ld.offers.shippingDetails).toMatchObject({
      "@type": "OfferShippingDetails",
      shippingRate: { value: "5.99", currency: "USD" },
      shippingDestination: { addressCountry: "US" },
    });
    expect(ld.offers.hasMerchantReturnPolicy).toEqual(closetMerchantReturnPolicy);
    expect(ld.offers.hasMerchantReturnPolicy).toMatchObject({
      applicableCountry: "US",
      returnPolicyCategory: "https://schema.org/MerchantReturnFiniteReturnWindow",
      merchantReturnDays: 30,
      returnMethod: "https://schema.org/ReturnByMail",
      returnFees: "https://schema.org/ReturnFeesCustomerResponsibility",
    });
    expect(JSON.stringify(ld)).not.toMatch(/depop|vinted|2510|Turner/i);
  });

  it("quotes the matching Closet rate for a heavier item and omits shipping when the table cannot quote", () => {
    expect(closetProductJsonLd({ ...product, weightLb: 3 }, liveRates).offers.shippingDetails?.shippingRate.value).toBe("9.99");
    expect(closetProductJsonLd({ ...product, weightLb: 0 }, liveRates).offers.shippingDetails).toBeUndefined();
    expect(closetProductJsonLd(product, []).offers.shippingDetails).toBeUndefined();
  });

  it("does not attach the Closet return policy to community listings", () => {
    const ld = closetProductJsonLd({ ...product, source: "community" as const }, liveRates);
    expect(ld.offers.hasMerchantReturnPolicy).toBeUndefined();
  });
});

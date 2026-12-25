import { quoteShipping, type ShippingRateRow } from "@/lib/commerce/shipping";
import { SITE } from "@/lib/seo";
import { productSeo } from "@/lib/shop/seo";
import type { Product } from "@/lib/types";

/** Closet Picks: Cooper confirmed 30-day returns. Repo has no fee/method page, so JSON-LD uses standard return by mail. */
export const CLOSET_RETURN_DAYS = 30;

export const closetMerchantReturnPolicy = {
  "@type": "MerchantReturnPolicy",
  applicableCountry: "US",
  returnPolicyCategory: "https://schema.org/MerchantReturnFiniteReturnWindow",
  merchantReturnDays: CLOSET_RETURN_DAYS,
  returnMethod: "https://schema.org/ReturnByMail",
  returnFees: "https://schema.org/ReturnFeesCustomerResponsibility",
} as const;

/** Full absolute https URL for Product JSON-LD. Relative /media paths become https://spockshop.com/... */
export function absoluteHttpsUrl(src: string, base = SITE): string {
  const value = src.trim();
  if (!value) return value;
  if (/^https:\/\//i.test(value)) return value;
  if (/^http:\/\//i.test(value)) return `https://${value.slice("http://".length)}`;
  if (value.startsWith("//")) return `https:${value}`;
  const origin = base.replace(/\/$/, "");
  return value.startsWith("/") ? `${origin}${value}` : `${origin}/${value}`;
}

type JsonLdProduct = Pick<Product, "title" | "description" | "brand" | "condition" | "priceCents" | "categoryName" | "status" | "available" | "slug" | "sku" | "images" | "hasPhotos" | "weightLb" | "source">;

function closetShippingDetails(weightLb: number, rates: ShippingRateRow[]) {
  const quote = quoteShipping({ method: "ship", weightLb, rates });
  if (!quote.ok) return undefined;
  return {
    "@type": "OfferShippingDetails",
    shippingRate: { "@type": "MonetaryAmount", value: (quote.amountCents / 100).toFixed(2), currency: "USD" },
    shippingDestination: { "@type": "DefinedRegion", addressCountry: "US" },
  };
}

/** Product JSON-LD for a Closet (or community) listing. Images are absolute https URLs. Shipping uses the live Closet weight table. */
export function closetProductJsonLd(product: JsonLdProduct, rates: ShippingRateRow[]) {
  const sold = product.status === "sold" || product.available === 0;
  const images = product.hasPhotos
    ? product.images.map((image) => absoluteHttpsUrl(image.src)).filter((url) => url.startsWith("https://"))
    : [];
  const shippingDetails = closetShippingDetails(product.weightLb, rates);
  const closet = product.source === "closet";
  return {
    "@context": "https://schema.org",
    "@type": "Product",
    name: productSeo(product).name,
    url: `${SITE}/shop/${product.slug}`,
    description: product.description,
    sku: product.sku,
    ...(images.length ? { image: images } : {}),
    ...(product.brand ? { brand: { "@type": "Brand", name: product.brand } } : {}),
    offers: {
      "@type": "Offer",
      url: `${SITE}/shop/${product.slug}`,
      priceCurrency: "USD",
      price: (product.priceCents / 100).toFixed(2),
      availability: sold ? "https://schema.org/SoldOut" : "https://schema.org/InStock",
      itemCondition: product.condition === "New" ? "https://schema.org/NewCondition" : "https://schema.org/UsedCondition",
      ...(shippingDetails ? { shippingDetails } : {}),
      ...(closet ? { hasMerchantReturnPolicy: closetMerchantReturnPolicy } : {}),
    },
  };
}

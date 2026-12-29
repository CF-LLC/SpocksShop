import Link from "next/link";
import { SpaceHero } from "@/components/space-hero";
import { SellCta } from "@/components/sell-cta";
import { communitySellersEnabled } from "@/lib/features";
import { DailyPickSection } from "@/components/shop/daily-pick";
import { canPreviewTomorrow, getDailyPickView } from "@/lib/shop/daily-pick";
import { ProductCard } from "@/components/shop/product-card";
import { EmptyState } from "@/components/ui/empty-state";
import { SectionHeader } from "@/components/ui/lcars";
import { getClosetProducts } from "@/lib/catalog";
import { SHOP_SECTIONS } from "@/lib/shop/sections";
import { approvedCommunityListings } from "@/lib/shop/queries";
import { plural } from "@/lib/utils";
import { DesignOfTheDay } from "@/components/shop/design-of-the-day";
import { HolidayGiftBanner } from "@/components/shop/holiday-gift-banner";
import { AfterChristmasBanner } from "@/components/shop/after-christmas-banner";
import { ValentinesBanner, ValentinesCard, isValentinesSeason } from "@/components/shop/valentines";
import { GiftCardPromo } from "@/components/gift-card/promo";
import { isAfterChristmas } from "@/lib/shop/after-christmas";
import { shopNow } from "@/lib/shop/now";
import { connection } from "next/server";
import { ClosetBundleBanner } from "@/components/shop/closet-bundle-banner";
import { ClosetShippingNote } from "@/components/shop/closet-shipping-note";
import { DropSignup } from "@/components/drop/signup-form";
import { designOfTheDay, dropEnabled, publicDesigns } from "@/lib/drop/config";
import { listActiveShippingRates } from "@/lib/commerce/shipping-rates";
import { pageSeo, SITE_DESCRIPTION } from "@/lib/seo";
import type { Metadata } from "next";

export const dynamic = "force-dynamic";

export const metadata: Metadata = pageSeo("/", "Spock's Resale Shop", SITE_DESCRIPTION, { absolute: true });

export default async function HomePage() {
  await connection();
  const now = shopNow();
  const afterChristmas = isAfterChristmas(now);
  const valentines = isValentinesSeason(now);
  const [closet, community, preview, rates] = await Promise.all([getClosetProducts(), approvedCommunityListings(), canPreviewTomorrow(), listActiveShippingRates()]);
  const daily = await getDailyPickView({ includeTomorrow: preview, historyDays: 0 });
  // Seller-listed items (if any are approved) are part of Closet Picks.
  const dotd = dropEnabled() ? designOfTheDay() : null;
  const closetCount = closet.length + community.length;

  const sections = [
    { href: "/shop?tab=closet", title: SHOP_SECTIONS.closet.title, blurb: SHOP_SECTIONS.closet.blurb, count: closetCount, unit: "item", accent: "var(--gold)" },
    ...(dotd ? [{ href: "/drop", title: "Merch", blurb: "Original illustrated tees, hoodies, mugs, stickers and hats from The Daily Drop.", count: publicDesigns().length, unit: "design", accent: "var(--cyan, #7fd8ff)" }] : []),
    { href: "/shop?tab=amazon", title: "Amazon Pick of the Day", blurb: "One hand-picked Amazon find, fresh every day.", count: daily.today ? 1 : 0, unit: "pick", accent: "var(--lilac)" },
  ];

  return (
    <div className="space-y-16 md:space-y-24">
      <SpaceHero />

      {valentines ? <ValentinesBanner /> : afterChristmas ? <AfterChristmasBanner /> : <HolidayGiftBanner />}

      <GiftCardPromo />

      <ClosetBundleBanner className="" />

      <section aria-labelledby="sections-title">
        <SectionHeader id="sections-title" eyebrow="Ways to shop" title="Pick a section" />
        <ul className={`grid gap-4 ${sections.length > 2 ? "md:grid-cols-3" : "md:grid-cols-2"}`}>
          {sections.map((s) => (
            <li key={s.href}>
              <Link href={s.href} className="panel group flex h-full min-h-[44px] flex-col gap-2 p-6 hover:border-[var(--line-strong)]">
                <span aria-hidden className="h-1.5 w-12 rounded-full" style={{ background: s.accent }} />
                <span className="t-h3 mt-2">{s.title}</span>
                <span className="muted text-sm">{s.blurb}</span>
                <span className="dim mt-auto pt-3 text-sm font-semibold">{s.count ? plural(s.count, s.unit) : "Nothing listed yet"} →</span>
              </Link>
            </li>
          ))}
        </ul>
      </section>

      <section aria-labelledby="closet-title">
        <SectionHeader id="closet-title" eyebrow="Closet Picks" title="Latest finds" action={closet.length ? <Link href="/shop?tab=closet" className="btn btn-outline">View all</Link> : null}>
          <p>Every item is one of a kind. When it&apos;s gone, it&apos;s gone.</p>
          <ClosetShippingNote rates={rates} />
        </SectionHeader>
        {closet.length ? (
          <ul className="grid grid-cols-2 gap-3 md:grid-cols-4 md:gap-5">
            {closet.slice(0, 4).map((p, i) => <li key={p.id}><ProductCard product={p} priority={i < 2} /></li>)}
          </ul>
        ) : (
          <EmptyState
            icon="🧳"
            title="The closet is being restocked"
            body="New one-of-a-kind finds are photographed and listed here first. In the meantime, check out our Amazon Picks."
            actions={[{ href: "/shop?tab=amazon", label: "Browse Amazon Picks" }, { href: "/contact", label: "Ask about an item" }]}
          />
        )}
      </section>

      {valentines ? <ValentinesCard /> : null}
      {dotd ? <DesignOfTheDay design={dotd} /> : null}
      {dotd ? <DropSignup source="home" /> : null}

      <DailyPickSection view={daily} compact headingId="picks-title" />

      {communitySellersEnabled() ? <SellCta /> : null}
    </div>
  );
}

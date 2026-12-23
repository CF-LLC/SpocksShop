import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";
import { pageSeo } from "@/lib/seo";
import { BuyDirectNote } from "@/components/shop/buy-direct-note";
import { ClosetBundleBanner } from "@/components/shop/closet-bundle-banner";
import { AffiliateCard } from "@/components/shop/affiliate-card";
import { ClosetShippingNote } from "@/components/shop/closet-shipping-note";
import { GiftCardPromo } from "@/components/gift-card/promo";
import { ProductCard } from "@/components/shop/product-card";
import { EmptyState } from "@/components/ui/empty-state";
import { getClosetProducts } from "@/lib/catalog";
import { listActiveShippingRates } from "@/lib/commerce/shipping-rates";
import { AMAZON_ASSOCIATES_DISCLOSURE } from "@/lib/shop/sections";
import { activeAffiliateItems, type AffiliateCard as AffiliateItem } from "@/lib/shop/queries";
import {
  GIFT_GUIDE_SECTIONS,
  HOLIDAY_PATH,
  inGiftSection,
  type GiftSectionId,
} from "@/lib/shop/holiday-gifts";
import { BUNDLE_PATH, BUNDLE_WHITE_ELEPHANT_LINE } from "@/lib/shop/closet-bundle";
import {
  AFTER_CHRISTMAS_KICKER,
  AFTER_CHRISTMAS_LEAD,
  AFTER_CHRISTMAS_SHARE_DESCRIPTION,
  AFTER_CHRISTMAS_SHARE_TITLE,
  AFTER_CHRISTMAS_TITLE,
  isAfterChristmas,
} from "@/lib/shop/after-christmas";
import { shopNow } from "@/lib/shop/now";
import type { Product } from "@/lib/types";

export const dynamic = "force-dynamic";

export const HOLIDAY_SHARE_TITLE = "Holiday gift guide";
export const HOLIDAY_SHARE_DESCRIPTION =
  "Holiday gifts from Closet Picks and Amazon Picks: under $10, white elephant ideas, and gifts for him and her. As an Amazon Associate I earn from qualifying purchases. Live long and prosper.";

export async function generateMetadata(): Promise<Metadata> {
  await connection();
  if (isAfterChristmas(shopNow())) {
    return pageSeo(HOLIDAY_PATH, AFTER_CHRISTMAS_SHARE_TITLE, AFTER_CHRISTMAS_SHARE_DESCRIPTION);
  }
  return pageSeo(HOLIDAY_PATH, HOLIDAY_SHARE_TITLE, HOLIDAY_SHARE_DESCRIPTION);
}

const grid = "grid grid-cols-2 gap-3 md:grid-cols-3 md:gap-5 xl:grid-cols-4";

export default async function HolidayPage() {
  await connection();
  const [products, picks, rates] = await Promise.all([getClosetProducts(), activeAffiliateItems(), listActiveShippingRates()]);
  if (isAfterChristmas(shopNow())) {
    return <AfterChristmasHoliday products={products} rates={rates} />;
  }
  return <ChristmasHoliday products={products} picks={picks} rates={rates} />;
}

function AfterChristmasHoliday({ products, rates }: { products: Product[]; rates: Awaited<ReturnType<typeof listActiveShippingRates>> }) {
  return (
    <div>
      <header className="mb-8">
        <p className="t-eyebrow mb-2">{AFTER_CHRISTMAS_KICKER}</p>
        <h1 className="t-h1">{AFTER_CHRISTMAS_TITLE}</h1>
        <p className="t-lead mt-3 max-w-2xl">{AFTER_CHRISTMAS_LEAD}</p>
        <ClosetShippingNote rates={rates} />
        <div className="my-5"><GiftCardPromo /></div>
        <div className="mt-5 flex flex-wrap gap-3">
          <Link href="/shop?tab=closet" className="btn btn-primary">Shop Closet Picks</Link>
          <Link href="/drop" className="btn btn-outline">Shop merch</Link>
          <Link href="/gift-cards" className="btn btn-outline">Buy a gift card</Link>
        </div>
      </header>

      <section aria-labelledby="after-christmas-closet-title" className="mb-12">
        <div className="mb-5">
          <h2 id="after-christmas-closet-title" className="t-h2">Closet Picks</h2>
          <p className="muted mt-1 text-sm">One-of-a-kind finds. Gift cards redeem here at checkout.</p>
        </div>
        {products.length ? (
          <ul className={grid} data-testid="after-christmas-closet-grid">
            {products.slice(0, 12).map((p, n) => (
              <li key={p.id}><ProductCard product={p} priority={n < 2} /></li>
            ))}
          </ul>
        ) : (
          <EmptyState
            icon="🧳"
            title="The closet is being restocked"
            body="New one-of-a-kind finds are photographed and listed here first. Merch and gift cards are still open."
            actions={[{ href: "/drop", label: "Shop merch" }, { href: "/gift-cards", label: "Buy a gift card" }]}
          />
        )}
        {products.length > 12 ? (
          <p className="mt-5"><Link href="/shop?tab=closet" className="underline">See every Closet Pick</Link></p>
        ) : null}
      </section>
    </div>
  );
}

function ChristmasHoliday({
  products, picks, rates,
}: {
  products: Product[];
  picks: AffiliateItem[];
  rates: Awaited<ReturnType<typeof listActiveShippingRates>>;
}) {
  const sections = GIFT_GUIDE_SECTIONS.map((s) => ({
    ...s,
    closet: inGiftSection(products, s.id),
    amazon: inGiftSection(picks, s.id),
  }));
  const total = sections.reduce((n, s) => n + s.closet.length + s.amazon.length, 0);
  const amazonAnywhere = sections.some((s) => s.amazon.length > 0);

  return (
    <div>
      <header className="mb-8">
        <p className="t-eyebrow mb-2">Holiday gift guide</p>
        <h1 className="t-h1">Gifts from the Closet and Amazon Picks</h1>
        <p className="t-lead mt-3 max-w-2xl">
          Under $10 Closet finds, white elephant ideas, and gifts for him and her, pulled from what is live now. Amazon prices and availability are on Amazon. Live long and prosper.
        </p>
        <ClosetShippingNote rates={rates} />
        <div className="my-5"><GiftCardPromo compact /></div>
        <ClosetBundleBanner />
        <BuyDirectNote />
        {amazonAnywhere ? (
          <p className="dim mt-3 text-sm" data-testid="amazon-disclosure" data-affiliate-disclosure>
            {AMAZON_ASSOCIATES_DISCLOSURE}
          </p>
        ) : null}
        <nav aria-label="Gift guide sections" className="mt-5 flex flex-wrap gap-2">
          {GIFT_GUIDE_SECTIONS.map((s) => (
            <a key={s.id} href={`#${s.id}`} className="btn btn-outline text-sm">
              {s.title}
            </a>
          ))}
        </nav>
        <p className="muted mt-3 text-sm">
          <Link href="/shop" className="underline">Browse the full Closet</Link>
          {" · "}
          <Link href="/shop?tab=amazon" className="underline">All Amazon Picks</Link>
        </p>
      </header>

      {total === 0 ? (
        <EmptyState
          icon="🎁"
          title="No matching gifts right now"
          body="Nothing live fits these gift sections at the moment. The full Closet and Amazon Picks are still open, and this page updates as listings change."
          actions={[{ href: "/shop", label: "Shop Closet Picks" }, { href: "/shop?tab=amazon", label: "Amazon Picks" }]}
        />
      ) : (
        sections.map((s) => (
          <GiftBand key={s.id} id={s.id} title={s.title} kicker={s.kicker} closet={s.closet} amazon={s.amazon} />
        ))
      )}
    </div>
  );
}

function GiftBand({
  id, title, kicker, closet, amazon,
}: {
  id: GiftSectionId;
  title: string;
  kicker: string;
  closet: Product[];
  amazon: AffiliateItem[];
}) {
  const count = closet.length + amazon.length;
  const empty = emptyCopy(id);
  return (
    <section aria-labelledby={`${id}-title`} id={id} className="mb-12 scroll-mt-24">
      <div className="mb-5">
        <h2 id={`${id}-title`} className="t-h2">{title}</h2>
        <p className="muted mt-1 text-sm">{kicker}</p>
        <p className="dim text-sm">{count} {count === 1 ? "item" : "items"}</p>
      </div>
      {id === "whiteElephant" ? (
        <p className="muted mb-5 max-w-2xl text-sm" data-testid="holiday-bundle-white-elephant">
          {BUNDLE_WHITE_ELEPHANT_LINE}{" "}
          <Link href={BUNDLE_PATH} className="underline">Build a bundle box</Link>
          <span className="hero-tech mt-2 block text-[11px] tracking-[0.2em] text-stone-500 uppercase">🖖 Live long and prosper.</span>
        </p>
      ) : null}
      {count === 0 ? (
        <p className="muted">{empty} <Link href="/shop" className="underline">Shop Closet Picks</Link></p>
      ) : (
        <ul className={grid} data-testid={`holiday-grid-${id}`}>
          {closet.map((p, n) => (
            <li key={`c-${p.id}`}><ProductCard product={p} priority={id === "under10" && n < 2} /></li>
          ))}
          {amazon.map((item) => (
            <li key={`a-${item.id}`}><AffiliateCard item={item} /></li>
          ))}
        </ul>
      )}
    </section>
  );
}

function emptyCopy(id: GiftSectionId): string {
  if (id === "under10") return "Nothing under $10 is live in the Closet right now. Check the other sections, or the full Closet.";
  if (id === "whiteElephant") return "No white-elephant matches are live right now. Check the other sections, or the full Closet.";
  if (id === "forHim") return "No ‘for him’ matches are live right now. Check the other sections, or the full Closet.";
  return "No ‘for her’ matches are live right now. Check the other sections, or the full Closet.";
}

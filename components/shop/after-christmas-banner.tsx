import Link from "next/link";
import {
  AFTER_CHRISTMAS_KICKER,
  AFTER_CHRISTMAS_LEAD,
  AFTER_CHRISTMAS_TITLE,
} from "@/lib/shop/after-christmas";

/** Homepage banner after Christmas: gift-card spend, Closet Picks, and merch. */
export function AfterChristmasBanner() {
  return (
    <section
      aria-labelledby="after-christmas-banner-title"
      data-testid="after-christmas-banner"
      className="panel relative overflow-hidden p-6 sm:p-8"
    >
      <p className="t-eyebrow">{AFTER_CHRISTMAS_KICKER}</p>
      <h2 id="after-christmas-banner-title" className="t-h2 mt-2 max-w-2xl">
        {AFTER_CHRISTMAS_TITLE}
      </h2>
      <p className="t-lead mt-3 max-w-2xl">{AFTER_CHRISTMAS_LEAD}</p>
      <div className="mt-6 flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center">
        <Link href="/shop?tab=closet" className="btn btn-primary">
          Shop Closet Picks
        </Link>
        <Link href="/drop" className="btn btn-outline">
          Shop merch
        </Link>
        <Link href="/gift-cards" className="btn btn-outline">
          Buy a gift card
        </Link>
      </div>
      <p className="hero-tech mt-6 text-[11px] tracking-[0.2em] text-stone-500 uppercase">🖖 Live long and prosper.</p>
    </section>
  );
}

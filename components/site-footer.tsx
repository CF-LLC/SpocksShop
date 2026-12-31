import Link from "next/link";
import { CopyrightYear } from "@/components/copyright-year";
import { AMAZON_ASSOCIATES_DISCLOSURE } from "@/lib/shop/sections";
import { LcarsBar } from "@/components/ui/lcars";
import { CF_LLC_SITES } from "@/lib/seo";
import { isAfterChristmas } from "@/lib/shop/after-christmas";
import { shopNow } from "@/lib/shop/now";

function exploreLinks(afterChristmas: boolean): [string, string][] {
  return [
    ["/drop", "Merch"],
    ["/gift-cards", "Gift cards"],
    ["/gifts", "Funny Gifts"],
    afterChristmas ? ["/gifts/valentines-and-galentines-gifts", "Valentine's & Galentine's gifts"] : ["/holiday", "Holiday Gifts"],
    ["/shop?tab=amazon", "Amazon Picks"],
    ["/shop?tab=closet", "Closet Picks"],
    ["/guides", "Guides"],
    ["https://blog.spockshop.com", "Blog"],
    ["/about", "About"],
    ["/contact", "Contact"],
    ["/privacy", "Privacy"],
  ];
}

function footerExplore(sellersEnabled: boolean, afterChristmas: boolean): [string, string][] {
  const links = exploreLinks(afterChristmas);
  return sellersEnabled ? [...links, ["/sell", "Sell in Closet Picks"]] : links;
}

export function SiteFooter({ sellersEnabled = false }: { sellersEnabled?: boolean }) {
  const afterChristmas = isAfterChristmas(shopNow());
  return (
    <footer className="mt-16 border-t border-[var(--line)] bg-[color-mix(in_srgb,var(--space-1)_85%,transparent)]">
      <div className="container-x py-10">
        <LcarsBar className="mb-8 max-w-xs" />
        <div className="grid gap-8 sm:grid-cols-3">
          <div>
            <p className="font-display text-lg font-bold">🖖 Spock&apos;s Resale Shop</p>
            <p className="muted mt-2 text-sm">Live long and prosper. Based in Bentonville, Arkansas.</p>
          </div>
          <nav aria-label="Footer">
            <p className="t-eyebrow mb-2">Explore</p>
            <ul className="grid gap-1 text-sm">
              {footerExplore(sellersEnabled, afterChristmas).map(([href, label]) => (
                <li key={href}><Link href={href} className="muted inline-flex min-h-[36px] items-center hover:text-[var(--text)]">{label}</Link></li>
              ))}
            </ul>
          </nav>
          <div className="text-sm">
            <p className="t-eyebrow mb-2">Good to know</p>
            <p className="muted">{AMAZON_ASSOCIATES_DISCLOSURE}</p>
          </div>
        </div>
        <nav aria-label="More from CF LLC" className="mt-8 border-t border-[var(--line)] pt-6">
          <p className="t-eyebrow mb-2">More from CF LLC</p>
          <ul className="flex flex-wrap gap-x-5 gap-y-1 text-sm">
            {CF_LLC_SITES.map((s) => (
              <li key={s.href}><a href={s.href} className="muted hover:text-[var(--text)]">{s.label}</a></li>
            ))}
          </ul>
        </nav>
        <p className="dim mt-8 text-xs">© <CopyrightYear /> Spock&apos;s Resale Shop</p>
      </div>
    </footer>
  );
}

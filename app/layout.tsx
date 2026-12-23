import type { Metadata, Viewport } from "next";
import { Inter, Space_Grotesk } from "next/font/google";
import "./globals.css";
import { Providers } from "@/components/providers";
import { hasAdminSession } from "@/lib/auth/session";
import { SiteHeader } from "@/components/site-header";
import { SiteFooter } from "@/components/site-footer";
import { BottomNav } from "@/components/bottom-nav";
import { CartDrawer } from "@/components/cart-drawer";
import { communitySellersEnabled } from "@/lib/features";
import { EventTracker } from "@/components/analytics";
import { SITE, jsonLdScript, siteJsonLd } from "@/lib/seo";
import { isAfterChristmas } from "@/lib/shop/after-christmas";
import { shopNow } from "@/lib/shop/now";
import { connection } from "next/server";

// Cloudflare Web Analytics (free, cookieless). Public site token, not a secret.
const CF_BEACON_TOKEN = "08ec89e094ba4f04b285654afdfe320c";

// Feature flags and Stripe keys are read at request time, not baked in at build.
export const dynamic = "force-dynamic";

const bodyFont = Inter({ variable: "--font-body", subsets: ["latin"] });
const displayFont = Space_Grotesk({ variable: "--font-display", subsets: ["latin"] });

const DESCRIPTION = "Spock's Resale Shop: Closet Picks (one-of-a-kind secondhand finds from Bentonville, Arkansas) and Amazon Picks we recommend.";

export const metadata: Metadata = {
  metadataBase: new URL("https://spockshop.com"),
  title: { default: "Spock's Resale Shop", template: "%s | Spock's Resale Shop" },
  description: DESCRIPTION,
  openGraph: { title: "Spock's Resale Shop", description: DESCRIPTION, siteName: "Spock's Resale Shop", type: "website", locale: "en_US", url: SITE },
  twitter: { card: "summary_large_image", title: "Spock's Resale Shop", description: DESCRIPTION },
};

export const viewport: Viewport = { themeColor: "#04060d", width: "device-width", initialScale: 1, viewportFit: "cover" };

export default async function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  await connection();
  const isAdmin = await hasAdminSession();
  const sellersEnabled = communitySellersEnabled();
  const afterChristmas = isAfterChristmas(shopNow());
  return (
    <html lang="en" className={`${bodyFont.variable} ${displayFont.variable} antialiased`}>
      <body className="min-h-dvh">
        <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLdScript(siteJsonLd()) }} />
        <div className="space-backdrop" aria-hidden />
        <Providers>
          <a href="#main-content" className="sr-only-focusable fixed left-4 top-3 z-50 rounded-full bg-[var(--gold)] px-4 py-2 font-semibold text-[var(--on-gold)]">Skip to content</a>
          <div className="has-bottom-nav flex min-h-dvh flex-col">
            <SiteHeader isAdmin={isAdmin} sellersEnabled={sellersEnabled} afterChristmas={afterChristmas} />
            <main id="main-content" className="container-x flex-1 py-6 md:py-10">{children}</main>
            <SiteFooter sellersEnabled={sellersEnabled} />
          </div>
          <BottomNav sellersEnabled={sellersEnabled} isAdmin={isAdmin} afterChristmas={afterChristmas} />
          <CartDrawer />
          {isAdmin ? null : <EventTracker />}
        </Providers>
        {isAdmin ? null : (
          <script defer src="https://static.cloudflareinsights.com/beacon.min.js" data-cf-beacon={JSON.stringify({ token: CF_BEACON_TOKEN })} />
        )}
      </body>
    </html>
  );
}

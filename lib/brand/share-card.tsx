import { ImageResponse } from "next/og";
import { iconDataUri } from "@/lib/brand/icon";
import { SITE_NAME } from "@/lib/seo";

export const SHARE_CARD_SIZE = { width: 1200, height: 630 } as const;
export const SHARE_CARD_CONTENT_TYPE = "image/png";

export type ShareCardId = "home" | "shop" | "holiday" | "gift-cards";

export type ShareCardCopy = {
  kicker: string;
  title: string;
  subtitle: string;
  alt: string;
};

/** Share-card copy for the four storefront pages that need their own preview image. */
export const SHARE_CARDS: Record<ShareCardId, ShareCardCopy> = {
  home: {
    kicker: "Field catalog",
    title: "The universe is full of finds",
    subtitle: "Closet Picks and Amazon Picks from Bentonville, Arkansas",
    alt: "Spock's Resale Shop — the universe is full of finds",
  },
  shop: {
    kicker: "Closet Picks",
    title: "One-of-a-kind secondhand finds",
    subtitle: "Filter by category, size, and price. When it's gone, it's gone.",
    alt: "Shop Closet Picks at Spock's Resale Shop",
  },
  holiday: {
    kicker: "Holiday gift guide",
    title: "Gifts from the Closet and Amazon Picks",
    subtitle: "Under $10 finds, white elephant ideas, and gifts for him and her",
    alt: "Holiday gift guide from Spock's Resale Shop",
  },
  "gift-cards": {
    kicker: "No shipping",
    title: "Digital gift cards",
    subtitle: "$10, $25, or $50, emailed after payment",
    alt: "Digital gift cards from Spock's Resale Shop",
  },
};

const GOLD = "#f5b942";
const GOLD_LIGHT = "#ffcb6b";
const TEXT = "#eef1f8";
const MUTED = "#b4bdd4";
const DIM = "#8f9abb";
const SPACE = "#04060d";

function titleSize(title: string): number {
  if (title.length > 78) return 40;
  if (title.length > 52) return 50;
  return 64;
}

/** 1200×630 Open Graph / Twitter card in the shop's deep-space look, using the brand salute mark. */
export function renderShareCard(id: ShareCardId) {
  return renderShareCardCopy(SHARE_CARDS[id]);
}

/** Same branded card with custom copy (blog posts, after-Christmas holiday). */
export function renderShareCardCopy(card: ShareCardCopy) {
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          background: SPACE,
          backgroundImage:
            "radial-gradient(ellipse 55% 40% at 88% 0%, rgba(201,179,255,0.22), transparent 70%), radial-gradient(ellipse 50% 45% at 0% 40%, rgba(245,185,66,0.14), transparent 70%), radial-gradient(ellipse 70% 50% at 50% 110%, rgba(80,120,255,0.18), transparent 70%)",
          color: TEXT,
          padding: "56px 64px",
          position: "relative",
        }}
      >
        <div
          style={{
            position: "absolute",
            top: 0,
            left: 0,
            right: 0,
            height: 8,
            background: GOLD,
            display: "flex",
          }}
        />
        <div style={{ display: "flex", alignItems: "center", gap: 20 }}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={iconDataUri()} width={88} height={88} alt="" />
          <div style={{ display: "flex", flexDirection: "column" }}>
            <div style={{ display: "flex", fontSize: 28, fontWeight: 700, letterSpacing: -0.4 }}>{SITE_NAME}</div>
            <div style={{ display: "flex", marginTop: 4, fontSize: 18, letterSpacing: 3, textTransform: "uppercase", color: DIM }}>
              Bentonville, Arkansas
            </div>
          </div>
        </div>

        <div style={{ display: "flex", flexDirection: "column", maxWidth: 980 }}>
          <div style={{ display: "flex", fontSize: 22, letterSpacing: 4, textTransform: "uppercase", color: GOLD }}>{card.kicker}</div>
          <div style={{ display: "flex", marginTop: 14, fontSize: titleSize(card.title), fontWeight: 700, lineHeight: 1.05, letterSpacing: -1.4, color: GOLD_LIGHT }}>
            {card.title}
          </div>
          <div style={{ display: "flex", marginTop: 18, fontSize: 28, lineHeight: 1.35, color: MUTED }}>{card.subtitle}</div>
        </div>

        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
          <div style={{ display: "flex", fontSize: 20, letterSpacing: 2, textTransform: "uppercase", color: DIM }}>spockshop.com</div>
          <div style={{ display: "flex", fontSize: 20, letterSpacing: 2, textTransform: "uppercase", color: DIM }}>Live long and prosper</div>
        </div>
      </div>
    ),
    { ...SHARE_CARD_SIZE },
  );
}

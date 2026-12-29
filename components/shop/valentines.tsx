import Link from "next/link";
import { AFTER_CHRISTMAS_START } from "@/lib/shop/after-christmas";
import styles from "./valentines.module.css";

const GUIDE = "/gifts/valentines-and-galentines-gifts";
// Midnight after February 14, 2027, in America/Chicago.
const VALENTINES_END = new Date("2027-02-15T06:00:00.000Z");

export function isValentinesSeason(now: Date): boolean {
  return now.getTime() >= AFTER_CHRISTMAS_START.getTime() && now.getTime() < VALENTINES_END.getTime();
}

function OrbitArt() {
  return (
    <svg viewBox="0 0 320 240" fill="none" aria-hidden="true" focusable="false" className={styles.art}>
      <defs>
        <radialGradient id="valentines-planet" cx="32%" cy="28%" r="75%">
          <stop offset="0" stopColor="#ffd6df" />
          <stop offset=".38" stopColor="#f49bb8" />
          <stop offset="1" stopColor="#9256b5" />
        </radialGradient>
        <radialGradient id="valentines-moon" cx="30%" cy="30%" r="70%">
          <stop offset="0" stopColor="#ffe6ae" />
          <stop offset="1" stopColor="#e99d75" />
        </radialGradient>
      </defs>
      <circle cx="160" cy="120" r="104" stroke="#c9b3ff" strokeOpacity=".16" strokeDasharray="3 7" />
      <g transform="rotate(-23 160 120)">
        <ellipse cx="160" cy="120" rx="148" ry="55" stroke="#e9cfff" strokeOpacity=".45" strokeWidth="1.5" />
      </g>
      <circle cx="160" cy="119" r="72" fill="url(#valentines-planet)" />
      <path d="M160 153c-8-7-33-23-33-42 0-19 23-24 33-9 10-15 33-10 33 9 0 19-25 35-33 42Z" fill="#fff2f5" />
      <g transform="rotate(-23 160 120)">
        <path d="M12 120c0 31 66 55 148 55s148-24 148-55" stroke="#f5d9ff" strokeOpacity=".8" strokeWidth="2" />
      </g>
      <circle cx="271" cy="60" r="18" fill="url(#valentines-moon)" />
      <circle cx="48" cy="174" r="9" fill="#c9b3ff" />
      <path d="M65 45l4 12 12 4-12 4-4 12-4-12-12-4 12-4 4-12Zm187 143 3 8 8 3-8 3-3 8-3-8-8-3 8-3 3-8Z" fill="#ffe0b0" />
      <circle cx="116" cy="22" r="2" fill="#fff2f5" />
      <circle cx="295" cy="137" r="2" fill="#fff2f5" />
      <circle cx="25" cy="108" r="1.5" fill="#c9b3ff" />
      <circle cx="130" cy="218" r="1.5" fill="#c9b3ff" />
    </svg>
  );
}

export function ValentinesBanner() {
  return (
    <section aria-labelledby="valentines-banner-title" data-testid="valentines-banner" className={styles.banner}>
      <div className={styles.top}>
        <div className={styles.copy}>
          <p className={styles.kicker}>Valentine&apos;s Day · February 14</p>
          <h2 id="valentines-banner-title" className={styles.title}>
            Gifts for your Valentine <span>and your Galentines.</span>
          </h2>
          <p className={styles.lead}>
            Find funny illustrated gifts in our Valentine&apos;s and Galentine&apos;s gift guide. Every piece is printed
            to order, so order ahead to allow time for printing and shipping.
          </p>
          <Link href={GUIDE} className={"btn btn-primary " + styles.cta}>
            Explore the Valentine&apos;s gift guide <span aria-hidden="true">→</span>
          </Link>
        </div>
        <div className={styles.artWrap}><OrbitArt /></div>
      </div>
      <p className={styles.secondary}>
        Got a gift card? Redeem it at checkout on Closet Picks and merch, or{" "}
        <Link href="/gift-cards">give a gift card</Link>.
      </p>
      <p className={"hero-tech " + styles.tagline}>🖖 Live long and prosper.</p>
    </section>
  );
}

export function ValentinesCard() {
  return (
    <section aria-labelledby="valentines-card-title" data-testid="valentines-card" className={styles.card}>
      <div className={styles.calendar} aria-hidden="true">
        <span>FEB</span>
        <strong>14</strong>
        <small>2027</small>
      </div>
      <div className={styles.cardCopy}>
        <p className={styles.kicker}>Gift guide</p>
        <h2 id="valentines-card-title" className="t-h2 mt-2">For partners, best friends, and the whole crew</h2>
        <p className="mt-3 text-[var(--text-muted)]">
          Skip the ordinary roses. Browse illustrated tees, hoodies, and mugs for Valentine&apos;s and Galentine&apos;s Day.
        </p>
      </div>
      <Link href={GUIDE} className={"btn btn-outline " + styles.cardLink}>
        Read the Valentine&apos;s &amp; Galentine&apos;s guide <span aria-hidden="true">→</span>
      </Link>
    </section>
  );
}

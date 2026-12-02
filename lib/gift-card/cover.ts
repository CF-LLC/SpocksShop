import { z } from "zod";
import { SESSION_TTL_MINUTES } from "@/lib/checkout/core";
import { normalizeEmail } from "@/lib/drop/signup";
import { US_SHIP_STATES } from "./states";

export { US_SHIP_STATES } from "./states";

const STATE = new Set<string>(US_SHIP_STATES);

export type ShipTo = {
  email: string;
  name: string;
  line1: string;
  line2: string | null;
  city: string;
  state: string;
  postalCode: string;
  country: "US";
};

const shipToSchema = z.object({
  email: z.string().trim().max(254),
  name: z.string().trim().min(1, "Enter the recipient name.").max(100),
  line1: z.string().trim().min(1, "Enter a street address.").max(150),
  line2: z.string().trim().max(150).optional().or(z.literal("")),
  city: z.string().trim().min(1, "Enter a city.").max(80),
  state: z.string().trim().toUpperCase(),
  postalCode: z.string().trim(),
  country: z.string().trim().toUpperCase().optional().or(z.literal("")),
});

export function parseShipTo(input: unknown): { ok: true; address: ShipTo } | { ok: false; error: string } {
  const parsed = shipToSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message ?? "Enter a complete US shipping address." };
  const email = normalizeEmail(parsed.data.email);
  if (!email) return { ok: false, error: "Enter a valid email address." };
  if (!STATE.has(parsed.data.state)) return { ok: false, error: "Enter a 2-letter US state code." };
  if (!/^\d{5}(-\d{4})?$/.test(parsed.data.postalCode)) return { ok: false, error: "Enter a 5-digit ZIP code." };
  const country = parsed.data.country?.trim().toUpperCase() || "US";
  if (country !== "US" && country !== "USA") return { ok: false, error: "Gift cards ship inside the US only." };
  return {
    ok: true,
    address: {
      email,
      name: parsed.data.name,
      line1: parsed.data.line1,
      line2: parsed.data.line2?.trim() ? parsed.data.line2.trim() : null,
      city: parsed.data.city,
      state: parsed.data.state,
      postalCode: parsed.data.postalCode,
      country: "US",
    },
  };
}

export type CoverOrder = {
  status: string;
  totalCents: number;
  giftCardCents: number;
  giftCardHoldRef: string | null;
  shippingAddressId: string | null;
  customerEmail: string | null;
  requiresApproval: boolean;
  createdAt: Date;
  /** True when a Stripe payment row already exists (partial gift card still on Checkout). */
  hasPayment?: boolean;
};

export function giftCardCoverDeadline(createdAt: Date): Date {
  return new Date(createdAt.getTime() + SESSION_TTL_MINUTES * 60_000);
}

/** Full-balance Closet orders have no Stripe session. Release them on the same 30-minute clock, and only when no card payment was started. */
export function shouldReleaseUnaddressedCover(order: CoverOrder, now: Date): boolean {
  return (
    order.status === "pending" &&
    Boolean(order.giftCardHoldRef) &&
    order.giftCardCents > 0 &&
    order.giftCardCents >= order.totalCents &&
    !order.shippingAddressId &&
    !order.hasPayment &&
    now.getTime() >= giftCardCoverDeadline(order.createdAt).getTime()
  );
}

/** A shipped Closet order paid entirely by gift card is not ready until the address and email are stored. */
export function orderReadyForGiftCardSale(order: Pick<CoverOrder, "shippingAddressId" | "customerEmail" | "giftCardHoldRef" | "giftCardCents" | "totalCents">): boolean {
  return Boolean(order.shippingAddressId && order.customerEmail && order.giftCardHoldRef && order.giftCardCents > 0 && order.giftCardCents >= order.totalCents);
}

export type HoldPath = { kind: "address" } | { kind: "stripe"; cents: number } | { kind: "none" };

/** Partial balances still open Stripe Checkout. A full cover never does: Stripe payment mode cannot total $0. */
export function checkoutPathAfterHold(held: { coversAll: boolean; appliedCents: number }): HoldPath {
  if (held.appliedCents <= 0) return { kind: "none" };
  if (held.coversAll) return { kind: "address" };
  return { kind: "stripe", cents: held.appliedCents };
}

export type CoverPlan =
  | { type: "already" }
  | { type: "closed" }
  | { type: "not_cover" }
  | { type: "expired" }
  | { type: "invalid"; error: string }
  | { type: "pay"; address: ShipTo }
  | { type: "await"; address: ShipTo };

const OPEN = new Set(["paid", "paid_review", "awaiting_approval"]);

export function planGiftCardCover(input: { order: CoverOrder; address: unknown; now: Date }): CoverPlan {
  const { order } = input;
  if (OPEN.has(order.status)) return { type: "already" };
  if (order.status !== "pending") return { type: "closed" };
  if (!order.giftCardHoldRef || order.giftCardCents <= 0 || order.giftCardCents < order.totalCents) return { type: "not_cover" };
  if (shouldReleaseUnaddressedCover({ ...order, hasPayment: order.hasPayment ?? false }, input.now)) return { type: "expired" };
  const parsed = parseShipTo(input.address);
  if (!parsed.ok) return { type: "invalid", error: parsed.error };
  return order.requiresApproval ? { type: "await", address: parsed.address } : { type: "pay", address: parsed.address };
}

export type CoverEffects = {
  release(): Promise<void>;
  save(address: ShipTo): Promise<void>;
  /** Captures the gift card and marks the order paid. Must refuse when the address is not saved. */
  markPaid(): Promise<"paid" | "not_paid">;
  /** Moves the order to Cooper. Must not capture the gift card. */
  markAwaiting(): Promise<"awaiting" | "not_awaiting">;
};

export type CoverOutcome = {
  ok: boolean;
  captured: boolean;
  released: boolean;
  status: string;
  error?: string;
};

/**
 * Full gift-card Closet checkout. Invalid or missing addresses do not capture the hold or change the order.
 * A valid address is saved first. Only then is the order paid, or sent to Cooper for approval.
 */
export async function applyCoverPlan(order: CoverOrder, address: unknown, now: Date, effects: CoverEffects): Promise<CoverOutcome> {
  const plan = planGiftCardCover({ order, address, now });
  if (plan.type === "expired") {
    await effects.release();
    return { ok: false, captured: false, released: true, status: "canceled", error: "This checkout expired. Your gift card was not charged." };
  }
  if (plan.type === "invalid") return { ok: false, captured: false, released: false, status: order.status, error: plan.error };
  if (plan.type === "not_cover") return { ok: false, captured: false, released: false, status: order.status, error: "This order still needs Stripe Checkout for the remaining balance." };
  if (plan.type === "closed") return { ok: false, captured: false, released: false, status: order.status, error: "This checkout is no longer open." };
  if (plan.type === "already") return { ok: true, captured: false, released: false, status: order.status };
  await effects.save(plan.address);
  if (plan.type === "await") {
    const result = await effects.markAwaiting();
    return result === "awaiting"
      ? { ok: true, captured: false, released: false, status: "awaiting_approval" }
      : { ok: false, captured: false, released: false, status: order.status, error: "We couldn't hold this order for review." };
  }
  const result = await effects.markPaid();
  return result === "paid"
    ? { ok: true, captured: true, released: false, status: "paid" }
    : { ok: false, captured: false, released: false, status: order.status, error: "We couldn't finish this order. Your gift card was not charged." };
}

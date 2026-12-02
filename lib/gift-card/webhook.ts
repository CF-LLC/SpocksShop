import type Stripe from "stripe";
import type { Mailer } from "@/lib/mail";
import { giftCardCodeKey } from "./code";
import { issueGiftCard, type GiftCardRepo, type IssueResult } from "./repo";

const GIFT_EVENTS = new Set([
  "checkout.session.completed",
  "checkout.session.async_payment_succeeded",
  "checkout.session.async_payment_failed",
  "checkout.session.expired",
]);

export function classifyGiftEvent(event: Stripe.Event): "purchase" | "hold" | null {
  if (!GIFT_EVENTS.has(event.type)) return null;
  const session = event.data.object as Stripe.Checkout.Session;
  if (session.metadata?.kind === "gift_card") return "purchase";
  if (session.metadata?.gift_card_hold_ref) return "hold";
  return null;
}

function sessionOf(event: Stripe.Event): Stripe.Checkout.Session {
  return event.data.object as Stripe.Checkout.Session;
}

/**
 * Issue or close a gift card purchase from a verified webhook event.
 * Paid sessions credit the ledger once. The browser success page never calls this.
 * Email failure throws so Stripe retries; the session id unique key blocks a second code.
 */
export async function handleGiftCardPurchase(repo: GiftCardRepo, mailer: Mailer, event: Stripe.Event, env: Record<string, string | undefined> = process.env): Promise<IssueResult | "closed" | "missing_purchase"> {
  const session = sessionOf(event);
  const purchaseId = session.metadata?.purchase_id;
  if (!purchaseId) return "missing_purchase";
  if (event.type === "checkout.session.expired" || event.type === "checkout.session.async_payment_failed") {
    await repo.markPurchase(purchaseId, event.type === "checkout.session.expired" ? "expired" : "failed");
    return "closed";
  }
  const paid = event.type === "checkout.session.async_payment_succeeded" || session.payment_status === "paid";
  if (!paid) return "unpaid";
  const purchase = await repo.getPurchase(purchaseId);
  if (!purchase) return "missing_purchase";
  const key = giftCardCodeKey(env);
  return issueGiftCard(repo, mailer, key, {
    sessionId: session.id,
    paymentStatus: "paid",
    amountSubtotal: session.amount_subtotal ?? null,
    customerEmail: session.customer_details?.email?.trim().toLowerCase() ?? null,
    purchase,
  });
}

/** Capture a redemption hold once Checkout is paid. Release it if the session dies. Approval orders stay pending until Cooper decides. */
export async function settleGiftCardHold(repo: GiftCardRepo, event: Stripe.Event): Promise<void> {
  const session = sessionOf(event);
  const reference = session.metadata?.gift_card_hold_ref;
  if (!reference) return;
  if (session.metadata?.requires_approval === "true" && event.type !== "checkout.session.expired" && event.type !== "checkout.session.async_payment_failed") return;
  if (event.type === "checkout.session.expired" || event.type === "checkout.session.async_payment_failed") {
    await repo.release(reference);
    return;
  }
  const paid = event.type === "checkout.session.async_payment_succeeded" || session.payment_status === "paid";
  if (paid) await repo.capture(reference);
}

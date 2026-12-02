import { eq, sql } from "drizzle-orm";
import { addresses, customers, orders, payments } from "@/lib/db/schema";
import type { Database } from "@/lib/checkout/db";
import { releaseOrder, markPaidByGiftCard } from "@/lib/checkout/fulfill";
import { mailOwnerNewOrder } from "@/lib/approval/core";
import { markAwaitingGiftCard, orderSummary } from "@/lib/approval/service";
import { getMailer, ownerEmail, sendSafe } from "@/lib/mail";
import { applyCoverPlan, shouldReleaseUnaddressedCover, type CoverOrder } from "./cover";

const ORDER_NUMBER = /^SPK-\d{8}-[0-9A-F]{6}$/;

export function isOrderNumber(value: string): boolean {
  return ORDER_NUMBER.test(value);
}

async function loadCoverOrder(db: Database, orderNumber: string): Promise<(CoverOrder & { id: string; orderNumber: string }) | null> {
  if (!isOrderNumber(orderNumber)) return null;
  const [order] = await db.select().from(orders).where(eq(orders.orderNumber, orderNumber));
  if (!order) return null;
  const [payment] = await db.select({ id: payments.id }).from(payments).where(eq(payments.orderId, order.id)).limit(1);
  return {
    id: order.id,
    orderNumber: order.orderNumber,
    status: order.status,
    totalCents: order.totalCents,
    giftCardCents: order.giftCardCents,
    giftCardHoldRef: order.giftCardHoldRef,
    shippingAddressId: order.shippingAddressId,
    customerEmail: order.customerEmail,
    requiresApproval: order.requiresApproval,
    createdAt: order.createdAt,
    hasPayment: Boolean(payment),
  };
}

/**
 * Save a US ship-to on a full gift-card Closet order, then pay it or hand it to Cooper.
 * The browser success page does not call this. A bad address leaves the hold untouched.
 */
export async function finalizeGiftCardCover(db: Database, input: { orderNumber: string; address: unknown; origin: string; now?: Date; env?: Record<string, string | undefined> }) {
  const order = await loadCoverOrder(db, input.orderNumber);
  if (!order) return { ok: false as const, captured: false, released: false, status: "missing", error: "We couldn't find that checkout." };
  const now = input.now ?? new Date();
  const outcome = await applyCoverPlan(order, input.address, now, {
    release: async () => {
      await releaseOrder(db, order.id, "expired");
    },
    save: async (address) => {
      await db.transaction(async (tx) => {
        const [customer] = await tx
          .insert(customers)
          .values({ email: address.email, name: address.name })
          .onConflictDoUpdate({ target: customers.email, set: { name: sql`coalesce(${customers.name}, excluded.name)`, updatedAt: new Date() } })
          .returning({ id: customers.id });
        const [saved] = await tx
          .insert(addresses)
          .values({
            customerId: customer.id,
            kind: "shipping",
            name: address.name,
            line1: address.line1,
            line2: address.line2,
            city: address.city,
            state: address.state,
            postalCode: address.postalCode,
            country: "US",
          })
          .returning({ id: addresses.id });
        await tx
          .update(orders)
          .set({ customerId: customer.id, customerEmail: address.email, shippingAddressId: saved.id, updatedAt: new Date() })
          .where(eq(orders.id, order.id));
      });
    },
    markPaid: async () => {
      const result = await markPaidByGiftCard(db, order.id);
      return result === "updated" || result === "duplicate" ? "paid" : "not_paid";
    },
    markAwaiting: async () => {
      const result = await markAwaitingGiftCard(db, order.id, now);
      if (result === "updated") {
        const summary = await orderSummary(db, order.id);
        const owner = ownerEmail(input.env);
        if (summary && owner) await sendSafe(getMailer(input.env), mailOwnerNewOrder(owner, summary, input.origin));
      }
      return result === "updated" || result === "duplicate" ? "awaiting" : "not_awaiting";
    },
  });
  return { ...outcome, orderNumber: order.orderNumber };
}

/** Releases an already-expired hold. Does not save an address or mark the order paid. */
export async function giftCardCoverPageState(db: Database, orderNumber: string, now = new Date()): Promise<"open" | "done" | "expired" | "missing"> {
  const order = await loadCoverOrder(db, orderNumber);
  if (!order) return "missing";
  if (order.status === "paid" || order.status === "paid_review" || order.status === "awaiting_approval") return "done";
  if (order.status !== "pending" || !order.giftCardHoldRef || order.giftCardCents < order.totalCents) return "missing";
  if (shouldReleaseUnaddressedCover(order, now)) {
    await releaseOrder(db, order.id, "expired");
    return "expired";
  }
  return "open";
}

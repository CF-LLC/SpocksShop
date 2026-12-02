import { and, asc, eq, gt, inArray, isNotNull, isNull, lt, notExists, sql } from "drizzle-orm";
import type Stripe from "stripe";
import { inventory, orderItems, orders, payments, photos, products, sellers, shippingRates } from "@/lib/db/schema";
import { communitySellersEnabled } from "@/lib/features";
import { mediaUrl } from "@/lib/media";
import { quoteShipping } from "@/lib/commerce/shipping";
import { buildSessionParams, CheckoutError, mergeLines, newOrderNumber, SESSION_TTL_MINUTES, STALE_PENDING_MINUTES, taxSettings, type CheckoutInput, type PricedLine } from "./core";
import type { Database } from "./db";
import { releaseOrder } from "./fulfill";
import { needsApproval } from "@/lib/approval/core";
import { holdGiftCard } from "@/lib/gift-card/db";
import { checkoutPathAfterHold } from "@/lib/gift-card/cover";
import { cartSeller, sellerCanSell, transferGroupFor } from "@/lib/marketplace/core";

type Env = Record<string, string | undefined>;

/** Release stock held by pending orders whose Checkout Session can no longer be paid (missed expiry webhook). */
export async function releaseStalePending(database: Database, now = new Date()) {
  const cutoff = new Date(now.getTime() - STALE_PENDING_MINUTES * 60_000);
  const stale = await database
    .select({ id: orders.id })
    .from(orders)
    .where(and(eq(orders.status, "pending"), eq(orders.salesChannel, "website"), lt(orders.createdAt, cutoff)))
    .limit(50);
  // Full gift-card covers never open Stripe, so they have no expiry webhook. Release them after the same 30 minutes.
  const coverCutoff = new Date(now.getTime() - SESSION_TTL_MINUTES * 60_000);
  const unaddressed = await database
    .select({ id: orders.id })
    .from(orders)
    .where(and(
      eq(orders.status, "pending"),
      eq(orders.salesChannel, "website"),
      isNotNull(orders.giftCardHoldRef),
      isNull(orders.shippingAddressId),
      gt(orders.giftCardCents, 0),
      sql`${orders.giftCardCents} >= ${orders.totalCents}`,
      lt(orders.createdAt, coverCutoff),
      notExists(database.select({ id: payments.id }).from(payments).where(eq(payments.orderId, orders.id))),
    ))
    .limit(50);
  const ids = new Set([...stale, ...unaddressed].map((o) => o.id));
  for (const id of ids) await releaseOrder(database, id, "expired");
  return ids.size;
}

/** Lock stock, price the cart from the database and create a pending order holding a reservation. */
export async function reserveOrder(database: Database, input: CheckoutInput, env: Env = process.env) {
  const lines = mergeLines(input.items);
  const ids = lines.map((l) => l.productId);
  return database.transaction(async (tx) => {
    // Lock in id order so concurrent checkouts can't deadlock.
    const stock = await tx.select().from(inventory).where(inArray(inventory.productId, ids)).orderBy(asc(inventory.productId)).for("update");
    const rows = await tx
      .select({ p: products, sellerStatus: sellers.status, sellerTransfers: sellers.transfersActive, sellerAccount: sellers.stripeAccountId })
      .from(products)
      .leftJoin(sellers, eq(sellers.id, products.sellerId))
      .where(inArray(products.id, ids));
    const pics = await tx.select().from(photos).where(inArray(photos.productId, ids)).orderBy(asc(photos.sortOrder));

    const priced: PricedLine[] = [];
    let weight = 0;
    for (const line of lines) {
      const row = rows.find((r) => r.p.id === line.productId);
      const inv = stock.find((s) => s.productId === line.productId);
      if (!row || !inv || row.p.status !== "listed" || row.p.source === "affiliate") throw new CheckoutError("An item in your cart is no longer available.", 409);
      const sellerReady = sellerCanSell(row.sellerStatus ? { status: row.sellerStatus, transfersActive: Boolean(row.sellerTransfers), stripeAccountId: row.sellerAccount } : null);
      if (row.p.source === "community" && (!communitySellersEnabled(env) || !sellerReady)) {
        throw new CheckoutError(`"${row.p.title}" is a seller-listed Closet Picks item. Checkout for those isn't open yet.`, 409);
      }
      if (inv.quantityOnHand - inv.quantityReserved < line.quantity) throw new CheckoutError(`"${row.p.title}" just sold out or is in someone else's checkout.`, 409);
      if (!(row.p.priceCents > 0)) throw new CheckoutError(`"${row.p.title}" has no price yet.`, 409);
      const pic = pics.find((ph) => ph.productId === row.p.id);
      const stored = Array.isArray(row.p.images) ? (row.p.images as { src?: string }[])[0]?.src ?? null : null;
      priced.push({ productId: row.p.id, title: row.p.title, sku: row.p.sku, unitPriceCents: row.p.priceCents, quantity: line.quantity, image: pic ? mediaUrl(pic.storagePath) : stored, requiresApproval: row.p.requiresApproval });
      weight += (row.p.weightLb ? Number(row.p.weightLb) : 0) * line.quantity;
    }

    // One seller per order (or shop-only): one ship-from, one label, one Transfer.
    const owner = cartSeller(lines.map((l) => { const r = rows.find((x) => x.p.id === l.productId)!; return { source: r.p.source, sellerId: r.p.sellerId }; }));
    if (!owner.ok) throw new CheckoutError("Closet Picks items from different sellers (or with shop items) need separate checkouts. Please check out one seller at a time.", 409);

    const rates = await tx.select().from(shippingRates);
    const quote = quoteShipping({ method: input.method, weightLb: Math.round(weight * 100) / 100, rates });
    if (!quote.ok) {
      throw new CheckoutError("We can't quote shipping for this cart yet. Please contact us and we'll sort it out.", 409);
    }

    const subtotal = priced.reduce((s, l) => s + l.unitPriceCents * l.quantity, 0);
    const [order] = await tx
      .insert(orders)
      .values({
        orderNumber: newOrderNumber(),
        salesChannel: "website",
        status: "pending",
        requiresApproval: needsApproval(priced),
        fulfillmentMethod: input.method,
        sellerId: owner.sellerId,
        subtotalCents: subtotal,
        shippingCents: quote.amountCents,
        taxCents: 0,
        totalCents: subtotal + quote.amountCents,
        taxSnapshot: taxSettings(env).enabled
          ? { collected: true, provider: "stripe_tax", reason: "Computed by Stripe Tax at checkout; final amount recorded when paid." }
          : { collected: false, reason: "Tax collection is off until the Arkansas rate is verified with DFA." },
      })
      .returning();
    await tx.insert(orderItems).values(
      priced.map((l) => ({ orderId: order.id, productId: l.productId, titleSnapshot: l.title, skuSnapshot: l.sku, unitPriceCents: l.unitPriceCents, quantity: l.quantity })),
    );
    for (const l of priced) {
      await tx
        .update(inventory)
        .set({ quantityReserved: sql`${inventory.quantityReserved} + ${l.quantity}`, updatedAt: new Date() })
        .where(eq(inventory.productId, l.productId));
    }
    return { order, sellerId: owner.sellerId, lines: priced, shipping: { amountCents: quote.amountCents, name: `Shipping (${quote.rateName})` } };
  });
}

const GIFT_INVALID = "That gift card code isn't valid.";
const GIFT_EMPTY = "That gift card has no balance left.";
const GIFT_SELLER = "Gift cards work on SpockShop Closet Picks and merch. Seller listings check out on their own, without a gift card.";

/** Full checkout: reserve, create the Stripe session, record the payment row. Releases the hold if Stripe fails. */
export async function createCheckout(deps: { db: Database; stripe: Stripe; origin: string; env?: Env }, input: CheckoutInput) {
  await releaseStalePending(deps.db).catch((e) => console.error("stale release failed", e));
  const reserved = await reserveOrder(deps.db, input, deps.env);
  const { order } = reserved;
  const tax = taxSettings(deps.env);
  let giftCard: { couponId: string; holdRef: string; cents: number } | undefined;
  try {
    const code = input.giftCardCode?.trim();
    if (code) {
      if (reserved.sellerId) throw new CheckoutError(GIFT_SELLER, 400);
      const holdRef = `closet:${order.id}`;
      const held = await holdGiftCard(deps.db, { rawCode: code, orderCents: order.totalCents, reference: holdRef, taxEnabled: tax.enabled });
      if (!held.ok) throw new CheckoutError(held.error === "not_found" ? GIFT_INVALID : GIFT_EMPTY, 400);
      await deps.db.update(orders).set({ giftCardCents: held.appliedCents, giftCardHoldRef: holdRef, updatedAt: new Date() }).where(eq(orders.id, order.id));
      const path = checkoutPathAfterHold(held);
      if (path.kind === "address") {
        // Stock and the gift card stay held. The address step saves a US ship-to before any capture.
        return { url: `${deps.origin}/checkout/address?order=${encodeURIComponent(order.orderNumber)}`, orderNumber: order.orderNumber, sessionId: `giftcard:${order.id}` };
      }
      if (path.kind !== "stripe") throw new CheckoutError(GIFT_EMPTY, 400);
      const coupon = await deps.stripe.coupons.create(
        { amount_off: path.cents, currency: "usd", duration: "once", max_redemptions: 1, name: "SpockShop gift card", metadata: { hold_ref: holdRef } },
        { idempotencyKey: `gift-coupon-${holdRef}` },
      );
      giftCard = { couponId: coupon.id, holdRef, cents: path.cents };
    }
  } catch (error) {
    await releaseOrder(deps.db, order.id, "failed");
    if (error instanceof CheckoutError) throw error;
    console.error("gift card hold failed", { order: order.orderNumber, type: (error as { type?: string }).type });
    throw new CheckoutError("We couldn't apply that gift card. Nothing was charged; please try again.", 502);
  }
  let session: Stripe.Checkout.Session;
  try {
    session = await deps.stripe.checkout.sessions.create(
      buildSessionParams({ orderId: order.id, orderNumber: order.orderNumber, lines: reserved.lines, method: input.method, shipping: reserved.shipping, origin: deps.origin, tax, requiresApproval: order.requiresApproval, transferGroup: reserved.sellerId ? transferGroupFor(order.id) : undefined, giftCard }),
      { idempotencyKey: `checkout-${order.id}` },
    );
  } catch (error) {
    await releaseOrder(deps.db, order.id, "failed");
    console.error("stripe session create failed", { order: order.orderNumber, type: (error as { type?: string }).type });
    throw new CheckoutError("Payment provider is unavailable. Nothing was charged; please try again.", 502);
  }
  await deps.db.insert(payments).values({
    orderId: order.id,
    paymentProvider: "stripe",
    paymentStatus: "pending",
    providerPaymentId: session.id,
    amountCents: order.totalCents,
    currency: "USD",
  });
  if (!session.url) {
    await releaseOrder(deps.db, order.id, "failed");
    throw new CheckoutError("Payment provider returned no checkout page.", 502);
  }
  return { url: session.url, orderNumber: order.orderNumber, sessionId: session.id };
}

import { and, eq, sql } from "drizzle-orm";
import { giftCardLedger, giftCardPurchases, giftCards } from "@/lib/db/schema";
import type { Database, Tx } from "@/lib/checkout/db";
import { isUniqueViolation } from "@/lib/admin/db-errors";
import { hashGiftCode, normalizeGiftCode } from "./code";
import { planHold } from "./quote";
import type { GiftCardRepo, HoldOutcome, PurchaseRow, StoredCard } from "./repo";

function cardFrom(row: typeof giftCards.$inferSelect): StoredCard {
  return {
    id: row.id,
    codeHash: row.codeHash,
    ciphertext: row.codeCiphertext,
    faceValueCents: row.faceValueCents,
    balanceCents: row.balanceCents,
    buyerEmail: row.buyerEmail,
    recipientEmail: row.recipientEmail,
    recipientName: row.recipientName,
    message: row.message,
    stripeSessionId: row.stripeSessionId,
    deliveredAt: row.deliveredAt,
  };
}

export function drizzleGiftCardRepo(db: Database): GiftCardRepo {
  return {
    async getPurchase(id) {
      const [row] = await db.select().from(giftCardPurchases).where(eq(giftCardPurchases.id, id));
      if (!row) return null;
      return {
        id: row.id,
        faceValueCents: row.faceValueCents,
        buyerEmail: row.buyerEmail,
        recipientEmail: row.recipientEmail,
        recipientName: row.recipientName,
        message: row.message,
        status: row.status,
      } satisfies PurchaseRow;
    },
    async markPurchase(id, status) {
      await db.update(giftCardPurchases).set({ status }).where(and(eq(giftCardPurchases.id, id), eq(giftCardPurchases.status, "pending")));
    },
    async findBySession(sessionId) {
      const [row] = await db.select().from(giftCards).where(eq(giftCards.stripeSessionId, sessionId));
      return row ? cardFrom(row) : null;
    },
    async insertIssued(input) {
      try {
        return await db.transaction(async (tx) => {
          const [card] = await tx
            .insert(giftCards)
            .values({
              codeHash: input.codeHash,
              codeCiphertext: input.ciphertext,
              faceValueCents: input.faceValueCents,
              balanceCents: input.faceValueCents,
              buyerEmail: input.buyerEmail,
              recipientEmail: input.recipientEmail,
              recipientName: input.recipientName,
              message: input.message,
              stripeSessionId: input.stripeSessionId,
            })
            .returning();
          await tx.insert(giftCardLedger).values({
            giftCardId: card.id,
            deltaCents: input.faceValueCents,
            balanceAfterCents: input.faceValueCents,
            reason: "issue",
            reference: input.stripeSessionId,
            state: "settled",
          });
          await tx.update(giftCardPurchases).set({ status: "issued", stripeSessionId: input.stripeSessionId }).where(eq(giftCardPurchases.id, input.purchaseId));
          return { created: true as const, card: cardFrom(card) };
        });
      } catch (error) {
        if (!isUniqueViolation(error)) throw error;
        const existing = await db.select().from(giftCards).where(eq(giftCards.stripeSessionId, input.stripeSessionId));
        if (!existing[0]) throw error;
        return { created: false as const, card: cardFrom(existing[0]) };
      }
    },
    async markDelivered(id) {
      await db.update(giftCards).set({ codeCiphertext: null, deliveredAt: new Date() }).where(eq(giftCards.id, id));
    },
    holdUpTo(input) {
      return holdGiftCard(db, input);
    },
    release(reference) {
      return db.transaction((tx) => releaseGiftCardHoldTx(tx, reference));
    },
    capture(reference) {
      return db.transaction((tx) => captureGiftCardHoldTx(tx, reference));
    },
  };
}

export async function holdGiftCard(db: Database, input: { rawCode: string; orderCents: number; reference: string; taxEnabled: boolean }): Promise<HoldOutcome> {
  const normalized = normalizeGiftCode(input.rawCode);
  if (!normalized) return { ok: false, error: "not_found" };
  const codeHash = hashGiftCode(normalized);
  return db.transaction(async (tx) => {
    const [existing] = await tx.select().from(giftCardLedger).where(eq(giftCardLedger.reference, input.reference)).for("update");
    if (existing && existing.reason === "hold" && existing.state !== "void") {
      const [card] = await tx.select().from(giftCards).where(eq(giftCards.id, existing.giftCardId));
      return {
        ok: true as const,
        cardId: existing.giftCardId,
        appliedCents: -existing.deltaCents,
        balanceAfter: card?.balanceCents ?? 0,
        coversAll: false,
        idempotent: true,
        reference: input.reference,
      };
    }
    const [card] = await tx.select().from(giftCards).where(eq(giftCards.codeHash, codeHash)).for("update");
    if (!card || card.status !== "active") return { ok: false as const, error: "not_found" as const };
    const plan = planHold({ balanceCents: card.balanceCents, holds: [] }, input.orderCents, input.reference, { taxEnabled: input.taxEnabled });
    if (plan.type !== "hold") return { ok: false as const, error: "empty" as const };
    const [updated] = await tx
      .update(giftCards)
      .set({ balanceCents: sql`${giftCards.balanceCents} - ${plan.appliedCents}` })
      .where(and(eq(giftCards.id, card.id), sql`${giftCards.balanceCents} - ${plan.appliedCents} >= 0`))
      .returning();
    if (!updated) return { ok: false as const, error: "empty" as const };
    await tx.insert(giftCardLedger).values({
      giftCardId: card.id,
      deltaCents: -plan.appliedCents,
      balanceAfterCents: updated.balanceCents,
      reason: "hold",
      reference: input.reference,
      state: "pending",
    });
    return { ok: true as const, cardId: card.id, appliedCents: plan.appliedCents, balanceAfter: updated.balanceCents, coversAll: plan.coversAll, idempotent: false, reference: input.reference };
  });
}

export async function releaseGiftCardHoldTx(tx: Tx, reference: string): Promise<"released" | "duplicate" | "missing"> {
  const [hold] = await tx.select().from(giftCardLedger).where(eq(giftCardLedger.reference, reference)).for("update");
  if (!hold || hold.reason !== "hold") return "missing";
  if (hold.state !== "pending") return "duplicate";
  const amount = -hold.deltaCents;
  if (amount <= 0) return "duplicate";
  const [card] = await tx
    .update(giftCards)
    .set({ balanceCents: sql`${giftCards.balanceCents} + ${amount}` })
    .where(eq(giftCards.id, hold.giftCardId))
    .returning();
  if (!card) return "missing";
  await tx.update(giftCardLedger).set({ state: "void" }).where(eq(giftCardLedger.id, hold.id));
  await tx.insert(giftCardLedger).values({
    giftCardId: hold.giftCardId,
    deltaCents: amount,
    balanceAfterCents: card.balanceCents,
    reason: "release",
    reference: `release:${reference}`,
    state: "settled",
  });
  return "released";
}

export async function captureGiftCardHoldTx(tx: Tx, reference: string): Promise<"captured" | "duplicate" | "missing" | "void"> {
  const [updated] = await tx
    .update(giftCardLedger)
    .set({ state: "settled" })
    .where(and(eq(giftCardLedger.reference, reference), eq(giftCardLedger.reason, "hold"), eq(giftCardLedger.state, "pending")))
    .returning();
  if (updated) return "captured";
  const [row] = await tx.select().from(giftCardLedger).where(eq(giftCardLedger.reference, reference));
  if (!row || row.reason !== "hold") return "missing";
  if (row.state === "void") return "void";
  return "duplicate";
}

export async function releaseGiftCardHold(db: Database, reference: string) {
  return db.transaction((tx) => releaseGiftCardHoldTx(tx, reference));
}

export async function captureGiftCardHold(db: Database, reference: string) {
  return db.transaction((tx) => captureGiftCardHoldTx(tx, reference));
}

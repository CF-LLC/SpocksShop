import { decryptGiftCode, encryptGiftCode, generateGiftCode, hashGiftCode, normalizeGiftCode } from "./code";
import { giftCardEmails } from "./email";
import { planHold } from "./quote";
import type { Mailer } from "@/lib/mail";
import { sendSafe } from "@/lib/mail";

export type StoredCard = {
  id: string;
  codeHash: string;
  ciphertext: string | null;
  faceValueCents: number;
  balanceCents: number;
  buyerEmail: string;
  recipientEmail: string | null;
  recipientName: string | null;
  message: string | null;
  stripeSessionId: string;
  deliveredAt: Date | null;
};

export type PurchaseRow = {
  id: string;
  faceValueCents: number;
  buyerEmail: string;
  recipientEmail: string | null;
  recipientName: string | null;
  message: string | null;
  status: "pending" | "issued" | "expired" | "failed";
};

export type HoldOutcome =
  | { ok: true; cardId: string; appliedCents: number; balanceAfter: number; coversAll: boolean; idempotent: boolean; reference: string }
  | { ok: false; error: "not_found" | "empty" };

export interface GiftCardRepo {
  getPurchase(id: string): Promise<PurchaseRow | null>;
  markPurchase(id: string, status: "expired" | "failed" | "issued"): Promise<void>;
  findBySession(sessionId: string): Promise<StoredCard | null>;
  insertIssued(input: {
    codeHash: string;
    ciphertext: string;
    faceValueCents: number;
    buyerEmail: string;
    recipientEmail: string | null;
    recipientName: string | null;
    message: string | null;
    stripeSessionId: string;
    purchaseId: string;
  }): Promise<{ created: boolean; card: StoredCard }>;
  markDelivered(id: string): Promise<void>;
  holdUpTo(input: { rawCode: string; orderCents: number; reference: string; taxEnabled: boolean }): Promise<HoldOutcome>;
  release(reference: string): Promise<"released" | "duplicate" | "missing">;
  capture(reference: string): Promise<"captured" | "duplicate" | "missing" | "void">;
}

type HoldRow = { reference: string; amountCents: number; state: "pending" | "settled" | "void"; cardId: string };

/**
 * In-memory ledger with the same rules as the database: one balance, no negative,
 * holds serialized so two redeems cannot spend the same cents.
 */
export class MemoryGiftCardRepo implements GiftCardRepo {
  purchases = new Map<string, PurchaseRow>();
  cards = new Map<string, StoredCard>();
  bySession = new Map<string, string>();
  byHash = new Map<string, string>();
  holds: HoldRow[] = [];
  private queue: Promise<void> = Promise.resolve();

  private exclusive<T>(fn: () => T): Promise<T> {
    const run = this.queue.then(() => fn());
    this.queue = run.then(
      () => undefined,
      () => undefined,
    );
    return run;
  }

  balanceOfHash(codeHash: string): number {
    const id = this.byHash.get(codeHash);
    return id ? this.cards.get(id)?.balanceCents ?? 0 : 0;
  }

  async getPurchase(id: string) {
    return this.purchases.get(id) ?? null;
  }
  async markPurchase(id: string, status: PurchaseRow["status"]) {
    const row = this.purchases.get(id);
    if (row && row.status === "pending") row.status = status;
  }
  async findBySession(sessionId: string) {
    const id = this.bySession.get(sessionId);
    return id ? this.cards.get(id) ?? null : null;
  }
  async insertIssued(input: Parameters<GiftCardRepo["insertIssued"]>[0]) {
    return this.exclusive(() => {
      const existingId = this.bySession.get(input.stripeSessionId);
      if (existingId) {
        const card = this.cards.get(existingId)!;
        return { created: false, card };
      }
      const card: StoredCard = {
        id: `gc_${this.cards.size + 1}`,
        codeHash: input.codeHash,
        ciphertext: input.ciphertext,
        faceValueCents: input.faceValueCents,
        balanceCents: input.faceValueCents,
        buyerEmail: input.buyerEmail,
        recipientEmail: input.recipientEmail,
        recipientName: input.recipientName,
        message: input.message,
        stripeSessionId: input.stripeSessionId,
        deliveredAt: null,
      };
      this.cards.set(card.id, card);
      this.bySession.set(input.stripeSessionId, card.id);
      this.byHash.set(input.codeHash, card.id);
      const purchase = this.purchases.get(input.purchaseId);
      if (purchase) purchase.status = "issued";
      return { created: true, card };
    });
  }
  async markDelivered(id: string) {
    const card = this.cards.get(id);
    if (!card) return;
    card.ciphertext = null;
    card.deliveredAt = new Date();
  }
  async holdUpTo(input: { rawCode: string; orderCents: number; reference: string; taxEnabled: boolean }): Promise<HoldOutcome> {
    const normalized = normalizeGiftCode(input.rawCode);
    if (!normalized) return { ok: false, error: "not_found" };
    const codeHash = hashGiftCode(normalized);
    return this.exclusive(() => {
      const id = this.byHash.get(codeHash);
      const card = id ? this.cards.get(id) : undefined;
      if (!card) return { ok: false, error: "not_found" };
      const holds = this.holds.filter((h) => h.cardId === card.id);
      const plan = planHold({ balanceCents: card.balanceCents, holds }, input.orderCents, input.reference, { taxEnabled: input.taxEnabled });
      if (plan.type === "empty") return { ok: false, error: "empty" };
      if (plan.type === "idempotent") {
        return { ok: true, cardId: card.id, appliedCents: plan.appliedCents, balanceAfter: plan.balanceAfter, coversAll: false, idempotent: true, reference: input.reference };
      }
      card.balanceCents = plan.balanceAfter;
      this.holds.push({ reference: input.reference, amountCents: plan.appliedCents, state: "pending", cardId: card.id });
      return { ok: true, cardId: card.id, appliedCents: plan.appliedCents, balanceAfter: plan.balanceAfter, coversAll: plan.coversAll, idempotent: false, reference: input.reference };
    });
  }
  async release(reference: string) {
    return this.exclusive(() => {
      const hold = this.holds.find((h) => h.reference === reference);
      if (!hold) return "missing" as const;
      if (hold.state !== "pending") return "duplicate" as const;
      const card = this.cards.get(hold.cardId);
      if (!card) return "missing" as const;
      hold.state = "void";
      card.balanceCents += hold.amountCents;
      return "released" as const;
    });
  }
  async capture(reference: string) {
    return this.exclusive(() => {
      const hold = this.holds.find((h) => h.reference === reference);
      if (!hold) return "missing" as const;
      if (hold.state === "void") return "void" as const;
      if (hold.state === "settled") return "duplicate" as const;
      hold.state = "settled";
      return "captured" as const;
    });
  }
}

export type IssueInput = {
  sessionId: string;
  paymentStatus: string;
  amountSubtotal: number | null;
  customerEmail: string | null;
  purchase: PurchaseRow;
};

export type IssueResult = "issued" | "duplicate" | "unpaid" | "amount_mismatch" | "missing_key";

/**
 * Credit a gift card only after a verified paid session. Retries reuse the same code
 * (ciphertext) and never insert a second card for the same Checkout Session.
 * The success page must not call this.
 */
export async function issueGiftCard(repo: GiftCardRepo, mailer: Mailer, key: Buffer | null, input: IssueInput): Promise<IssueResult> {
  if (input.paymentStatus !== "paid") return "unpaid";
  if (!key) return "missing_key";
  const face = input.purchase.faceValueCents;
  if (input.amountSubtotal != null && input.amountSubtotal !== face) return "amount_mismatch";

  let card = await repo.findBySession(input.sessionId);
  let created = false;
  let plaintext: string | null = null;
  if (!card) {
    plaintext = generateGiftCode();
    const normalized = normalizeGiftCode(plaintext);
    if (!normalized) throw new Error("generated gift code failed validation");
    const inserted = await repo.insertIssued({
      codeHash: hashGiftCode(normalized),
      ciphertext: encryptGiftCode(plaintext, key),
      faceValueCents: face,
      buyerEmail: input.customerEmail ?? input.purchase.buyerEmail,
      recipientEmail: input.purchase.recipientEmail,
      recipientName: input.purchase.recipientName,
      message: input.purchase.message,
      stripeSessionId: input.sessionId,
      purchaseId: input.purchase.id,
    });
    card = inserted.card;
    created = inserted.created;
    if (!created) plaintext = null;
  }
  if (card.deliveredAt) return "duplicate";
  const code = plaintext ?? (card.ciphertext ? decryptGiftCode(card.ciphertext, key) : null);
  if (!code) return "duplicate";
  const messages = giftCardEmails({
    code,
    faceValueCents: card.faceValueCents,
    buyerEmail: card.buyerEmail,
    recipientEmail: card.recipientEmail,
    recipientName: card.recipientName,
    message: card.message,
  });
  let allSent = true;
  for (const msg of messages) {
    const ok = await sendSafe(mailer, msg);
    if (!ok) allSent = false;
  }
  if (!allSent) throw new Error("gift card email failed");
  // Log-only mail never leaves the server. Keep the ciphertext and fail the webhook so Stripe retries
  // until MAIL_PROVIDER=resend can send this same code.
  if (mailer.name === "log") throw new Error("gift card mailer is log-only");
  await repo.markDelivered(card.id);
  return created ? "issued" : "duplicate";
}

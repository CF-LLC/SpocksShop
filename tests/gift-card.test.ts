import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { decryptGiftCode, encryptGiftCode, generateGiftCode, giftCardCodeKey, hashGiftCode, normalizeGiftCode } from "../lib/gift-card/code";
import { giftCardEmails } from "../lib/gift-card/email";
import { GIFT_CARD_PROMO_BODY, GIFT_CARD_REDEEM_NOTE, GIFT_CARD_SHIPPING_NOTE } from "../lib/gift-card/copy";
import { issueGiftCard, MemoryGiftCardRepo, type PurchaseRow } from "../lib/gift-card/repo";
import { buildGiftCardSessionParams } from "../lib/gift-card/session";
import { chargedAmountMatches, giftCardChannelAllowed, planHold, quoteTender } from "../lib/gift-card/quote";
import { classifyGiftEvent, handleGiftCardPurchase } from "../lib/gift-card/webhook";
import type { Mailer } from "../lib/mail";
import type Stripe from "stripe";

const KEY = Buffer.alloc(32, 7);

function purchase(over: Partial<PurchaseRow> = {}): PurchaseRow {
  return { id: "pur_1", faceValueCents: 2500, buyerEmail: "buyer@example.com", recipientEmail: null, recipientName: null, message: null, status: "pending", ...over };
}

async function seed(repo: MemoryGiftCardRepo, code: string, face = 2500) {
  const normalized = normalizeGiftCode(code)!;
  repo.purchases.set("pur_1", purchase({ faceValueCents: face }));
  await repo.insertIssued({
    codeHash: hashGiftCode(normalized),
    ciphertext: encryptGiftCode(code, KEY),
    faceValueCents: face,
    buyerEmail: "buyer@example.com",
    recipientEmail: null,
    recipientName: null,
    message: null,
    stripeSessionId: "cs_seed",
    purchaseId: "pur_1",
  });
  await repo.markDelivered("gc_1");
}

describe("gift card codes", () => {
  it("generates unguessable codes and stores only a hash", () => {
    const codes = new Set(Array.from({ length: 20 }, () => generateGiftCode()));
    expect(codes.size).toBe(20);
    for (const code of codes) {
      const normalized = normalizeGiftCode(code);
      expect(normalized).toBeTruthy();
      expect(normalized!.startsWith("SPK")).toBe(true);
      expect(normalized!.length).toBe(29);
      const hash = hashGiftCode(normalized!);
      expect(hash).not.toBe(code);
      expect(hash).not.toContain(normalized!.slice(4));
      const cipher = encryptGiftCode(code, KEY);
      expect(cipher).not.toContain(code.replace(/-/g, ""));
      expect(decryptGiftCode(cipher, KEY)).toBe(code);
    }
    expect(normalizeGiftCode("  spk-aaaa-bbbb  ")).toBeNull();
    expect(giftCardCodeKey({ GIFT_CARD_CODE_KEY: KEY.toString("base64") })?.equals(KEY)).toBe(true);
    expect(giftCardCodeKey({})).toBeNull();
  });
});

describe("gift card purchase session", () => {
  const base = { purchaseId: "11111111-1111-4111-8111-111111111111", amountCents: 2500 as const, buyerEmail: "buyer@example.com", origin: "https://spockshop.com" };
  it("is an emailed card with no shipping, and tax follows the existing switch", () => {
    const off = buildGiftCardSessionParams({ ...base, env: {} });
    expect(off.mode).toBe("payment");
    expect(off.shipping_options).toBeUndefined();
    expect(off.shipping_address_collection).toBeUndefined();
    expect(off.automatic_tax).toEqual({ enabled: false });
    expect(off.line_items?.[0].price_data?.unit_amount).toBe(2500);
    expect(off.line_items?.[0].price).toBeUndefined();
    expect(JSON.stringify(off)).not.toContain("txcd_");
    expect(off.metadata).toMatchObject({ kind: "gift_card", face_value_cents: "2500" });
    expect(off.success_url).toContain("/gift-cards/success");
    const on = buildGiftCardSessionParams({ ...base, env: { STRIPE_TAX_ENABLED: "true" } });
    expect(on.automatic_tax).toEqual({ enabled: true });
    expect(on.billing_address_collection).toBe("required");
    expect(on.line_items?.[0].price_data?.product_data?.tax_code).toBe("txcd_10502000");
    expect(on.shipping_options).toBeUndefined();
    expect(() => buildGiftCardSessionParams({ ...base, amountCents: 1500 as never })).toThrow(/invalid/);
  });
  it("does not issue a code from the success page", () => {
    const success = readFileSync("app/gift-cards/success/page.tsx", "utf8");
    const checkoutSuccess = readFileSync("app/checkout/success/page.tsx", "utf8");
    expect(success).not.toMatch(/issueGiftCard|insertIssued|gift_cards/);
    expect(checkoutSuccess).not.toMatch(/issueGiftCard|insertIssued/);
    expect(success).toMatch(/does not create the code/i);
  });
});

describe("gift card email", () => {
  it("sends the code to the recipient and a confirmation to the buyer", () => {
    const both = giftCardEmails({ code: "SPK-TEST", faceValueCents: 1000, buyerEmail: "buyer@example.com", recipientEmail: "pal@example.com", recipientName: "Pal", message: "Live long" });
    expect(both.map((m) => m.to)).toEqual(["pal@example.com", "buyer@example.com"]);
    expect(both[0].text).toContain("SPK-TEST");
    expect(both[1].text).toContain("SPK-TEST");
    expect(both[1].subject).toMatch(/sent/i);
    const self = giftCardEmails({ code: "SPK-TEST", faceValueCents: 5000, buyerEmail: "buyer@example.com", recipientEmail: null, recipientName: null, message: null });
    expect(self).toHaveLength(1);
    expect(self[0].to).toBe("buyer@example.com");
    expect(self[0].text).toContain("SPK-TEST");
    for (const msg of [...both, ...self]) {
      expect(msg.text).not.toMatch(/depop|vinted/i);
      expect(msg.text).not.toMatch(/2510|Turner|streetAddress/i);
      expect(msg.text).toContain("Bentonville, Arkansas");
    }
  });
});

describe("issue is webhook-only and idempotent", () => {
  const key = KEY;
  function mailer(failTimes = 0): Mailer & { sent: { to: string; text: string }[] } {
    const sent: { to: string; text: string }[] = [];
    return {
      name: "resend",
      sent,
      async send(msg) {
        sent.push(msg);
        if (failTimes > 0) {
          failTimes -= 1;
          throw new Error("smtp down");
        }
        return { ok: true };
      },
    };
  }
  const paid = { sessionId: "cs_test_gift", paymentStatus: "paid", amountSubtotal: 2500, customerEmail: "buyer@example.com", purchase: purchase() };

  it("credits once and emails the code; a retry does not mint another", async () => {
    const repo = new MemoryGiftCardRepo();
    repo.purchases.set("pur_1", purchase());
    const m = mailer();
    expect(await issueGiftCard(repo, m, key, paid)).toBe("issued");
    expect(repo.cards.size).toBe(1);
    expect(m.sent.some((msg) => msg.text.includes("Code:"))).toBe(true);
    const code = m.sent[0].text.match(/Code: (\S+)/)?.[1];
    expect(code && normalizeGiftCode(code)).toBeTruthy();
    expect([...repo.cards.values()][0].ciphertext).toBeNull();
    m.sent.length = 0;
    expect(await issueGiftCard(repo, m, key, paid)).toBe("duplicate");
    expect(repo.cards.size).toBe(1);
    expect(m.sent).toHaveLength(0);
  });

  it("a failed email retries the same code instead of issuing a second one", async () => {
    const repo = new MemoryGiftCardRepo();
    repo.purchases.set("pur_1", purchase());
    const m = mailer(1);
    await expect(issueGiftCard(repo, m, key, paid)).rejects.toThrow(/email failed/);
    expect(repo.cards.size).toBe(1);
    expect([...repo.cards.values()][0].ciphertext).toBeTruthy();
    const again = mailer();
    expect(await issueGiftCard(repo, again, key, paid)).toBe("duplicate");
    expect(repo.cards.size).toBe(1);
    const first = m.sent[0].text.match(/Code: (\S+)/)?.[1];
    const second = again.sent[0].text.match(/Code: (\S+)/)?.[1];
    expect(second).toBe(first);
    expect([...repo.cards.values()][0].ciphertext).toBeNull();
  });

  it("refuses to credit an unpaid session or the wrong amount", async () => {
    const repo = new MemoryGiftCardRepo();
    repo.purchases.set("pur_1", purchase());
    const m = mailer();
    expect(await issueGiftCard(repo, m, key, { ...paid, paymentStatus: "unpaid" })).toBe("unpaid");
    expect(await issueGiftCard(repo, m, key, { ...paid, amountSubtotal: 1000 })).toBe("amount_mismatch");
    expect(repo.cards.size).toBe(0);
    expect(m.sent).toHaveLength(0);
  });

  it("webhook handler issues from a paid event and ignores a second delivery", async () => {
    const repo = new MemoryGiftCardRepo();
    repo.purchases.set("pur_1", purchase());
    const m = mailer();
    const event = {
      id: "evt_1",
      type: "checkout.session.completed",
      data: { object: { id: "cs_test_gift", payment_status: "paid", amount_subtotal: 2500, metadata: { kind: "gift_card", purchase_id: "pur_1" }, customer_details: { email: "buyer@example.com" } } },
    } as unknown as Stripe.Event;
    expect(classifyGiftEvent(event)).toBe("purchase");
    expect(await handleGiftCardPurchase(repo, m, event, { GIFT_CARD_CODE_KEY: KEY.toString("base64") })).toBe("issued");
    expect(await handleGiftCardPurchase(repo, m, event, { GIFT_CARD_CODE_KEY: KEY.toString("base64") })).toBe("duplicate");
    expect(repo.cards.size).toBe(1);
    const unpaid = { ...event, data: { object: { ...(event.data.object as object), payment_status: "unpaid" } } } as Stripe.Event;
    const fresh = new MemoryGiftCardRepo();
    fresh.purchases.set("pur_1", purchase());
    expect(await handleGiftCardPurchase(fresh, m, unpaid, { GIFT_CARD_CODE_KEY: KEY.toString("base64") })).toBe("unpaid");
    expect(fresh.cards.size).toBe(0);
  });
});

describe("redeem, partial balance, and double-spend", () => {
  it("redeems part of the balance and leaves the rest", async () => {
    const repo = new MemoryGiftCardRepo();
    const code = generateGiftCode();
    await seed(repo, code, 5000);
    const first = await repo.holdUpTo({ rawCode: code, orderCents: 1800, reference: "closet:a", taxEnabled: false });
    expect(first).toMatchObject({ ok: true, appliedCents: 1800, balanceAfter: 3200, coversAll: true });
    const second = await repo.holdUpTo({ rawCode: `  ${code.toLowerCase()}  `, orderCents: 4000, reference: "closet:b", taxEnabled: false });
    expect(second).toMatchObject({ ok: true, appliedCents: 3200, balanceAfter: 0, coversAll: false });
    expect(repo.balanceOfHash(hashGiftCode(normalizeGiftCode(code)!))).toBe(0);
    expect(await repo.holdUpTo({ rawCode: code, orderCents: 1000, reference: "closet:c", taxEnabled: false })).toEqual({ ok: false, error: "empty" });
  });

  it("does not let two concurrent checkouts spend the same balance", async () => {
    const repo = new MemoryGiftCardRepo();
    const code = generateGiftCode();
    await seed(repo, code, 2500);
    const [a, b] = await Promise.all([
      repo.holdUpTo({ rawCode: code, orderCents: 2500, reference: "h1", taxEnabled: false }),
      repo.holdUpTo({ rawCode: code, orderCents: 2500, reference: "h2", taxEnabled: false }),
    ]);
    const applied = [a, b].map((r) => (r.ok ? r.appliedCents : 0));
    expect(applied.reduce((s, n) => s + n, 0)).toBe(2500);
    expect(applied.filter((n) => n === 2500)).toHaveLength(1);
    expect(repo.balanceOfHash(hashGiftCode(normalizeGiftCode(code)!))).toBe(0);
    const winner = [a, b].find((r) => r.ok && r.appliedCents === 2500)!;
    expect(winner.ok).toBe(true);
    if (winner.ok) expect(await repo.capture(winner.reference)).toBe("captured");
    expect(await repo.release(winner.ok ? winner.reference : "h1")).toBe("duplicate");
  });

  it("releases a hold back onto the balance exactly once", async () => {
    const repo = new MemoryGiftCardRepo();
    const code = generateGiftCode();
    await seed(repo, code, 2500);
    await repo.holdUpTo({ rawCode: code, orderCents: 1000, reference: "hold:1", taxEnabled: true });
    expect(await repo.release("hold:1")).toBe("released");
    expect(await repo.release("hold:1")).toBe("duplicate");
    expect(repo.balanceOfHash(hashGiftCode(normalizeGiftCode(code)!))).toBe(2500);
  });

  it("quote never applies more than the balance and skips Stripe only when tax is off", () => {
    expect(quoteTender(2500, 2500, { taxEnabled: false })).toEqual({ appliedCents: 2500, coversAll: true });
    expect(quoteTender(2500, 2500, { taxEnabled: true })).toEqual({ appliedCents: 2500, coversAll: false });
    expect(quoteTender(10, 40, { taxEnabled: false }).appliedCents).toBe(0);
    const plan = planHold({ balanceCents: 100, holds: [] }, 5000, "x", { taxEnabled: false });
    expect(plan.type === "hold" ? plan.balanceAfter : -1).toBeGreaterThanOrEqual(0);
    expect(plan.type === "hold" ? plan.appliedCents : 0).toBeLessThanOrEqual(100);
  });

  it("matches the card charge as pre-tax total minus the gift card plus Stripe tax", () => {
    expect(chargedAmountMatches({ totalCents: 3000, giftCardCents: 1000 }, { amount_total: 2200, total_details: { amount_tax: 200 } })).toBe(true);
    expect(chargedAmountMatches({ totalCents: 3000, giftCardCents: 0 }, { amount_total: 3000, total_details: { amount_tax: 0 } })).toBe(true);
    expect(chargedAmountMatches({ totalCents: 3000, giftCardCents: 0 }, { amount_total: 1000, total_details: null })).toBe(false);
  });

  it("does not apply to Amazon Picks", () => {
    expect(giftCardChannelAllowed("closet")).toBe(true);
    expect(giftCardChannelAllowed("drop")).toBe(true);
    expect(giftCardChannelAllowed("amazon")).toBe(false);
    expect(giftCardChannelAllowed("affiliate")).toBe(false);
  });
});

describe("public gift card copy", () => {
  const files = [
    "app/gift-cards/page.tsx",
    "app/gift-cards/success/page.tsx",
    "components/gift-card/promo.tsx",
    "components/gift-card/buy-form.tsx",
    "lib/gift-card/copy.ts",
    "components/checkout/checkout-form.tsx",
    "app/page.tsx",
    "app/holiday/page.tsx",
  ];
  it("stays on-brand, keeps the physical shipping notice, and never mentions Depop, Vinted, or a street", () => {
    expect(GIFT_CARD_PROMO_BODY).toMatch(/Dec 15/);
    expect(GIFT_CARD_PROMO_BODY).toMatch(/no shipping/i);
    expect(GIFT_CARD_SHIPPING_NOTE).toMatch(/Dec 15/);
    expect(GIFT_CARD_REDEEM_NOTE).toMatch(/Amazon Picks/);
    const holiday = readFileSync("app/holiday/page.tsx", "utf8");
    expect(holiday).toContain("ClosetShippingNote");
    expect(holiday).toContain("GiftCardPromo");
    const home = readFileSync("app/page.tsx", "utf8");
    expect(home).toContain("HolidayGiftBanner");
    expect(home).toContain("GiftCardPromo");
    for (const file of files) {
      const src = readFileSync(file, "utf8");
      expect(src, file).not.toMatch(/depop|vinted/i);
      expect(src, file).not.toMatch(/2510|Turner|streetAddress/i);
    }
  });

  it("schema stores a hash, a single balance, and refuses a negative balance", () => {
    const sql = readFileSync("drizzle/0027_gift_cards.sql", "utf8");
    expect(sql).toContain("code_hash");
    expect(sql).toContain("balance_cents");
    expect(sql).toMatch(/balance_cents" >= 0/);
    expect(sql).toContain("stripe_session_id");
    expect(sql).toContain("reference");
  });
});

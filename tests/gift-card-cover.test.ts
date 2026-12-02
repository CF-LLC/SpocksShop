import { readFileSync } from "node:fs";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { SESSION_TTL_MINUTES } from "../lib/checkout/core";
import {
  applyCoverPlan,
  checkoutPathAfterHold,
  orderReadyForGiftCardSale,
  parseShipTo,
  type CoverEffects,
  type CoverOrder,
} from "../lib/gift-card/cover";

const NOW = new Date("2026-12-10T18:00:00.000Z");

function order(over: Partial<CoverOrder> = {}): CoverOrder {
  return {
    status: "pending",
    totalCents: 2500,
    giftCardCents: 2500,
    giftCardHoldRef: "closet:order",
    shippingAddressId: null,
    customerEmail: null,
    requiresApproval: false,
    createdAt: NOW,
    hasPayment: false,
    ...over,
  };
}

const validAddress = {
  email: "Buyer@Example.com",
  name: "Ada Buyer",
  line1: "1 Main St",
  line2: "",
  city: "Bentonville",
  state: "ar",
  postalCode: "72712",
  country: "US",
};

function harness(start: CoverOrder) {
  const state = { ...start, captured: false, released: false };
  const calls: string[] = [];
  const effects: CoverEffects = {
    release: async () => {
      calls.push("release");
      state.status = "canceled";
      state.released = true;
      state.giftCardHoldRef = null;
    },
    save: async (address) => {
      calls.push("save");
      state.shippingAddressId = "addr_1";
      state.customerEmail = address.email;
    },
    markPaid: async () => {
      calls.push("markPaid");
      if (!orderReadyForGiftCardSale(state)) return "not_paid";
      state.status = "paid";
      state.captured = true;
      return "paid";
    },
    markAwaiting: async () => {
      calls.push("markAwaiting");
      if (!orderReadyForGiftCardSale(state)) return "not_awaiting";
      state.status = "awaiting_approval";
      return "awaiting";
    },
  };
  return { state, calls, effects };
}

describe("full gift card Closet orders wait for a ship-to", () => {
  it("is not paid until a valid US address and email are saved", async () => {
    const box = harness(order());
    expect(orderReadyForGiftCardSale(box.state)).toBe(false);
    const done = await applyCoverPlan(box.state, validAddress, NOW, box.effects);
    expect(done).toMatchObject({ ok: true, captured: true, released: false, status: "paid" });
    expect(box.calls).toEqual(["save", "markPaid"]);
    expect(box.state.customerEmail).toBe("buyer@example.com");
    expect(box.state.shippingAddressId).toBe("addr_1");
    expect(box.state.captured).toBe(true);
    expect(orderReadyForGiftCardSale(box.state)).toBe(true);
  });

  it("does not capture the hold when the address is missing or invalid", async () => {
    for (const address of [{}, { ...validAddress, postalCode: "12" }, { ...validAddress, state: "ZZ" }, { ...validAddress, email: "nope" }, { ...validAddress, line1: "" }]) {
      const box = harness(order());
      const result = await applyCoverPlan(box.state, address, NOW, box.effects);
      expect(result.ok).toBe(false);
      expect(result.captured).toBe(false);
      expect(result.released).toBe(false);
      expect(box.calls).toEqual([]);
      expect(box.state.status).toBe("pending");
      expect(box.state.captured).toBe(false);
      expect(box.state.giftCardHoldRef).toBe("closet:order");
    }
    expect(parseShipTo(validAddress).ok).toBe(true);
  });

  it("an approval-required full gift card stays uncaptured until the address is saved, then waits for Cooper", async () => {
    const missing = harness(order({ requiresApproval: true }));
    const blocked = await applyCoverPlan(missing.state, { ...validAddress, city: "" }, NOW, missing.effects);
    expect(blocked.captured).toBe(false);
    expect(missing.state.status).toBe("pending");
    expect(missing.calls).toEqual([]);

    const box = harness(order({ requiresApproval: true }));
    const done = await applyCoverPlan(box.state, validAddress, NOW, box.effects);
    expect(done).toMatchObject({ ok: true, captured: false, status: "awaiting_approval" });
    expect(box.calls).toEqual(["save", "markAwaiting"]);
    expect(box.state.captured).toBe(false);
    expect(box.state.status).toBe("awaiting_approval");
  });

  it("releases an abandoned full cover without capturing it", async () => {
    const box = harness(order({ createdAt: new Date(NOW.getTime() - SESSION_TTL_MINUTES * 60_000) }));
    const result = await applyCoverPlan(box.state, validAddress, NOW, box.effects);
    expect(result).toMatchObject({ ok: false, captured: false, released: true, status: "canceled" });
    expect(box.calls).toEqual(["release"]);
    expect(box.state.captured).toBe(false);
  });
});

describe("partial gift cards still use Stripe", () => {
  it("does not take the address-only path when a balance remains", () => {
    expect(checkoutPathAfterHold({ coversAll: false, appliedCents: 1000 })).toEqual({ kind: "stripe", cents: 1000 });
    expect(checkoutPathAfterHold({ coversAll: true, appliedCents: 2500 })).toEqual({ kind: "address" });
    expect(checkoutPathAfterHold({ coversAll: false, appliedCents: 0 })).toEqual({ kind: "none" });
    const src = readFileSync("lib/checkout/create.ts", "utf8");
    expect(src).toContain('path.kind === "address"');
    expect(src).toContain("/checkout/address");
    expect(src).not.toMatch(/markPaidByGiftCard|markAwaitingGiftCard/);
    expect(src).toContain("checkout.sessions.create");
    const success = readFileSync("app/checkout/success/page.tsx", "utf8");
    const addressPage = readFileSync("app/checkout/address/page.tsx", "utf8");
    expect(success).not.toMatch(/finalizeGiftCardCover|markPaidByGiftCard/);
    expect(addressPage).not.toMatch(/finalizeGiftCardCover|markPaidByGiftCard/);
  });
});

const hits = vi.hoisted(() => ({ stripe: 0, db: 0 }));
vi.mock("@/lib/stripe", () => ({
  getStripe: () => ({ checkout: { sessions: { create: async () => { hits.stripe += 1; return { id: "cs_test", url: "https://checkout.stripe.test/c" }; } } } }),
  stripeSettings: () => ({ checkoutEnabled: true }),
  siteOrigin: () => "https://spockshop.com",
}));
vi.mock("@/lib/db", () => ({
  db: {
    insert: () => {
      hits.db += 1;
      throw new Error("insert should not run without a code key");
    },
  },
}));

describe("gift card purchase requires the code key before Stripe", () => {
  beforeEach(() => {
    hits.stripe = 0;
    hits.db = 0;
    delete process.env.GIFT_CARD_CODE_KEY;
  });

  async function post() {
    const { POST } = await import("../app/api/gift-cards/checkout/route");
    return POST(new Request("https://spockshop.com/api/gift-cards/checkout", {
      method: "POST",
      headers: { origin: "https://spockshop.com", host: "spockshop.com", "content-type": "application/json" },
      body: JSON.stringify({ amountCents: 2500, buyerEmail: "buyer@example.com" }),
    }));
  }

  it("returns 503 and does not create a session when the key is missing or invalid", async () => {
    vi.resetModules();
    const missing = await post();
    expect(missing.status).toBe(503);
    expect(await missing.json()).toMatchObject({ error: expect.stringMatching(/aren't available/i) });
    process.env.GIFT_CARD_CODE_KEY = "not-a-key";
    vi.resetModules();
    const invalid = await post();
    expect(invalid.status).toBe(503);
    expect(hits.stripe).toBe(0);
    expect(hits.db).toBe(0);
  });
});

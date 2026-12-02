import type Stripe from "stripe";
import { SESSION_TTL_MINUTES, taxSettings } from "@/lib/checkout/core";
import { formatCents } from "@/lib/commerce/money";
import { GIFT_CARD_TAX_CODE, isGiftCardAmount } from "./quote";

export type GiftCardPurchaseDetails = {
  purchaseId: string;
  amountCents: number;
  buyerEmail: string;
  origin: string;
  now?: Date;
  env?: Record<string, string | undefined>;
};

/**
 * Digital gift card Checkout Session.
 * Inline price_data only: no Stripe Product or Price is created ahead of time.
 * No shipping and no shipping address.
 *
 * Tax: follows the shop's existing STRIPE_TAX_ENABLED switch and does not change it for other products.
 * Off (the default): automatic_tax disabled, same as Closet checkout.
 * On: automatic_tax stays enabled and this line uses Stripe tax code txcd_10502000 (Gift card),
 * which Stripe Tax treats as nontaxable at face value. Billing address is collected only in that case,
 * because Stripe Tax needs a customer location when there is no shipping address.
 */
export function buildGiftCardSessionParams(input: GiftCardPurchaseDetails): Stripe.Checkout.SessionCreateParams {
  if (!isGiftCardAmount(input.amountCents)) throw new Error("invalid gift card amount");
  const now = input.now ?? new Date();
  const taxOn = taxSettings(input.env).enabled;
  const label = `SpockShop digital gift card (${formatCents(input.amountCents)})`;
  return {
    mode: "payment",
    customer_email: input.buyerEmail,
    client_reference_id: input.purchaseId,
    metadata: { kind: "gift_card", purchase_id: input.purchaseId, face_value_cents: String(input.amountCents) },
    line_items: [
      {
        quantity: 1,
        price_data: {
          currency: "usd",
          unit_amount: input.amountCents,
          ...(taxOn ? { tax_behavior: "exclusive" as const } : {}),
          product_data: {
            name: label,
            metadata: { kind: "gift_card" },
            ...(taxOn ? { tax_code: GIFT_CARD_TAX_CODE } : {}),
          },
        },
      },
    ],
    ...(taxOn ? { billing_address_collection: "required" as const } : {}),
    automatic_tax: { enabled: taxOn },
    phone_number_collection: { enabled: false },
    expires_at: Math.floor(now.getTime() / 1000) + SESSION_TTL_MINUTES * 60,
    success_url: `${input.origin}/gift-cards/success?session_id={CHECKOUT_SESSION_ID}`,
    cancel_url: `${input.origin}/gift-cards`,
  };
}

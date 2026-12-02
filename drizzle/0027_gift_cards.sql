-- Digital gift cards: purchase intent, hashed code + balance, append-only ledger.
-- Balance cannot go negative. A Checkout Session credits a card at most once.

ALTER TABLE "orders" ADD COLUMN IF NOT EXISTS "gift_card_cents" integer NOT NULL DEFAULT 0;
ALTER TABLE "orders" ADD COLUMN IF NOT EXISTS "gift_card_hold_ref" text;

CREATE TABLE IF NOT EXISTS "gift_card_purchases" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "face_value_cents" integer NOT NULL,
  "buyer_email" text NOT NULL,
  "recipient_email" text,
  "recipient_name" text,
  "message" text,
  "stripe_session_id" text UNIQUE,
  "status" text NOT NULL DEFAULT 'pending',
  "created_at" timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT "gift_card_purchases_face" CHECK ("face_value_cents" in (1000, 2500, 5000)),
  CONSTRAINT "gift_card_purchases_status" CHECK ("status" in ('pending', 'issued', 'expired', 'failed'))
);

CREATE TABLE IF NOT EXISTS "gift_cards" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "code_hash" text NOT NULL UNIQUE,
  "code_ciphertext" text,
  "face_value_cents" integer NOT NULL,
  "balance_cents" integer NOT NULL,
  "currency" text NOT NULL DEFAULT 'usd',
  "buyer_email" text NOT NULL,
  "recipient_email" text,
  "recipient_name" text,
  "message" text,
  "stripe_session_id" text NOT NULL UNIQUE,
  "status" text NOT NULL DEFAULT 'active',
  "delivered_at" timestamptz,
  "created_at" timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT "gift_cards_face" CHECK ("face_value_cents" in (1000, 2500, 5000)),
  CONSTRAINT "gift_cards_balance_non_negative" CHECK ("balance_cents" >= 0),
  CONSTRAINT "gift_cards_balance_lte_face" CHECK ("balance_cents" <= "face_value_cents"),
  CONSTRAINT "gift_cards_status" CHECK ("status" in ('active'))
);

CREATE TABLE IF NOT EXISTS "gift_card_ledger" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "gift_card_id" uuid NOT NULL REFERENCES "gift_cards"("id"),
  "delta_cents" integer NOT NULL,
  "balance_after_cents" integer NOT NULL,
  "reason" text NOT NULL,
  "reference" text NOT NULL UNIQUE,
  "state" text NOT NULL DEFAULT 'settled',
  "created_at" timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT "gift_card_ledger_delta_nonzero" CHECK ("delta_cents" <> 0),
  CONSTRAINT "gift_card_ledger_balance_non_negative" CHECK ("balance_after_cents" >= 0),
  CONSTRAINT "gift_card_ledger_reason" CHECK ("reason" in ('issue', 'hold', 'release')),
  CONSTRAINT "gift_card_ledger_state" CHECK ("state" in ('pending', 'settled', 'void'))
);

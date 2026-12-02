import { NextResponse } from "next/server";
import { dropEnabled, printfulAutoConfirm } from "@/lib/drop/config";
import { handleDropEvent } from "@/lib/drop/core";
import { dropDeps } from "@/lib/drop/store";
import { publicUrl } from "@/lib/public-url";
import { getStripe, stripeSettings } from "@/lib/stripe";
import { db } from "@/lib/db";
import { drizzleGiftCardRepo } from "@/lib/gift-card/db";
import { classifyGiftEvent, settleGiftCardHold } from "@/lib/gift-card/webhook";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

/** Separate Stripe endpoint for the Daily Drop (own signing secret DROP_STRIPE_WEBHOOK_SECRET). */
export async function POST(request: Request) {
  // Stripe sends every account-wide checkout.session.completed here. While the drop is off,
  // acknowledge with 200 (no DB, Printful or Stripe calls) so Stripe doesn't retry or disable us.
  if (!dropEnabled()) return NextResponse.json({ ignored: true });
  const stripe = getStripe();
  const secret = process.env.DROP_STRIPE_WEBHOOK_SECRET?.trim();
  if (!stripe || !secret) return NextResponse.json({ error: "Webhook not configured." }, { status: 503 });
  const sig = request.headers.get("stripe-signature");
  if (!sig) return NextResponse.json({ error: "Missing signature." }, { status: 400 });
  const payload = await request.text();
  let event;
  try {
    event = stripe.webhooks.constructEvent(payload, sig, secret);
  } catch {
    return NextResponse.json({ error: "Invalid signature." }, { status: 400 });
  }
  const mode = stripeSettings().mode;
  if (mode && event.livemode !== (mode === "live")) return NextResponse.json({ received: true, ignored: "mode_mismatch" });
  const artBase = process.env.DROP_ART_BASE_URL?.trim() || publicUrl(request, "/").origin;
  const result = await handleDropEvent(event, dropDeps, { artBase, autoConfirm: printfulAutoConfirm() });
  if (classifyGiftEvent(event) === "hold") await settleGiftCardHold(drizzleGiftCardRepo(db), event);
  console.info("drop webhook", { id: event.id, type: event.type, result });
  return NextResponse.json({ received: true, result });
}

import { NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/lib/db";
import { giftCardPurchases } from "@/lib/db/schema";
import { eq } from "drizzle-orm";
import { buildGiftCardSessionParams } from "@/lib/gift-card/session";
import { isGiftCardAmount } from "@/lib/gift-card/quote";
import { giftCardCodeKey } from "@/lib/gift-card/code";
import { normalizeEmail } from "@/lib/drop/signup";
import { isSameOrigin } from "@/lib/same-origin";
import { publicUrl } from "@/lib/public-url";
import { getStripe, siteOrigin, stripeSettings } from "@/lib/stripe";

export const dynamic = "force-dynamic";

const bodySchema = z.object({
  amountCents: z.number().int(),
  buyerEmail: z.string().max(254),
  recipientEmail: z.string().max(254).optional(),
  recipientName: z.string().max(80).optional(),
  message: z.string().max(240).optional(),
});

function plain(value: string | undefined, max: number): string | null {
  if (!value) return null;
  const cleaned = value.replace(/[\u0000-\u001F\u007F<>]/g, " ").replace(/\s+/g, " ").trim();
  return cleaned ? cleaned.slice(0, max) : null;
}

export async function POST(request: Request) {
  if (!isSameOrigin(request)) return NextResponse.json({ error: "Bad origin." }, { status: 403 });
  const stripe = stripeSettings().checkoutEnabled ? getStripe() : null;
  if (!stripe) return NextResponse.json({ error: "Checkout is coming soon.", comingSoon: true }, { status: 503 });
  if (!giftCardCodeKey(process.env)) {
    return NextResponse.json({ error: "Gift cards aren't available right now. Nothing was charged." }, { status: 503 });
  }

  const json = await request.json().catch(() => null);
  const parsed = bodySchema.safeParse(json);
  if (!parsed.success || !isGiftCardAmount(parsed.data.amountCents)) {
    return NextResponse.json({ error: "Choose a $10, $25, or $50 gift card." }, { status: 400 });
  }
  const buyerEmail = normalizeEmail(parsed.data.buyerEmail);
  if (!buyerEmail) return NextResponse.json({ error: "Enter a valid email for the receipt." }, { status: 400 });
  const recipientEmail = parsed.data.recipientEmail?.trim() ? normalizeEmail(parsed.data.recipientEmail) : null;
  if (parsed.data.recipientEmail?.trim() && !recipientEmail) return NextResponse.json({ error: "That recipient email doesn't look right." }, { status: 400 });

  const origin = siteOrigin(process.env, publicUrl(request, "/").origin);
  if (!origin) return NextResponse.json({ error: "Checkout is temporarily unavailable. Nothing was charged." }, { status: 503 });

  const [purchase] = await db
    .insert(giftCardPurchases)
    .values({
      faceValueCents: parsed.data.amountCents,
      buyerEmail,
      recipientEmail,
      recipientName: plain(parsed.data.recipientName, 80),
      message: plain(parsed.data.message, 240),
    })
    .returning();

  try {
    const session = await stripe.checkout.sessions.create(buildGiftCardSessionParams({
      purchaseId: purchase.id,
      amountCents: parsed.data.amountCents,
      buyerEmail,
      origin,
    }), { idempotencyKey: `gift-card-${purchase.id}` });
    if (session.id) await db.update(giftCardPurchases).set({ stripeSessionId: session.id }).where(eq(giftCardPurchases.id, purchase.id));
    if (!session.url) return NextResponse.json({ error: "Payment provider returned no checkout page." }, { status: 502 });
    return NextResponse.json({ url: session.url });
  } catch (error) {
    await db.update(giftCardPurchases).set({ status: "failed" }).where(eq(giftCardPurchases.id, purchase.id));
    console.error("gift card checkout failed", { id: purchase.id, type: (error as { type?: string }).type });
    return NextResponse.json({ error: "Payment provider is unavailable. Nothing was charged; please try again." }, { status: 502 });
  }
}

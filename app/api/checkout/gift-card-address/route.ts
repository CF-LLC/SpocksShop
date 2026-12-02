import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { finalizeGiftCardCover, isOrderNumber } from "@/lib/gift-card/cover-order";
import { isSameOrigin } from "@/lib/same-origin";
import { publicUrl } from "@/lib/public-url";
import { siteOrigin } from "@/lib/stripe";

export const dynamic = "force-dynamic";

/** Saves the ship-to for a gift card that covered the Closet order. Does not run from the success page. */
export async function POST(request: Request) {
  if (!isSameOrigin(request)) return NextResponse.json({ error: "Bad origin." }, { status: 403 });
  const body = (await request.json().catch(() => null)) as { orderNumber?: unknown; address?: unknown } | null;
  const orderNumber = typeof body?.orderNumber === "string" ? body.orderNumber.trim() : "";
  if (!isOrderNumber(orderNumber)) return NextResponse.json({ error: "We couldn't find that checkout." }, { status: 404 });
  const origin = siteOrigin(process.env, publicUrl(request, "/").origin);
  if (!origin) return NextResponse.json({ error: "Checkout is temporarily unavailable." }, { status: 503 });
  try {
    const result = await finalizeGiftCardCover(db, { orderNumber, address: body?.address, origin });
    if (!result.ok) {
      const status = result.status === "missing" ? 404 : result.released ? 409 : 400;
      return NextResponse.json({ error: result.error ?? "Enter a complete US shipping address." }, { status });
    }
    const url = `${origin}/checkout/success?order=${encodeURIComponent(result.orderNumber)}`;
    return NextResponse.json({ url, status: result.status });
  } catch (error) {
    console.error("gift card address failed", error instanceof Error ? error.message : error);
    return NextResponse.json({ error: "We couldn't save that address. Nothing was finalized." }, { status: 500 });
  }
}

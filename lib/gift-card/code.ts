import { createCipheriv, createDecipheriv, createHash, randomBytes } from "crypto";

/** Crockford-like alphabet: no 0/O/1/I so a pasted code is unambiguous. 32 symbols. */
const ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

const CODE_BODY = /^SPK[ABCDEFGHJKLMNPQRSTUVWXYZ23456789]{26}$/;

/** 128 bits from crypto.randomBytes, encoded without modulo bias. Unguessable. */
export function generateGiftCode(): string {
  const bytes = randomBytes(16);
  let bits = 0;
  let value = 0;
  let raw = "";
  for (const byte of bytes) {
    value = (value << 8) | byte;
    bits += 8;
    while (bits >= 5) {
      bits -= 5;
      raw += ALPHABET[(value >> bits) & 31];
    }
  }
  if (bits > 0) raw += ALPHABET[(value << (5 - bits)) & 31];
  const body = raw.slice(0, 26);
  const groups = body.match(/.{1,4}/g) ?? [];
  return `SPK-${groups.join("-")}`;
}

/** Uppercase, drop spaces and dashes. Null when it is not one of our codes. */
export function normalizeGiftCode(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  const compact = raw.trim().toUpperCase().replace(/[\s-]+/g, "");
  return CODE_BODY.test(compact) ? compact : null;
}

export function hashGiftCode(normalized: string): string {
  return createHash("sha256").update(normalized).digest("hex");
}

export function giftCardCodeKey(env: Record<string, string | undefined>): Buffer | null {
  const raw = env.GIFT_CARD_CODE_KEY?.trim();
  if (!raw) return null;
  const key = Buffer.from(raw, "base64");
  return key.length === 32 ? key : null;
}

/** AES-256-GCM so a webhook retry can resend the same code. Cleared after a real send. */
export function encryptGiftCode(code: string, key: Buffer): string {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key, iv);
  const enc = Buffer.concat([cipher.update(code, "utf8"), cipher.final()]);
  const tag = cipher.getAuthTag();
  return Buffer.concat([iv, tag, enc]).toString("base64");
}

export function decryptGiftCode(payload: string, key: Buffer): string {
  const buf = Buffer.from(payload, "base64");
  const iv = buf.subarray(0, 12);
  const tag = buf.subarray(12, 28);
  const enc = buf.subarray(28);
  const decipher = createDecipheriv("aes-256-gcm", key, iv);
  decipher.setAuthTag(tag);
  return Buffer.concat([decipher.update(enc), decipher.final()]).toString("utf8");
}

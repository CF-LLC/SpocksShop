type Env = Record<string, string | undefined>;

/**
 * Current shop time. Production always uses the real clock.
 * SPOCKSHOP_NOW (ISO-8601) is a local preview override so screenshots can simulate a later date
 * without changing the deployed switch.
 */
export function shopNow(env: Env = process.env): Date {
  const raw = env.SPOCKSHOP_NOW?.trim();
  if (raw) {
    const parsed = new Date(raw);
    if (!Number.isNaN(parsed.getTime())) return parsed;
  }
  return new Date();
}

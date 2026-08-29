/**
 * Small dependency-free helpers shared across the design system.
 */

export type ClassValue =
  | string
  | number
  | null
  | false
  | undefined
  | ClassValue[]
  | Record<string, boolean | null | undefined>;

/**
 * `cn` — join conditional class names (a tiny clsx). No tailwind-merge, so
 * prefer non-conflicting classes; pass overrides last where they must win.
 */
export function cn(...inputs: ClassValue[]): string {
  const out: string[] = [];
  const walk = (value: ClassValue): void => {
    if (!value) return;
    if (typeof value === "string" || typeof value === "number") {
      out.push(String(value));
      return;
    }
    if (Array.isArray(value)) {
      value.forEach(walk);
      return;
    }
    if (typeof value === "object") {
      for (const key in value) {
        if (value[key]) out.push(key);
      }
    }
  };
  inputs.forEach(walk);
  return out.join(" ");
}

/**
 * Format integer pence as a GBP string, e.g. `1500` -> `"£15.00"`.
 * `compact` drops trailing `.00` (so `1500` -> `"£15"`, `1550` -> `"£15.50"`).
 */
export function formatMoney(
  pence: number,
  opts: { compact?: boolean; signed?: boolean; currency?: string } = {},
): string {
  const { compact = false, signed = false, currency = "GBP" } = opts;
  const symbol = currencySymbol(currency);
  const sign = pence < 0 ? "−" : signed ? "+" : "";
  const abs = Math.abs(pence);
  const whole = Math.floor(abs / 100);
  const frac = abs % 100;
  const groupedWhole = whole.toLocaleString("en-GB");
  if (compact && frac === 0) return `${sign}${symbol}${groupedWhole}`;
  return `${sign}${symbol}${groupedWhole}.${frac.toString().padStart(2, "0")}`;
}

export function currencySymbol(currency: string): string {
  switch (currency) {
    case "GBP":
      return "£";
    case "USD":
      return "$";
    case "EUR":
      return "€";
    default:
      return "";
  }
}

/** Initials for an avatar fallback, e.g. "Ada Lovelace" -> "AL". */
export function initials(name: string, max = 2): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "?";
  return parts
    .slice(0, max)
    .map((p) => p[0]!.toUpperCase())
    .join("");
}

/** Deterministic 0..(n-1) bucket from a string — for stable avatar hues, etc. */
export function hashBucket(input: string, buckets: number): number {
  let h = 0;
  for (let i = 0; i < input.length; i++) {
    h = (h << 5) - h + input.charCodeAt(i);
    h |= 0;
  }
  return Math.abs(h) % buckets;
}

/**
 * Mock credit-card helpers — pure, client-side, PAN-safe.
 *
 * CRITICAL SAFETY (WAVE2-FEATURES.md §B):
 * This is play money. No real charge ever happens. The full card number (PAN)
 * and CVC exist ONLY transiently in the deposit form's in-memory state while the
 * user types. They are NEVER persisted (no localStorage/cookies) and NEVER sent
 * to the server. These helpers validate the PAN client-side, then reduce it to
 * `{ brand, last4, expMonth, expYear }` — the only card data that leaves the form.
 */

export type CardBrand =
  | "visa"
  | "mastercard"
  | "amex"
  | "discover"
  | "diners"
  | "jcb"
  | "unionpay"
  | "unknown";

/** Human label for a detected brand. */
export const BRAND_LABEL: Record<CardBrand, string> = {
  visa: "Visa",
  mastercard: "Mastercard",
  amex: "American Express",
  discover: "Discover",
  diners: "Diners Club",
  jcb: "JCB",
  unionpay: "UnionPay",
  unknown: "Card",
};

/** Strip everything but digits from typed input. */
export function digitsOnly(value: string): string {
  return value.replace(/\D+/g, "");
}

/**
 * Detect the card brand from its IIN (leading digits). Best-effort — good enough
 * for a mock. Order matters where prefixes overlap.
 */
export function detectBrand(pan: string): CardBrand {
  const n = digitsOnly(pan);
  if (!n) return "unknown";
  if (/^4/.test(n)) return "visa";
  if (/^3[47]/.test(n)) return "amex";
  if (/^(5[1-5]|2(2[2-9]|[3-6]\d|7[01]|720))/.test(n)) return "mastercard";
  if (/^3(0[0-5]|[68])/.test(n)) return "diners";
  if (/^35(2[89]|[3-8]\d)/.test(n)) return "jcb";
  if (/^(6011|64[4-9]|65)/.test(n)) return "discover";
  if (/^62/.test(n)) return "unionpay";
  return "unknown";
}

/** Expected total PAN length(s) for a brand. */
export function brandPanLengths(brand: CardBrand): number[] {
  switch (brand) {
    case "amex":
    case "diners":
      return [15];
    case "unknown":
      return [13, 14, 15, 16, 17, 18, 19];
    default:
      return [16];
  }
}

/** Expected CVC length for a brand (Amex uses a 4-digit CID). */
export function brandCvcLength(brand: CardBrand): number {
  return brand === "amex" ? 4 : 3;
}

/**
 * Luhn (mod-10) checksum. Returns true only for a plausible 12–19 digit PAN
 * that passes the check.
 */
export function luhnValid(pan: string): boolean {
  const n = digitsOnly(pan);
  if (n.length < 12 || n.length > 19) return false;
  let sum = 0;
  let double = false;
  for (let i = n.length - 1; i >= 0; i--) {
    let d = n.charCodeAt(i) - 48;
    if (double) {
      d *= 2;
      if (d > 9) d -= 9;
    }
    sum += d;
    double = !double;
  }
  return sum % 10 === 0;
}

/** Last four digits of the PAN (the only PAN fragment we ever send/store). */
export function last4(pan: string): string {
  return digitsOnly(pan).slice(-4);
}

/**
 * Format a PAN for display as the user types (4-4-4-4, or 4-6-5 for Amex).
 * Never used for storage — purely a visual grouping of the transient input.
 */
export function formatCardNumber(value: string, brand: CardBrand): string {
  const n = digitsOnly(value).slice(0, brand === "amex" ? 15 : 16);
  const groups = brand === "amex" ? [4, 6, 5] : [4, 4, 4, 4];
  const out: string[] = [];
  let idx = 0;
  for (const size of groups) {
    if (idx >= n.length) break;
    out.push(n.slice(idx, idx + size));
    idx += size;
  }
  return out.join(" ");
}

/** Format expiry entry as MM / YY as the user types. */
export function formatExpiry(value: string): string {
  const n = digitsOnly(value).slice(0, 4);
  if (n.length <= 2) return n;
  return `${n.slice(0, 2)} / ${n.slice(2)}`;
}

export interface ParsedExpiry {
  /** 1–12 */
  month: number;
  /** 4-digit year, e.g. 2027 */
  year: number;
}

/**
 * Parse an MM/YY (or MM/YYYY) entry into { month, year:4-digit }. Returns null
 * when the shape is invalid.
 */
export function parseExpiry(value: string): ParsedExpiry | null {
  const n = digitsOnly(value);
  if (n.length !== 4 && n.length !== 6) return null;
  const month = Number(n.slice(0, 2));
  if (!Number.isInteger(month) || month < 1 || month > 12) return null;
  const rawYear = n.slice(2);
  const year = rawYear.length === 2 ? 2000 + Number(rawYear) : Number(rawYear);
  if (!Number.isInteger(year)) return null;
  return { month, year };
}

/** True when the given expiry is in the past relative to `now`. */
export function isExpiryPast(exp: ParsedExpiry, now: Date = new Date()): boolean {
  const curYear = now.getFullYear();
  const curMonth = now.getMonth() + 1; // 1-indexed
  if (exp.year < curYear) return true;
  if (exp.year === curYear && exp.month < curMonth) return true;
  // A card stays valid through the last day of its expiry month.
  return false;
}

export interface CardErrors {
  number?: string;
  name?: string;
  expiry?: string;
  cvc?: string;
}

export interface ValidCard {
  brand: CardBrand;
  last4: string;
  expMonth: number;
  expYear: number;
}

/**
 * Validate the transient card fields and, on success, return only the reduced,
 * non-sensitive descriptor ({ brand, last4, expMonth, expYear }). The full PAN
 * and CVC are consumed here and discarded — they are never returned.
 */
export function validateCard(input: {
  number: string;
  name: string;
  expiry: string;
  cvc: string;
}): { ok: true; card: ValidCard } | { ok: false; errors: CardErrors } {
  const errors: CardErrors = {};
  const brand = detectBrand(input.number);
  const pan = digitsOnly(input.number);

  if (!pan) {
    errors.number = "Enter your card number";
  } else if (!brandPanLengths(brand).includes(pan.length)) {
    errors.number = "Check the card number length";
  } else if (!luhnValid(pan)) {
    errors.number = "That card number looks invalid";
  }

  if (!input.name.trim()) {
    errors.name = "Enter the name on the card";
  }

  const exp = parseExpiry(input.expiry);
  if (!exp) {
    errors.expiry = "Use MM / YY";
  } else if (isExpiryPast(exp)) {
    errors.expiry = "That card has expired";
  }

  const cvc = digitsOnly(input.cvc);
  const cvcLen = brandCvcLength(brand);
  if (!cvc) {
    errors.cvc = "Enter the CVC";
  } else if (cvc.length !== cvcLen) {
    errors.cvc = `CVC must be ${cvcLen} digits`;
  }

  if (Object.keys(errors).length > 0 || !exp) {
    return { ok: false, errors };
  }

  return {
    ok: true,
    card: {
      brand,
      last4: pan.slice(-4),
      expMonth: exp.month,
      expYear: exp.year,
    },
  };
}

import { apiRequest } from "@/lib/api-client";

/**
 * NOTE: The backend limits contract is NOT confirmed. The shapes below are
 * documented assumptions. Fields are normalised at the read boundary so a
 * partial response degrades gracefully rather than crashing the page.
 *
 * Assumed endpoint: GET /user/limits
 * Response shape:
 *   { tier, currency, perTransaction, daily: { limit, used }, monthly: { limit, used } }
 */

export type UserTier = "basic" | "verified" | "premium";

export interface LimitPeriod {
  /** Maximum amount allowed in this period (in the account's base currency). */
  limit: number;
  /** Amount already consumed in this period. */
  used: number;
  /** Amount still available in this period. */
  remaining: number;
}

export interface UserLimits {
  /** The user's current KYC tier. */
  tier: UserTier;
  /** Per-transaction allowance, when the backend exposes one. */
  perTransaction: LimitPeriod | null;
  /** Daily withdrawal allowance. */
  daily: LimitPeriod;
  /** Monthly withdrawal allowance. */
  monthly: LimitPeriod;
  /** ISO 4217 currency code for all limit values. */
  currency: string;
}

const DEFAULT_DAILY_LIMIT = 500_000;
const DEFAULT_MONTHLY_LIMIT = 5_000_000;

function num(val: unknown, fallback = 0): number {
  if (typeof val === "number" && Number.isFinite(val)) return val;
  if (typeof val === "string") {
    const parsed = parseFloat(val);
    if (Number.isFinite(parsed)) return parsed;
  }
  return fallback;
}

function asRecord(value: unknown): Record<string, unknown> | null {
  return value && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;
}

function unwrapPayload(payload: unknown): Record<string, unknown> | null {
  const root = asRecord(payload);
  if (!root) return null;

  for (const key of ["data", "limits"]) {
    const nested = asRecord(root[key]);
    if (nested) {
      const hasLimitData =
        "daily" in nested ||
        "monthly" in nested ||
        "dailyLimit" in nested ||
        "daily_limit" in nested ||
        "monthlyLimit" in nested ||
        "monthly_limit" in nested;
      if (hasLimitData) return nested;
    }
  }

  return root;
}

function readFlatPeriod(
  record: Record<string, unknown>,
  prefix: "daily" | "monthly",
): Record<string, unknown> | null {
  const camelLimit = `${prefix}Limit`;
  const snakeLimit = `${prefix}_limit`;
  const camelUsed = `${prefix}Used`;
  const snakeUsed = `${prefix}_used`;

  const limit = record[camelLimit] ?? record[snakeLimit];
  const used = record[camelUsed] ?? record[snakeUsed];
  if (limit === undefined && used === undefined) return null;

  return { limit, used };
}

function normalisePeriod(
  raw: unknown,
  defaultLimit: number,
): LimitPeriod | null {
  const d = asRecord(raw);
  if (!d) return null;

  const limit = num(
    d.limit ?? d.max ?? d.maxAmount ?? d.max_amount,
    defaultLimit,
  );
  const used = Math.max(0, num(d.used ?? d.consumed ?? d.spent, 0));
  if (!Number.isFinite(limit) || limit <= 0) return null;

  const computedRemaining = Math.max(0, limit - used);
  const remainingRaw = d.remaining ?? d.available;
  const remaining =
    remainingRaw === undefined
      ? computedRemaining
      : Math.max(0, num(remainingRaw, computedRemaining));

  return { limit, used, remaining };
}

function normaliseTier(raw: unknown): UserTier {
  const s = typeof raw === "string" ? raw.toLowerCase() : "";
  if (s === "verified" || s === "premium") return s;
  return "basic";
}

function normaliseCurrency(raw: unknown): string {
  return typeof raw === "string" && raw.trim().length > 0
    ? raw.trim().toUpperCase()
    : "NGN";
}

export function normaliseUserLimits(payload: unknown): UserLimits | null {
  const d = unwrapPayload(payload);
  if (!d) return null;

  const dailyRaw = d.daily ?? readFlatPeriod(d, "daily");
  const monthlyRaw = d.monthly ?? readFlatPeriod(d, "monthly");

  const daily = normalisePeriod(dailyRaw, DEFAULT_DAILY_LIMIT);
  const monthly = normalisePeriod(monthlyRaw, DEFAULT_MONTHLY_LIMIT);

  // If neither period is present the backend returned something unexpected.
  if (!daily && !monthly) return null;

  const perTransactionRaw =
    d.perTransaction ??
    d.per_transaction ??
    d.perTransactionLimit ??
    d.per_transaction_limit;

  return {
    tier: normaliseTier(d.tier ?? d.userTier ?? d.user_tier),
    perTransaction: normalisePeriod(perTransactionRaw, 0),
    daily: daily ?? {
      limit: DEFAULT_DAILY_LIMIT,
      used: 0,
      remaining: DEFAULT_DAILY_LIMIT,
    },
    monthly: monthly ?? {
      limit: DEFAULT_MONTHLY_LIMIT,
      used: 0,
      remaining: DEFAULT_MONTHLY_LIMIT,
    },
    currency: normaliseCurrency(d.currency ?? d.currencyCode ?? d.currency_code),
  };
}

export async function fetchUserLimits(): Promise<UserLimits | null> {
  try {
    const data = await apiRequest<unknown>("/user/limits");
    return normaliseUserLimits(data);
  } catch {
    // If the endpoint is unreachable, return null so the indicator hides
    // rather than showing fabricated data.
    return null;
  }
}

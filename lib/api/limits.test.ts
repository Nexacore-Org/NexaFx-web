import { describe, expect, it } from "vitest";
import { normaliseUserLimits } from "./limits";

describe("normaliseUserLimits", () => {
  it("normalises a complete payload", () => {
    const limits = normaliseUserLimits({
      tier: "VERIFIED",
      currency: "usd",
      perTransaction: { limit: "1000", used: "250" },
      daily: { limit: "5000", used: "500", remaining: "4500" },
      monthly: { limit: 50000, used: 1250 },
    });

    expect(limits).toEqual({
      tier: "verified",
      currency: "USD",
      perTransaction: { limit: 1000, used: 250, remaining: 750 },
      daily: { limit: 5000, used: 500, remaining: 4500 },
      monthly: { limit: 50000, used: 1250, remaining: 48750 },
    });
  });

  it("accepts snake_case, flat and wrapped payloads", () => {
    const limits = normaliseUserLimits({
      data: {
        user_tier: "premium",
        currency_code: "ngn",
        per_transaction_limit: "200000",
        daily_limit: "1000000",
        daily_used: "100000",
        monthly_limit: "5000000",
        monthly_used: "400000",
      },
    });

    expect(limits).toEqual({
      tier: "premium",
      currency: "NGN",
      perTransaction: { limit: 200000, used: 0, remaining: 200000 },
      daily: { limit: 1000000, used: 100000, remaining: 900000 },
      monthly: { limit: 5000000, used: 400000, remaining: 4600000 },
    });
  });

  it("returns null for missing or non-object payloads", () => {
    expect(normaliseUserLimits(null)).toBeNull();
    expect(normaliseUserLimits(undefined)).toBeNull();
    expect(normaliseUserLimits("not-an-object")).toBeNull();
    expect(normaliseUserLimits([])).toBeNull();
    expect(normaliseUserLimits({})).toBeNull();
  });

  it("falls back safely when fields are malformed", () => {
    const limits = normaliseUserLimits({
      tier: "unknown-tier",
      currency: 123,
      perTransaction: "not-a-period",
      daily: { limit: "not-a-number", used: -50 },
      monthly: { limit: 0, used: 100 },
    });

    expect(limits).not.toBeNull();
    expect(limits?.tier).toBe("basic");
    expect(limits?.currency).toBe("NGN");
    expect(limits?.perTransaction).toBeNull();
    // Malformed limits fall back to the documented defaults instead of NaN.
    expect(limits?.daily).toEqual({
      limit: 500_000,
      used: 0,
      remaining: 500_000,
    });
    expect(limits?.monthly).toEqual({
      limit: 5_000_000,
      used: 0,
      remaining: 5_000_000,
    });
  });

  it("clamps remaining to zero when usage exceeds the limit", () => {
    const limits = normaliseUserLimits({
      daily: { limit: 100, used: 150 },
      monthly: { limit: 1000, used: 9999, remaining: -10 },
    });

    expect(limits?.daily.remaining).toBe(0);
    expect(limits?.monthly.remaining).toBe(0);
  });

  it("normalises only the monthly period when daily is absent", () => {
    const limits = normaliseUserLimits({
      monthly: { limit: 2500, used: 300 },
    });

    expect(limits?.monthly).toEqual({ limit: 2500, used: 300, remaining: 2200 });
    expect(limits?.daily).toEqual({
      limit: 500_000,
      used: 0,
      remaining: 500_000,
    });
  });
});

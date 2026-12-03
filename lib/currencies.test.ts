import { describe, it, expect } from "vitest";
import {
  currencies,
  getCurrency,
  formatCode,
  formatMoney,
  formatRate,
  parseAmount,
  compareAmounts,
  WITHDRAWAL_SUCCESS_CURRENCIES,
} from "./currencies";

describe("currencies registry and formatting", () => {
  it("resolves every registered currency case-insensitively including GBP", () => {
    const codes = ["NGN", "USD", "EUR", "GBP", "XLM", "USDC", "BTC", "ETH"];
    for (const code of codes) {
      const lower = getCurrency(code.toLowerCase());
      const upper = getCurrency(code);
      expect(lower).toBeDefined();
      expect(upper).toEqual(lower);
      expect(upper?.code).toBe(code);
    }
    expect(WITHDRAWAL_SUCCESS_CURRENCIES).toHaveLength(
      Object.keys(currencies).length,
    );
  });

  it("formats positive amounts for every supported currency", () => {
    expect(formatMoney(1234.5, "NGN")).toBe("₦1,234.50");
    expect(formatMoney(1234.5, "USD")).toBe("$1,234.50");
    expect(formatMoney(1234.5, "EUR")).toBe("€1,234.50");
    expect(formatMoney(1234.5, "GBP")).toBe("£1,234.50");
    expect(formatMoney(1234.5, "USDC")).toBe("USDC1,234.50");
    expect(formatMoney(0.1234567, "XLM")).toBe("XLM0.1234567");
    expect(formatMoney(0.12345678, "BTC")).toBe("₿0.12345678");
    expect(formatMoney(1.5, "ETH")).toBe("Ξ1.50");
  });

  it("formats negative amounts and string inputs accurately", () => {
    expect(formatMoney(-250.75, "GBP")).toBe("£-250.75");
    expect(formatMoney("-100.5", "USD")).toBe("$-100.50");
    expect(formatMoney("not-a-number", "EUR")).toBe("€0.00");
  });

  it("falls back cleanly for unknown currency codes", () => {
    expect(getCurrency("XYZ")).toBeUndefined();
    expect(formatCode("XYZ")).toBe("XYZ");
    expect(formatCode("GBP")).toBe("£");
    expect(formatMoney(500, "xyz")).toBe("500.00 XYZ");
    expect(formatMoney(-42.5, "unknown")).toBe("-42.50 UNKNOWN");
  });

  it("formats rates, parses strings, and compares amounts properly", () => {
    expect(formatRate(0.000645123)).toMatch(/^0[.,]000645123$/);
    expect(formatRate(0)).toBe("-");
    expect(formatRate(-5)).toBe("-");

    expect(parseAmount("12,34")).toBe(12.34);
    expect(parseAmount("-50.5")).toBe(-50.5);
    expect(parseAmount("")).toBe(0);
    expect(Number.isNaN(parseAmount("abc"))).toBe(true);

    expect(compareAmounts("100.50", 200)).toBe(-1);
    expect(compareAmounts(200, "100.50")).toBe(1);
    expect(compareAmounts("50.0", 50)).toBe(0);
  });
});

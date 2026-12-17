/**
 * #1385: lib/currencies.ts is the single currency registry and formatter.
 * This module keeps its old import path working and adds amount helpers.
 */
import { formatMoney as formatCurrency, type Currency } from "./currencies";

export { getCurrency } from "./currencies";
export type CurrencyInfo = Currency;

/** Bare amount (no symbol); invalid input renders as an em dash. */
export function formatMoney(
  amount: number | string,
  currencyCode: string,
  options: { compact?: boolean } = {},
): string {
  const numericAmount = typeof amount === "string" ? parseAmount(amount) : amount;
  if (isNaN(numericAmount)) return "—";
  return formatCurrency(numericAmount, currencyCode, { ...options, symbol: false });
}

/** Small rates need significant digits, not fixed currency decimals. */
export function formatRate(rate: number): string {
  if (!Number.isFinite(rate) || rate <= 0) return "—";
  return new Intl.NumberFormat(undefined, { maximumSignificantDigits: 6 }).format(rate);
}

export function parseAmount(input: string): number {
  if (!input) return 0;
  const cleaned = input.trim();
  if (!/^-?\d+([.,]\d+)?$/.test(cleaned)) return NaN;
  return Number(cleaned.replace(",", "."));
}

export function compareAmounts(a: number | string, b: number | string): number {
  const aNum = typeof a === "string" ? parseAmount(a) : a;
  const bNum = typeof b === "string" ? parseAmount(b) : b;
  if (aNum < bNum) return -1;
  if (aNum > bNum) return 1;
  return 0;
}

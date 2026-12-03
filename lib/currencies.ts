export interface Currency {
  code: string;
  name: string;
  symbol: string;
  decimals: number;
  type: "fiat" | "crypto";
  icon: string;
}

export const currencies: Record<string, Currency> = {
  ngn: {
    code: "NGN",
    name: "Nigerian Naira",
    symbol: "₦",
    decimals: 2,
    type: "fiat",
    icon: "/currencies/ngn.svg",
  },
  usd: {
    code: "USD",
    name: "US Dollar",
    symbol: "$",
    decimals: 2,
    type: "fiat",
    icon: "/currencies/usd.svg",
  },
  eur: {
    code: "EUR",
    name: "Euro",
    symbol: "€",
    decimals: 2,
    type: "fiat",
    icon: "/currencies/eur.svg",
  },
  gbp: {
    code: "GBP",
    name: "British Pound",
    symbol: "£",
    decimals: 2,
    type: "fiat",
    icon: "/currencies/gbp.svg",
  },
  xlm: {
    code: "XLM",
    name: "Stellar",
    symbol: "XLM",
    decimals: 7,
    type: "crypto",
    icon: "/currencies/xlm.svg",
  },
  usdc: {
    code: "USDC",
    name: "USD Coin",
    symbol: "USDC",
    decimals: 6,
    type: "crypto",
    icon: "/currencies/usdc.svg",
  },
  btc: {
    code: "BTC",
    name: "Bitcoin",
    symbol: "₿",
    decimals: 8,
    type: "crypto",
    icon: "/currencies/btc.svg",
  },
  eth: {
    code: "ETH",
    name: "Ethereum",
    symbol: "Ξ",
    decimals: 18,
    type: "crypto",
    icon: "/currencies/eth.svg",
  },
};

export function getCurrency(code: string): Currency | undefined {
  return currencies[code.toLowerCase()];
}

export function formatCode(code: string): string {
  const currency = getCurrency(code);
  return currency ? currency.symbol : code;
}

/**
 * Currencies supported for withdrawals. Derived from the canonical currency
 * registry so the success screen never references a non-existent constant.
 */
export const WITHDRAWAL_SUCCESS_CURRENCIES: Currency[] =
  Object.values(currencies);
export function formatMoney(
  amount: number | string,
  code: string,
  options: { locale?: string } = {},
): string {
  const currency = getCurrency(code);
  const numeric = typeof amount === "string" ? parseFloat(amount) : amount;
  const value = Number.isFinite(numeric) ? numeric : 0;
  const decimals = currency ? currency.decimals : 2;
  const formatted = value.toLocaleString(options.locale ?? "en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: decimals,
  });
  return currency
    ? `${currency.symbol}${formatted}`
    : `${formatted} ${code.toUpperCase()}`;
}

export function formatRate(rate: number): string {
  if (!Number.isFinite(rate) || rate <= 0) return "-";
  return new Intl.NumberFormat(undefined, {
    maximumSignificantDigits: 6,
  }).format(rate);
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

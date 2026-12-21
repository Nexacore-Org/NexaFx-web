/**
 * Content-Security-Policy builder.
 *
 * The policy ships as `Content-Security-Policy-Report-Only` first so that
 * violations are collected (see `app/api/csp-report/route.ts`) without
 * breaking the app. Once reports are clean it can be promoted to an
 * enforcing `Content-Security-Policy` header.
 *
 * Kept free of Next.js imports so it can be unit tested in isolation.
 */

export const CSP_HEADER = "Content-Security-Policy";
export const CSP_REPORT_ONLY_HEADER = "Content-Security-Policy-Report-Only";
export const CSP_REPORT_PATH = "/api/csp-report";
export const CSP_REPORT_GROUP = "csp-endpoint";

export const DEFAULT_API_URL = "https://nexafx-backend.onrender.com/v1";
export const DEFAULT_HORIZON_URL = "https://horizon.stellar.org";

/** MoonPay on-ramp widget, opened in an embedded window by the deposit flow. */
export const MOONPAY_ORIGINS = [
  "https://buy.moonpay.com",
  "https://buy-sandbox.moonpay.com",
] as const;

/** Remote image hosts, mirrored from `images.remotePatterns` in next.config.ts. */
export const IMAGE_ORIGINS = [
  "https://*.nexacore.org",
  "https://images.unsplash.com",
] as const;

export interface CspOptions {
  /** Per-request nonce (base64). Required: Next applies it to its inline scripts. */
  nonce: string;
  /** Backend API base URL; only its origin is used. */
  apiUrl?: string;
  /** Stellar Horizon base URL; only its origin is used. */
  horizonUrl?: string;
  /** Adds `'unsafe-eval'`, which React needs in development for error overlays. */
  isDev?: boolean;
  /** Path or URL that receives violation reports. */
  reportUri?: string;
}

/** Returns the origin of `url`, or `null` if it is missing or not http(s). */
export function toOrigin(url: string | undefined): string | null {
  if (!url) return null;
  try {
    const parsed = new URL(url);
    if (parsed.protocol !== "https:" && parsed.protocol !== "http:") return null;
    return parsed.origin;
  } catch {
    return null;
  }
}

function unique(values: Array<string | null | undefined>): string[] {
  return Array.from(new Set(values.filter((v): v is string => Boolean(v))));
}

/** Generates a fresh, unpredictable nonce for a single request. */
export function generateNonce(): string {
  const bytes = new Uint8Array(16);
  crypto.getRandomValues(bytes);
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary);
}

/** Directive map, exposed for tests and for later promotion to enforcing mode. */
export function buildCspDirectives(options: CspOptions): Record<string, string[]> {
  const { nonce, isDev = false, reportUri = CSP_REPORT_PATH } = options;
  const apiOrigin = toOrigin(options.apiUrl ?? DEFAULT_API_URL);
  const horizonOrigin = toOrigin(options.horizonUrl ?? DEFAULT_HORIZON_URL);

  return {
    "default-src": ["'self'"],
    "script-src": unique([
      "'self'",
      `'nonce-${nonce}'`,
      "'strict-dynamic'",
      isDev ? "'unsafe-eval'" : null,
    ]),
    // Tailwind/Radix and next/font emit inline style attributes, which nonces
    // cannot cover, so inline styles stay allowed.
    "style-src": ["'self'", "'unsafe-inline'"],
    "img-src": unique(["'self'", "data:", "blob:", ...IMAGE_ORIGINS]),
    // next/font/google self-hosts font files under /_next/static.
    "font-src": ["'self'", "data:"],
    "connect-src": unique(["'self'", apiOrigin, horizonOrigin]),
    "frame-src": [...MOONPAY_ORIGINS],
    "worker-src": ["'self'", "blob:"],
    "manifest-src": ["'self'"],
    "object-src": ["'none'"],
    "base-uri": ["'self'"],
    "form-action": ["'self'"],
    "frame-ancestors": ["'none'"],
    "report-uri": [reportUri],
    "report-to": [CSP_REPORT_GROUP],
  };
}

/** Serialises the policy into a single header value. */
export function buildCsp(options: CspOptions): string {
  return Object.entries(buildCspDirectives(options))
    .map(([directive, sources]) => `${directive} ${sources.join(" ")}`)
    .join("; ");
}

/** `Reporting-Endpoints` header value pairing with the `report-to` directive. */
export function buildReportingEndpoints(reportUri: string = CSP_REPORT_PATH): string {
  return `${CSP_REPORT_GROUP}="${reportUri}"`;
}

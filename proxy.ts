import { NextResponse, type NextRequest } from "next/server";
import {
  CSP_REPORT_ONLY_HEADER,
  buildCsp,
  buildReportingEndpoints,
  generateNonce,
} from "@/lib/security/csp";

/**
 * Attaches a per-request nonce and a report-only Content-Security-Policy.
 *
 * Next.js reads the nonce from the CSP header on the incoming request
 * (either `Content-Security-Policy` or `-Report-Only`) and applies it to its
 * own inline/framework scripts, so the same value goes on the request and
 * the response. `x-nonce` lets server components read it via `headers()`.
 */
export function proxy(request: NextRequest) {
  const nonce = generateNonce();
  const csp = buildCsp({
    nonce,
    apiUrl: process.env.NEXT_PUBLIC_API_URL,
    horizonUrl: process.env.NEXT_PUBLIC_HORIZON_URL,
    isDev: process.env.NODE_ENV === "development",
  });

  const requestHeaders = new Headers(request.headers);
  requestHeaders.set("x-nonce", nonce);
  requestHeaders.set(CSP_REPORT_ONLY_HEADER, csp);

  const response = NextResponse.next({ request: { headers: requestHeaders } });
  response.headers.set(CSP_REPORT_ONLY_HEADER, csp);
  response.headers.set("Reporting-Endpoints", buildReportingEndpoints());
  return response;
}

export const config = {
  matcher: [
    /*
     * All paths except API routes, static assets, image optimisation and the
     * favicon. Prefetches are skipped because they never execute scripts.
     */
    {
      source: "/((?!api|_next/static|_next/image|favicon.ico).*)",
      missing: [
        { type: "header", key: "next-router-prefetch" },
        { type: "header", key: "purpose", value: "prefetch" },
      ],
    },
  ],
};

// @vitest-environment node
import { afterEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import {
  CSP_REPORT_ONLY_HEADER,
  CSP_REPORT_PATH,
  buildCsp,
  buildCspDirectives,
  generateNonce,
  toOrigin,
} from "@/lib/security/csp";
import { proxy, config } from "../proxy";
import { POST, parseCspReports, scrubUri } from "../app/api/csp-report/route";

describe("buildCsp", () => {
  const nonce = "dGVzdC1ub25jZQ==";

  it("covers the app's real sources", () => {
    const d = buildCspDirectives({
      nonce,
      apiUrl: "https://api.example.com/v1",
      horizonUrl: "https://horizon-testnet.stellar.org",
    });

    expect(d["default-src"]).toEqual(["'self'"]);
    expect(d["script-src"]).toEqual(["'self'", `'nonce-${nonce}'`, "'strict-dynamic'"]);
    expect(d["connect-src"]).toEqual([
      "'self'",
      "https://api.example.com",
      "https://horizon-testnet.stellar.org",
    ]);
    expect(d["frame-src"]).toContain("https://buy.moonpay.com");
    expect(d["img-src"]).toEqual(
      expect.arrayContaining(["'self'", "https://*.nexacore.org", "https://images.unsplash.com"]),
    );
    expect(d["font-src"]).toEqual(["'self'", "data:"]);
    expect(d["object-src"]).toEqual(["'none'"]);
    expect(d["frame-ancestors"]).toEqual(["'none'"]);
    expect(d["report-uri"]).toEqual([CSP_REPORT_PATH]);
  });

  it("falls back to the default API and Horizon hosts", () => {
    const d = buildCspDirectives({ nonce });
    expect(d["connect-src"]).toEqual([
      "'self'",
      "https://nexafx-backend.onrender.com",
      "https://horizon.stellar.org",
    ]);
  });

  it("only allows unsafe-eval in development", () => {
    expect(buildCsp({ nonce })).not.toContain("'unsafe-eval'");
    expect(buildCsp({ nonce, isDev: true })).toContain("'unsafe-eval'");
  });

  it("serialises into a single header value", () => {
    const value = buildCsp({ nonce });
    expect(value).not.toMatch(/\n/);
    expect(value.startsWith("default-src 'self'; script-src 'self'")).toBe(true);
    expect(value).toContain(`report-uri ${CSP_REPORT_PATH}`);
  });

  it("ignores invalid URLs", () => {
    expect(toOrigin("not a url")).toBeNull();
    expect(toOrigin("javascript:alert(1)")).toBeNull();
    expect(buildCspDirectives({ nonce, apiUrl: "nope" })["connect-src"]).not.toContain("nope");
  });

  it("generates unique nonces", () => {
    const a = generateNonce();
    const b = generateNonce();
    expect(a).not.toEqual(b);
    expect(a).toMatch(/^[A-Za-z0-9+/]+=*$/);
  });
});

describe("proxy", () => {
  it("sets a report-only CSP with a per-request nonce", () => {
    const res = proxy(new NextRequest("http://localhost/dashboard"));

    expect(res.headers.get("Content-Security-Policy")).toBeNull();
    const header = res.headers.get(CSP_REPORT_ONLY_HEADER);
    expect(header).toBeTruthy();
    expect(header).toMatch(/script-src 'self' 'nonce-[A-Za-z0-9+/=]+' 'strict-dynamic'/);
    expect(res.headers.get("Reporting-Endpoints")).toContain(CSP_REPORT_PATH);

    // Next forwards the overridden request headers via this internal header.
    expect(res.headers.get("x-middleware-request-x-nonce")).toBeTruthy();
    expect(header).toContain(`'nonce-${res.headers.get("x-middleware-request-x-nonce")}'`);
  });

  it("uses a different nonce for every request", () => {
    const a = proxy(new NextRequest("http://localhost/")).headers.get(CSP_REPORT_ONLY_HEADER);
    const b = proxy(new NextRequest("http://localhost/")).headers.get(CSP_REPORT_ONLY_HEADER);
    expect(a).not.toEqual(b);
  });

  it("excludes API routes and static assets", () => {
    const source = config.matcher[0].source;
    expect(source).toContain("api");
    expect(source).toContain("_next/static");
    expect(source).toContain("_next/image");
  });
});

describe("POST /api/csp-report", () => {
  afterEach(() => vi.restoreAllMocks());

  const post = (body: string, type = "application/csp-report") =>
    POST(
      new Request("http://localhost/api/csp-report", {
        method: "POST",
        headers: { "content-type": type },
        body,
      }),
    );

  it("logs legacy report-uri payloads and returns 204", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const res = await post(
      JSON.stringify({
        "csp-report": {
          "document-uri": "https://app.nexafx.com/dashboard?token=secret",
          "blocked-uri": "https://evil.example.com/x.js?a=1",
          "violated-directive": "script-src-elem",
          "effective-directive": "script-src-elem",
          disposition: "report",
        },
      }),
    );

    expect(res.status).toBe(204);
    expect(warn).toHaveBeenCalledTimes(1);
    const logged = String(warn.mock.calls[0][1]);
    expect(logged).toContain("https://evil.example.com/x.js");
    expect(logged).not.toContain("secret");
  });

  it("accepts Reporting API payloads", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const res = await post(
      JSON.stringify([
        {
          type: "csp-violation",
          body: { documentURL: "https://app.nexafx.com/", blockedURL: "inline", effectiveDirective: "script-src" },
        },
      ]),
      "application/reports+json",
    );
    expect(res.status).toBe(204);
    expect(warn).toHaveBeenCalledTimes(1);
  });

  it("rejects malformed and empty payloads", async () => {
    vi.spyOn(console, "warn").mockImplementation(() => {});
    expect((await post("not json")).status).toBe(400);
    expect((await post(JSON.stringify({ foo: 1 }))).status).toBe(400);
  });

  it("rejects oversized payloads", async () => {
    const res = await post("x".repeat(20 * 1024));
    expect(res.status).toBe(413);
  });

  it("scrubs query strings from URIs", () => {
    expect(scrubUri("https://a.com/p?q=1#h")).toBe("https://a.com/p");
    expect(scrubUri("inline")).toBe("inline");
    expect(parseCspReports([{ type: "deprecation", body: {} }])).toEqual([]);
  });
});

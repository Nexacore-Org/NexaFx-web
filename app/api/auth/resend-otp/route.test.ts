// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { POST } from "./route";

function request(body: unknown) {
  return new Request("http://localhost/api/auth/resend-otp", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
}

describe("POST /api/auth/resend-otp", () => {
  beforeEach(() => {
    vi.stubEnv("AUTH_API_URL", "https://auth.test");
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
  });

  it("rejects an invalid email without calling upstream", async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);

    const res = await POST(request({ email: "not-an-email" }));

    expect(res.status).toBe(400);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("returns 503 when AUTH_API_URL is missing", async () => {
    vi.stubEnv("AUTH_API_URL", "");
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);

    const res = await POST(request({ email: "user@example.com" }));

    expect(res.status).toBe(503);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("proxies to the auth backend with a timeout", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValue(new Response(null, { status: 200 }));
    vi.stubGlobal("fetch", fetchMock);

    const res = await POST(request({ email: "user@example.com" }));

    expect(fetchMock).toHaveBeenCalledWith(
      "https://auth.test/auth/resend-otp",
      expect.objectContaining({
        method: "POST",
        body: JSON.stringify({ email: "user@example.com" }),
        signal: expect.anything(),
      }),
    );
    expect(res.status).toBe(200);
  });

  it("returns the same response whether or not the account exists", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(new Response(null, { status: 200 }))
      .mockResolvedValueOnce(new Response(null, { status: 404 }));
    vi.stubGlobal("fetch", fetchMock);

    const known = await POST(request({ email: "known@example.com" }));
    const unknown = await POST(request({ email: "unknown@example.com" }));

    expect(known.status).toBe(200);
    expect(unknown.status).toBe(200);
    await expect(known.json()).resolves.toEqual(await unknown.json());
  });

  it("forwards a 429 with the server retry time", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(
        new Response(null, {
          status: 429,
          headers: { "Retry-After": "42" },
        }),
      ),
    );

    const res = await POST(request({ email: "user@example.com" }));

    expect(res.status).toBe(429);
    expect(res.headers.get("Retry-After")).toBe("42");
  });

  it("returns 503 when upstream is unavailable", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockRejectedValue(new Error("network down")),
    );

    const res = await POST(request({ email: "user@example.com" }));

    expect(res.status).toBe(503);
  });
});

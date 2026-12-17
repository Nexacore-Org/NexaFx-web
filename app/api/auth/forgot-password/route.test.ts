// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { POST } from "./route";

function request(body: unknown) {
  return new Request("http://localhost/api/auth/forgot-password", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
}

describe("POST /api/auth/forgot-password", () => {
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
      "https://auth.test/auth/forgot-password",
      expect.objectContaining({
        method: "POST",
        body: JSON.stringify({ email: "user@example.com" }),
        signal: expect.anything(),
      }),
    );
    expect(res.status).toBe(200);
  });

  it("gives identical responses for known and unknown emails", async () => {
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

  it("does not reveal upstream errors", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(new Response(null, { status: 500 })),
    );

    const res = await POST(request({ email: "user@example.com" }));

    expect(res.status).toBe(200);
    await expect(res.json()).resolves.toMatchObject({
      message: expect.stringContaining("If an account exists"),
    });
  });

  it("forwards a 429 with the server retry time", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(
        new Response(null, {
          status: 429,
          headers: { "Retry-After": "30" },
        }),
      ),
    );

    const res = await POST(request({ email: "user@example.com" }));

    expect(res.status).toBe(429);
    expect(res.headers.get("Retry-After")).toBe("30");
  });

  it("returns the generic response when upstream is unreachable", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockRejectedValue(new Error("network down")),
    );

    const res = await POST(request({ email: "user@example.com" }));

    expect(res.status).toBe(200);
    await expect(res.json()).resolves.toMatchObject({
      message: expect.stringContaining("If an account exists"),
    });
  });
});

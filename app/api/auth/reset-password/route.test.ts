// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { POST } from "./route";

function request(body: unknown) {
  return new Request("http://localhost/api/auth/reset-password", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
}

describe("POST /api/auth/reset-password", () => {
  beforeEach(() => {
    vi.stubEnv("AUTH_API_URL", "https://auth.test");
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
  });

  it("resets the password with a valid token and strong password", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValue(new Response(null, { status: 200 }));
    vi.stubGlobal("fetch", fetchMock);

    const res = await POST(
      request({ token: "reset-token", password: "password123" }),
    );

    expect(fetchMock).toHaveBeenCalledWith(
      "https://auth.test/auth/reset-password",
      expect.objectContaining({
        method: "POST",
        body: JSON.stringify({
          token: "reset-token",
          password: "password123",
        }),
        signal: expect.anything(),
      }),
    );
    expect(res.status).toBe(200);
    await expect(res.json()).resolves.toEqual({ success: true });
  });

  it("rejects weak passwords server-side", async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);

    const res = await POST(
      request({ token: "reset-token", password: "short" }),
    );

    expect(res.status).toBe(400);
    await expect(res.json()).resolves.toMatchObject({
      code: "WEAK_PASSWORD",
    });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("requires both a token and a password", async () => {
    const res = await POST(request({ token: "", password: "password123" }));

    expect(res.status).toBe(400);
    await expect(res.json()).resolves.toMatchObject({
      code: "INVALID_REQUEST",
    });
  });

  it("maps an invalid or expired token to a stable code", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(new Response(null, { status: 401 })),
    );

    const res = await POST(
      request({ token: "expired-token", password: "password123" }),
    );

    expect(res.status).toBe(400);
    await expect(res.json()).resolves.toMatchObject({
      code: "INVALID_TOKEN",
    });
  });

  it("returns 503 when AUTH_API_URL is missing", async () => {
    vi.stubEnv("AUTH_API_URL", "");
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);

    const res = await POST(
      request({ token: "reset-token", password: "password123" }),
    );

    expect(res.status).toBe(503);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("forwards a 429 with the server retry time", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(
        new Response(null, {
          status: 429,
          headers: { "Retry-After": "15" },
        }),
      ),
    );

    const res = await POST(
      request({ token: "reset-token", password: "password123" }),
    );

    expect(res.status).toBe(429);
    expect(res.headers.get("Retry-After")).toBe("15");
  });
});

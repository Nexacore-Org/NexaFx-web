// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const { cookies, setSessionCookie, deleteSessionCookie } = vi.hoisted(() => ({
  cookies: vi.fn(),
  setSessionCookie: vi.fn(),
  deleteSessionCookie: vi.fn(),
}));

vi.mock("next/headers", () => ({ cookies }));
vi.mock("@/app/api/auth/lib/session", () => ({
  setSessionCookie,
  deleteSessionCookie,
}));

import { POST } from "./route";

describe("POST /api/auth/refresh", () => {
  beforeEach(() => {
    cookies.mockReset();
    setSessionCookie.mockReset();
    deleteSessionCookie.mockReset();
    cookies.mockResolvedValue({
      get: vi.fn(() => ({ value: "old-session-token" })),
    });
    vi.stubEnv("AUTH_API_URL", "https://auth.test");
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
  });

  it("returns 503 with a stable code when AUTH_API_URL is missing", async () => {
    vi.stubEnv("AUTH_API_URL", "");
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);

    const res = await POST();

    expect(res.status).toBe(503);
    await expect(res.json()).resolves.toMatchObject({
      code: "SERVICE_UNAVAILABLE",
    });
    expect(fetchMock).not.toHaveBeenCalled();
    expect(cookies).not.toHaveBeenCalled();
  });

  it("refreshes and stores the session cookie on success", async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({
          sessionToken: "new-session-token",
          expiresIn: 3600,
          user: { id: "u1", email: "ada@example.com" },
        }),
        { status: 200, headers: { "Content-Type": "application/json" } },
      ),
    );
    vi.stubGlobal("fetch", fetchMock);

    const res = await POST();

    expect(fetchMock).toHaveBeenCalledWith(
      "https://auth.test/auth/refresh",
      expect.objectContaining({
        method: "POST",
        headers: expect.objectContaining({
          Cookie: "session=old-session-token",
        }),
        signal: expect.anything(),
      }),
    );
    expect(setSessionCookie).toHaveBeenCalledWith(
      "new-session-token",
      expect.objectContaining({ httpOnly: true, maxAge: 3600 }),
    );
    expect(deleteSessionCookie).not.toHaveBeenCalled();
    expect(res.status).toBe(200);
    await expect(res.json()).resolves.toEqual({
      user: { id: "u1", email: "ada@example.com" },
    });
  });

  it("clears the cookie and returns 401 when upstream rejects the refresh", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(new Response(null, { status: 401 })),
    );

    const res = await POST();

    expect(deleteSessionCookie).toHaveBeenCalledTimes(1);
    expect(setSessionCookie).not.toHaveBeenCalled();
    expect(res.status).toBe(401);
  });
});

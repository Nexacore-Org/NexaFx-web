// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const { getSessionCookie } = vi.hoisted(() => ({
  getSessionCookie: vi.fn(),
}));

vi.mock("@/app/api/auth/lib/session", () => ({
  getSessionCookie,
}));

import { GET } from "./route";

describe("GET /api/notifications", () => {
  beforeEach(() => {
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("E2E_MOCK", "");
    vi.stubEnv("NEXT_PUBLIC_API_URL", "https://api.example.test/v1");
    getSessionCookie.mockReset().mockResolvedValue("session-token");
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
  });

  it("returns seeded notifications only in mock mode", async () => {
    vi.stubEnv("E2E_MOCK", "1");
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);

    const response = await GET();

    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toMatchObject({
      notifications: expect.arrayContaining([
        expect.objectContaining({ id: "ntf-1001" }),
      ]),
    });
    expect(getSessionCookie).not.toHaveBeenCalled();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("returns 503 when the API backend is not configured", async () => {
    vi.stubEnv("NEXT_PUBLIC_API_URL", "");
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);

    const response = await GET();

    expect(response.status).toBe(503);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("requires a session before contacting the backend", async () => {
    getSessionCookie.mockResolvedValue(undefined);
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);

    const response = await GET();

    expect(response.status).toBe(401);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it(
    "forwards the session and applies a timeout to the backend request",
    async () => {
      const fetchMock = vi
        .fn()
        .mockResolvedValue(Response.json({ notifications: [] }));
      vi.stubGlobal("fetch", fetchMock);

      const response = await GET();

      expect(response.status).toBe(200);
      expect(fetchMock).toHaveBeenCalledWith(
        "https://api.example.test/v1/notifications",
        expect.objectContaining({
          headers: {
            Accept: "application/json",
            Authorization: "Bearer session-token",
          },
          cache: "no-store",
          signal: expect.any(AbortSignal),
        }),
      );
    },
  );

  it("maps backend and network failures to explicit errors", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(new Response(null, { status: 500 })),
    );
    const backendFailure = await GET();
    expect(backendFailure.status).toBe(502);

    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new Error("offline")));
    const response = await GET();

    expect(response.status).toBe(503);
    await expect(response.json()).resolves.toMatchObject({
      code: "SERVICE_UNAVAILABLE",
    });
  });
});

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const { getSessionCookieMock, getAuthApiUrlMock } = vi.hoisted(() => ({
  getSessionCookieMock: vi.fn<() => Promise<string | undefined>>(),
  getAuthApiUrlMock: vi.fn<() => string | null>(),
}));

vi.mock("@/app/api/auth/lib/session", () => ({
  getSessionCookie: getSessionCookieMock,
}));

vi.mock("@/lib/server-env", () => ({
  getAuthApiUrl: getAuthApiUrlMock,
}));

import { PATCH } from "../app/api/profile/route";

function makePatch(body: unknown) {
  return new Request("http://localhost/api/profile", {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
}

describe("PATCH /api/profile", () => {
  const originalFetch = global.fetch;

  beforeEach(() => {
    getSessionCookieMock.mockReset();
    getAuthApiUrlMock.mockReset();
    global.fetch = vi.fn();
  });

  afterEach(() => {
    global.fetch = originalFetch;
  });

  it("returns 401 without a session and does not call upstream", async () => {
    getSessionCookieMock.mockResolvedValue(undefined);

    const res = await PATCH(makePatch({ firstName: "Grace" }));

    expect(res.status).toBe(401);
    expect(global.fetch).not.toHaveBeenCalled();
  });

  it("validates the body and rejects invalid phone values", async () => {
    getSessionCookieMock.mockResolvedValue("session-token");
    getAuthApiUrlMock.mockReturnValue("https://auth.internal");

    const res = await PATCH(
      makePatch({ firstName: "Grace", phone: "not a phone!" }),
    );

    expect(res.status).toBe(422);
    expect(global.fetch).not.toHaveBeenCalled();
  });

  it("proxies a valid patch with the session bearer token and timeout", async () => {
    getSessionCookieMock.mockResolvedValue("session-token");
    getAuthApiUrlMock.mockReturnValue("https://auth.internal");
    global.fetch = vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({
          user: {
            id: "user-1",
            email: "grace@example.com",
            firstName: "Grace",
            lastName: "Hopper",
            phone: "+1 555 0100",
          },
        }),
        {
          status: 200,
          headers: { "Content-Type": "application/json" },
        },
      ),
    );

    const res = await PATCH(
      makePatch({
        firstName: "Grace",
        lastName: "Hopper",
        phone: "+1 555 0100",
      }),
    );
    const json = await res.json();

    expect(res.status).toBe(200);
    expect(global.fetch).toHaveBeenCalledWith(
      "https://auth.internal/auth/profile",
      expect.objectContaining({
        method: "PATCH",
        headers: expect.objectContaining({
          Authorization: "Bearer session-token",
        }),
        signal: expect.anything(),
      }),
    );
    expect(json.user.email).toBe("grace@example.com");
  });
});

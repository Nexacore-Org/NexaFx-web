import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const { deleteSessionCookieMock, getAuthApiUrlMock } = vi.hoisted(() => ({
  deleteSessionCookieMock: vi.fn(),
  getAuthApiUrlMock: vi.fn<() => string | null>(),
}));

vi.mock("@/app/api/auth/lib/session", () => ({
  deleteSessionCookie: deleteSessionCookieMock,
}));

vi.mock("@/lib/server-env", () => ({
  getAuthApiUrl: getAuthApiUrlMock,
}));

import { POST } from "../app/api/auth/logout/route";

function makeRequest() {
  return new Request("http://localhost/api/auth/logout", {
    method: "POST",
    headers: { cookie: "session=secret-token" },
  });
}

describe("POST /api/auth/logout", () => {
  const originalFetch = global.fetch;

  beforeEach(() => {
    deleteSessionCookieMock.mockReset().mockResolvedValue(undefined);
    getAuthApiUrlMock.mockReset();
    vi.restoreAllMocks();
  });

  afterEach(() => {
    global.fetch = originalFetch;
  });

  it("does not call any upstream when the auth URL is unset", async () => {
    getAuthApiUrlMock.mockReturnValue(null);
    global.fetch = vi.fn();

    const res = await POST(makeRequest());
    const json = await res.json();

    expect(global.fetch).not.toHaveBeenCalled();
    expect(deleteSessionCookieMock).toHaveBeenCalledTimes(1);
    expect(res.status).toBe(200);
    expect(json).toEqual({ success: true });
  });

  it("revokes the session upstream when the auth URL is configured", async () => {
    getAuthApiUrlMock.mockReturnValue("https://auth.internal");
    global.fetch = vi.fn().mockResolvedValue(new Response(null, { status: 204 }));

    const res = await POST(makeRequest());

    expect(global.fetch).toHaveBeenCalledWith(
      "https://auth.internal/auth/revoke",
      expect.objectContaining({ method: "POST" }),
    );
    expect(deleteSessionCookieMock).toHaveBeenCalledTimes(1);
    expect(res.status).toBe(200);
  });
});

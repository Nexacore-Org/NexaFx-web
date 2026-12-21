import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, render } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { apiRequest } from "@/lib/api-client";

import { AuthProvider } from "./auth-provider";

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
  usePathname: () => "/",
}));

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("AuthProvider 401 handling", () => {
  it("shares one refresh between concurrent 401s, then retries", async () => {
    let refreshed = false;
    const fetchMock = vi.fn(async (input: string | URL | Request) => {
      const url = String(input);
      if (url.endsWith("/api/auth/refresh")) {
        refreshed = true;
        return new Response(null, { status: 200 });
      }
      if (url.endsWith("/api/auth/profile")) {
        return Response.json({ user: null });
      }
      return Response.json({ ok: true }, { status: refreshed ? 200 : 401 });
    });
    vi.stubGlobal("fetch", fetchMock);

    render(
      <QueryClientProvider client={new QueryClient()}>
        <AuthProvider>app</AuthProvider>
      </QueryClientProvider>,
    );

    await expect(
      Promise.all([apiRequest("/api/a"), apiRequest("/api/b")]),
    ).resolves.toEqual([{ ok: true }, { ok: true }]);
    expect(
      fetchMock.mock.calls.filter(([url]) => String(url).includes("refresh")),
    ).toHaveLength(1);
  });
});

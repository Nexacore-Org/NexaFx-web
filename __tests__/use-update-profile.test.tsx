import type { ReactNode } from "react";
import { act, cleanup, renderHook, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const { mockUser, setUserMock } = vi.hoisted(() => {
  const user = {
    id: "user-1",
    email: "ada@example.com",
    firstName: "Ada",
    lastName: "Lovelace",
  };
  return {
    mockUser: user,
    setUserMock: vi.fn(),
  };
});

vi.mock("@/components/providers/auth-provider", () => ({
  useAuth: () => ({
    user: mockUser,
    setUser: setUserMock,
  }),
}));

import { useUpdateProfile } from "@/hooks/use-update-profile";

function createWrapper() {
  const queryClient = new QueryClient({
    defaultOptions: { mutations: { retry: false }, queries: { retry: false } },
  });
  return function Wrapper({ children }: { children: ReactNode }) {
    return (
      <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
    );
  };
}

describe("useUpdateProfile", () => {
  const originalFetch = global.fetch;

  beforeEach(() => {
    setUserMock.mockReset();
    global.fetch = vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({
          user: {
            firstName: "Grace",
            lastName: "Hopper",
          },
        }),
        {
          status: 200,
          headers: { "Content-Type": "application/json" },
        },
      ),
    );
  });

  afterEach(() => {
    cleanup();
    global.fetch = originalFetch;
  });

  it("merges the response into the existing user so id and email survive", async () => {
    const { result } = renderHook(() => useUpdateProfile(), {
      wrapper: createWrapper(),
    });

    await act(async () => {
      await result.current.mutateAsync({
        firstName: "Grace",
        lastName: "Hopper",
      });
    });

    await waitFor(() => expect(setUserMock).toHaveBeenCalledTimes(1));
    expect(setUserMock).toHaveBeenCalledWith({
      id: "user-1",
      email: "ada@example.com",
      firstName: "Grace",
      lastName: "Hopper",
    });
  });
});

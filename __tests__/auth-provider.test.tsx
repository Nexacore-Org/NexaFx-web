import { act, cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const { replaceMock, configureApiClientMock } = vi.hoisted(() => ({
  replaceMock: vi.fn(),
  configureApiClientMock: vi.fn(),
}));

vi.mock("next/navigation", () => ({
  useRouter: () => ({ replace: replaceMock }),
  usePathname: () => "/dashboard",
}));

vi.mock("@/lib/api-client-refresh", () => ({
  configureApiClient: configureApiClientMock,
}));

vi.mock("@/components/auth/session-expired-dialog", () => ({
  SessionExpiredDialog: () => null,
}));

import { AuthProvider, useAuth } from "@/components/providers/auth-provider";

const testUser = {
  id: "user-1",
  email: "ada@example.com",
  firstName: "Ada",
  lastName: "Lovelace",
};

function Probe() {
  const { user, status, logout, retry } = useAuth();
  return (
    <div>
      <span data-testid="status">{status}</span>
      <span data-testid="email">{user?.email ?? "none"}</span>
      <button type="button" onClick={() => void retry()}>
        Hook retry
      </button>
      <button type="button" onClick={() => void logout()}>
        Hook logout
      </button>
    </div>
  );
}

function renderProvider(queryClient?: QueryClient) {
  const client =
    queryClient ??
    new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });
  return {
    client,
    ...render(
      <QueryClientProvider client={client}>
        <AuthProvider>
          <Probe />
        </AuthProvider>
      </QueryClientProvider>,
    ),
  };
}

describe("AuthProvider", () => {
  const originalFetch = global.fetch;

  beforeEach(() => {
    replaceMock.mockReset();
    configureApiClientMock.mockReset();
    vi.restoreAllMocks();
  });

  afterEach(() => {
    cleanup();
    global.fetch = originalFetch;
  });

  it("shows an offline banner instead of signing out on a network failure, then retries", async () => {
    const fetchMock = vi
      .fn()
      .mockRejectedValueOnce(new Error("network down"))
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ user: testUser }), {
          status: 200,
          headers: { "Content-Type": "application/json" },
        }),
      );
    global.fetch = fetchMock;

    renderProvider();

    await waitFor(() =>
      expect(screen.getByTestId("status")).toHaveTextContent("error"),
    );
    expect(screen.getByRole("alert")).toHaveTextContent(/offline/i);
    expect(replaceMock).not.toHaveBeenCalled();

    await userEvent
      .setup()
      .click(screen.getByRole("button", { name: "Retry" }));

    await waitFor(() =>
      expect(screen.getByTestId("status")).toHaveTextContent("authenticated"),
    );
    expect(screen.getByTestId("email")).toHaveTextContent("ada@example.com");
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    expect(replaceMock).not.toHaveBeenCalled();
  });

  it("treats only a 401 as unauthenticated", async () => {
    global.fetch = vi.fn().mockResolvedValue(new Response(null, { status: 401 }));

    renderProvider();

    await waitFor(() =>
      expect(screen.getByTestId("status")).toHaveTextContent("unauthenticated"),
    );
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    expect(replaceMock).not.toHaveBeenCalled();
  });

  it("waits for logout to resolve before clearing the cache and redirecting", async () => {
    let resolveLogout: (response: Response) => void = () => {};
    const logoutPromise = new Promise<Response>((resolve) => {
      resolveLogout = resolve;
    });
    global.fetch = vi
      .fn()
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ user: testUser }), {
          status: 200,
          headers: { "Content-Type": "application/json" },
        }),
      )
      .mockReturnValueOnce(logoutPromise);

    const client = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });
    client.setQueryData(["balances"], { available: "100" });
    renderProvider(client);

    await waitFor(() =>
      expect(screen.getByTestId("status")).toHaveTextContent("authenticated"),
    );

    await userEvent
      .setup()
      .click(screen.getByRole("button", { name: "Hook logout" }));

    expect(replaceMock).not.toHaveBeenCalled();
    expect(client.getQueryData(["balances"])).toEqual({ available: "100" });

    await act(async () => {
      resolveLogout(new Response(JSON.stringify({ success: true }), { status: 200 }));
      await logoutPromise;
    });

    await waitFor(() => expect(replaceMock).toHaveBeenCalledWith("/login"));
    expect(screen.getByTestId("status")).toHaveTextContent("unauthenticated");
    expect(client.getQueryData(["balances"])).toBeUndefined();
  });
});

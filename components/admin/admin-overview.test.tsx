import { describe, expect, it, vi, beforeEach } from "vitest";
import { render, screen, waitFor, within } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";

vi.mock("@/lib/api/admin", () => ({ getAdminOverviewMetric: vi.fn() }));
import { getAdminOverviewMetric } from "@/lib/api/admin";
import AdminOverview from "./admin-overview";

const mock = vi.mocked(getAdminOverviewMetric);

function renderOverview() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <AdminOverview />
    </QueryClientProvider>,
  );
}

beforeEach(() => mock.mockReset());

describe("AdminOverview", () => {
  it("shows loading states first", () => {
    mock.mockReturnValue(new Promise(() => {}));
    renderOverview();
    expect(screen.getAllByRole("status")).toHaveLength(4);
  });

  it("renders counts, unavailable and error states per card", async () => {
    mock.mockImplementation(async (key) => {
      if (key === "users") return { key, value: 1250 };
      if (key === "transactionsToday") return { key, value: 0 };
      if (key === "openDisputes") return { key, value: null };
      throw new Error("boom");
    });
    renderOverview();

    await waitFor(() => expect(screen.queryAllByRole("status")).toHaveLength(0));
    expect(within(screen.getByTestId("overview-users")).getByText("1,250")).toBeTruthy();
    expect(within(screen.getByTestId("overview-transactionsToday")).getByText("0")).toBeTruthy();
    expect(within(screen.getByTestId("overview-openDisputes")).getByText("Unavailable")).toBeTruthy();
    expect(within(screen.getByTestId("overview-pendingKyc")).getByRole("alert")).toBeTruthy();
  });

  it("links each card to its admin screen", () => {
    mock.mockReturnValue(new Promise(() => {}));
    renderOverview();
    const hrefs = screen.getAllByRole("link").map((a) => a.getAttribute("href"));
    expect(hrefs).toEqual(["/admin/users", "/admin/transactions", "/admin/disputes", "/admin/kyc"]);
  });
});

/**
 * Tests for ExportButton.
 *
 * Issue #1418: The export request must carry the active filters passed as
 * props, so the CSV contains only the rows that match the on-screen filters.
 */

import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ExportButton } from "./export-button";
import type { TransactionsQuery } from "@/lib/api/transactions";

// ---------------------------------------------------------------------------
// Mock fetchTransactions
// ---------------------------------------------------------------------------

const mockFetchTransactions = vi.fn();

vi.mock("@/lib/api/transactions", () => ({
  fetchTransactions: (...args: unknown[]) => mockFetchTransactions(...args),
}));

// ---------------------------------------------------------------------------
// Mock notify so it doesn't dispatch DOM events in jsdom
// ---------------------------------------------------------------------------

vi.mock("@/lib/notify", () => ({
  notify: { info: vi.fn(), success: vi.fn(), error: vi.fn() },
}));

// ---------------------------------------------------------------------------
// Mock downloadCsv to avoid Blob / URL.createObjectURL in jsdom
// ---------------------------------------------------------------------------

vi.mock("@/lib/csv", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/csv")>();
  return {
    ...actual,
    downloadCsv: vi.fn(),
  };
});

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function makeTransaction(id: string) {
  return {
    id,
    type: "deposit" as const,
    status: "completed" as const,
    sourceAmount: 100,
    sourceCurrency: "NGN",
    createdAt: "2024-01-15T10:00:00Z",
  };
}

beforeEach(() => {
  mockFetchTransactions.mockResolvedValue({
    transactions: [makeTransaction("tx-1")],
    nextCursor: null,
  });
});

afterEach(() => {
  cleanup();
  vi.resetAllMocks();
});

// ---------------------------------------------------------------------------
// Tests
// ---------------------------------------------------------------------------

describe("ExportButton – filter propagation (#1418)", () => {
  it("calls fetchTransactions with the query props when clicked", async () => {
    const query: Omit<TransactionsQuery, "cursor" | "limit"> = {
      type: "deposit",
      status: "completed",
      currency: "NGN",
      search: "alice",
      dateFrom: "2024-01-01",
      dateTo: "2024-01-31",
    };

    render(
      <ExportButton
        query={query}
        dateRange={{ from: "2024-01-01", to: "2024-01-31" }}
      />,
    );

    await userEvent.click(screen.getByRole("button", { name: /export/i }));

    await waitFor(() => {
      expect(mockFetchTransactions).toHaveBeenCalled();
    });

    const calledWith: TransactionsQuery =
      mockFetchTransactions.mock.calls[0][0];

    expect(calledWith.type).toBe("deposit");
    expect(calledWith.status).toBe("completed");
    expect(calledWith.currency).toBe("NGN");
    expect(calledWith.search).toBe("alice");
    expect(calledWith.dateFrom).toBe("2024-01-01");
    expect(calledWith.dateTo).toBe("2024-01-31");
  });

  it("calls fetchTransactions with no filters when no query prop is passed", async () => {
    render(<ExportButton />);

    await userEvent.click(screen.getByRole("button", { name: /export/i }));

    await waitFor(() => {
      expect(mockFetchTransactions).toHaveBeenCalled();
    });

    const calledWith: TransactionsQuery =
      mockFetchTransactions.mock.calls[0][0];

    expect(calledWith.type).toBeUndefined();
    expect(calledWith.status).toBeUndefined();
    expect(calledWith.currency).toBeUndefined();
    expect(calledWith.search).toBeUndefined();
  });

  it("generates the filename from the dateRange prop", async () => {
    const { downloadCsv } = await import("@/lib/csv");

    render(
      <ExportButton
        query={{ dateFrom: "2024-01-01", dateTo: "2024-01-31" }}
        dateRange={{ from: "2024-01-01", to: "2024-01-31" }}
      />,
    );

    await userEvent.click(screen.getByRole("button", { name: /export/i }));

    await waitFor(() => {
      expect(downloadCsv).toHaveBeenCalled();
    });

    const filename = vi.mocked(downloadCsv).mock.calls[0][1];
    expect(filename).toContain("2024-01-01");
    expect(filename).toContain("2024-01-31");
  });

  it("shows an in-progress indicator while exporting", async () => {
    // Keep the fetch promise unresolved so the button stays in the loading state.
    let resolveExport!: () => void;
    mockFetchTransactions.mockReturnValue(
      new Promise((res) => {
        resolveExport = () => res({ transactions: [], nextCursor: null });
      }),
    );

    render(<ExportButton />);

    const button = screen.getByRole("button", { name: /export/i });
    await userEvent.click(button);

    expect(button).toBeDisabled();
    expect(screen.getByText(/exporting/i)).toBeInTheDocument();

    // Clean up: resolve so React state settles before cleanup
    resolveExport();
    await waitFor(() => expect(button).not.toBeDisabled());
  });
});

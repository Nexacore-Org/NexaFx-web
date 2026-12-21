/**
 * Tests for the TransactionsPage URL / navigation behaviour.
 *
 * Issue #1417:
 *   - Typing in the search box must call router.replace (not router.push),
 *     so each letter does not create a separate history entry.
 *   - ?page=abc must fall back to page 0 instead of producing NaN.
 */

import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

// ---------------------------------------------------------------------------
// Next.js navigation mock – must be declared before the component import.
// ---------------------------------------------------------------------------

const mockPush = vi.fn();
const mockReplace = vi.fn();
let mockSearchParamsString = "";

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: mockPush, replace: mockReplace }),
  useSearchParams: () => new URLSearchParams(mockSearchParamsString),
}));

// ---------------------------------------------------------------------------
// Hook / API mocks
// ---------------------------------------------------------------------------

// Keep a mutable reference so individual tests can override totalPages.
let mockTotalPages = 1;

vi.mock("@/hooks/use-transactions", () => ({
  useTransactions: () => ({
    data: { transactions: [], totalPages: mockTotalPages, isFallback: false },
    isLoading: false,
    isError: false,
    isFetching: false,
    refetch: vi.fn(),
  }),
}));

vi.mock("@/lib/api/transactions", () => ({
  fetchTransactions: vi.fn().mockResolvedValue({ transactions: [] }),
}));

// ---------------------------------------------------------------------------
// Component import (after mocks)
// ---------------------------------------------------------------------------

const { default: TransactionsPage } = await import("./page");

// ---------------------------------------------------------------------------
// Teardown
// ---------------------------------------------------------------------------

afterEach(() => {
  cleanup();
  mockPush.mockReset();
  mockReplace.mockReset();
  mockSearchParamsString = "";
  mockTotalPages = 1;
  vi.useRealTimers();
});

// ---------------------------------------------------------------------------
// #1417 — router.replace for filter changes
// ---------------------------------------------------------------------------

describe("TransactionsPage – filter navigation uses replace", () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  it("calls router.replace (not push) when the search input changes", async () => {
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });

    render(<TransactionsPage />);

    const searchInput = screen.getByRole("textbox", { name: /search/i });
    await user.type(searchInput, "alice");

    // Advance past the debounce delay so the URL update fires
    vi.advanceTimersByTime(400);

    await waitFor(() => {
      expect(mockReplace).toHaveBeenCalled();
    });

    // push must never fire from a filter change
    expect(mockPush).not.toHaveBeenCalled();
  });

  it("calls router.push when navigating to a different page", async () => {
    // Expose 3 pages so the Next button is rendered and enabled
    mockTotalPages = 3;
    mockSearchParamsString = "page=0";

    render(<TransactionsPage />);

    const nextButton = screen.getByRole("button", { name: /next/i });
    await userEvent.click(nextButton);

    await waitFor(() => {
      expect(mockPush).toHaveBeenCalled();
    });

    // replace must not fire from a pagination action
    expect(mockReplace).not.toHaveBeenCalled();
  });
});

// ---------------------------------------------------------------------------
// #1417 — NaN page guard
// ---------------------------------------------------------------------------

describe("TransactionsPage – page param guard", () => {
  it("renders without NaN when ?page=abc is in the URL", () => {
    mockSearchParamsString = "page=abc";

    render(<TransactionsPage />);

    // The page indicator and any rendered text must not contain "NaN"
    expect(document.body.innerHTML).not.toContain("NaN");
  });

  it("renders without NaN when ?page=0 is in the URL", () => {
    mockSearchParamsString = "page=0";

    render(<TransactionsPage />);

    expect(document.body.innerHTML).not.toContain("NaN");
  });

  it("renders page 1 indicator when ?page=abc falls back to 0", () => {
    // Expose multiple pages so the pagination bar is rendered
    mockTotalPages = 3;
    mockSearchParamsString = "page=abc";

    render(<TransactionsPage />);

    // Page index 0 -> displayed as "Page 1 of 3"
    expect(screen.getByText(/page 1 of 3/i)).toBeInTheDocument();
  });
});

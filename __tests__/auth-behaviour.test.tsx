import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";

const nav = vi.hoisted(() => ({ params: new URLSearchParams() }));
vi.mock("next/navigation", () => ({
  useRouter: () => ({ replace: vi.fn(), push: vi.fn() }),
  useSearchParams: () => nav.params,
}));

import ResetPasswordPage from "@/app/(auth)/reset-password/page";
import VerifyPage from "@/app/(auth)/verify/page";
import {
  isFinalTransactionStatus,
  mapTransactionStatus,
} from "@/components/dashboard/withdrawal/WithdrawalSuccess";

describe("reset-password page", () => {
  it("shows the expired-link state with a way back when the code is missing", async () => {
    nav.params = new URLSearchParams();
    render(<ResetPasswordPage />);
    expect(await screen.findByTestId("invalid-or-expired")).toBeInTheDocument();
    expect(screen.getByTestId("invalid-or-expired").querySelector('a[href="/forgot-password"]')).not.toBeNull();
  });
});

describe("verify page", () => {
  it("renders the code entry step for the email in the URL", () => {
    nav.params = new URLSearchParams({ email: "ada@example.com" });
    render(<VerifyPage />);
    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent("Verify Your Code");
  });
});

describe("withdrawal status mapping", () => {
  it("maps statuses to labels and final states", () => {
    expect(mapTransactionStatus("completed")).toBe("Completed");
    expect(mapTransactionStatus("failed")).toBe("Failed");
    expect(mapTransactionStatus("pending")).toBe("Pending");
    expect(isFinalTransactionStatus("completed")).toBe(true);
    expect(isFinalTransactionStatus("failed")).toBe(true);
    expect(isFinalTransactionStatus("pending")).toBe(false);
  });
});

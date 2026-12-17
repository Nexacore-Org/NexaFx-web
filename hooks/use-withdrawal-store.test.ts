import { afterEach, describe, expect, it, vi } from "vitest";
import {
  initialWithdrawalState,
  withdrawalStore,
} from "@/hooks/use-withdrawal-store";

afterEach(() => {
  withdrawalStore.reset();
});

describe("withdrawal store", () => {
  it("starts on the form step with empty details", () => {
    expect(withdrawalStore.getState()).toMatchObject({
      step: "form",
      currency: initialWithdrawalState.currency,
      amount: "",
      walletAddress: "",
      memo: "",
      transactionId: null,
      transactionStatus: null,
      errorMessage: null,
    });
  });

  it("moves through form, review and success", () => {
    withdrawalStore.setFormData({
      currency: "NGN",
      amount: "1000",
      walletAddress: "GABC...",
      memo: "rent",
    });
    withdrawalStore.setStep("review");
    expect(withdrawalStore.getState().step).toBe("review");
    expect(withdrawalStore.getState().currency).toBe("NGN");

    withdrawalStore.setTransactionResult("tx-1", "success");
    withdrawalStore.setStep("success");

    expect(withdrawalStore.getState()).toMatchObject({
      step: "success",
      transactionId: "tx-1",
      transactionStatus: "success",
      errorMessage: null,
      amount: "1000",
    });
  });

  it("records failures without discarding the form data", () => {
    withdrawalStore.setFormData({
      amount: "25",
      walletAddress: "GABC...",
    });
    withdrawalStore.setStep("review");
    withdrawalStore.setTransactionResult(null, "failed", "Upstream failed");

    expect(withdrawalStore.getState()).toMatchObject({
      step: "review",
      amount: "25",
      transactionId: null,
      transactionStatus: "failed",
      errorMessage: "Upstream failed",
    });
  });

  it("resets the machine and form data on close", () => {
    withdrawalStore.setFormData({
      currency: "NGN",
      amount: "50",
      walletAddress: "GABC...",
      memo: "note",
    });
    withdrawalStore.setTransactionResult("tx-2", "success");
    withdrawalStore.setStep("success");

    withdrawalStore.close();

    expect(withdrawalStore.getState()).toMatchObject({
      ...initialWithdrawalState,
      step: "form",
    });
  });

  it("notifies subscribers when state changes", () => {
    const listener = vi.fn();
    const unsubscribe = withdrawalStore.subscribe(listener);

    withdrawalStore.setStep("review");
    expect(listener).toHaveBeenCalledTimes(1);

    unsubscribe();
    withdrawalStore.setStep("form");
    expect(listener).toHaveBeenCalledTimes(1);
  });
});

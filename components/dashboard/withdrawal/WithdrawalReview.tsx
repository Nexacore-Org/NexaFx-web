"use client";

import { useState } from "react";
import ConfirmDialog from "@/components/ui/confirm-dialog";
import { CurrencyIcon } from "@/components/shared/currency-icon";
import { useSubmitOnce } from "@/hooks/use-submit-once";
import { useWithdrawalStore } from "@/hooks/use-withdrawal-store";
import { createWithdrawal } from "@/lib/api/transactions";
import { formatMoney, getCurrency } from "@/lib/currencies";

export interface WithdrawalReviewProps {
  amount?: string;
  currency?: string;
  destination?: string;
  memo?: string;
}

function truncateAddress(address: string): string {
  if (address.length <= 16) return address;
  return `${address.slice(0, 8)}...${address.slice(-6)}`;
}

export function WithdrawalReview({
  amount: amountProp,
  currency: currencyProp,
  destination: destinationProp,
  memo: memoProp,
}: WithdrawalReviewProps = {}) {
  const {
    amount: storeAmount,
    currency: storeCurrency,
    walletAddress,
    memo: storeMemo,
    setStep,
    setTransactionResult,
    close,
  } = useWithdrawalStore();

  const [confirmOpen, setConfirmOpen] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);

  const resolvedAmount = amountProp ?? storeAmount;
  const resolvedCurrency = currencyProp ?? storeCurrency ?? "USDC";
  const resolvedDestination =
    destinationProp ?? walletAddress ?? "";
  const resolvedMemo = memoProp ?? storeMemo ?? "";
  const selectedCurrency = getCurrency(resolvedCurrency);

  const submitWithdrawal = async () => {
    setSubmitError(null);

    const numericAmount = Number(resolvedAmount);
    if (
      !resolvedCurrency ||
      !resolvedDestination.trim() ||
      !Number.isFinite(numericAmount) ||
      numericAmount <= 0
    ) {
      const message = "Withdrawal details are incomplete. Go back and check them.";
      setSubmitError(message);
      setConfirmOpen(false);
      return;
    }

    try {
      const response = await createWithdrawal({
        currency: resolvedCurrency,
        amount: numericAmount,
        destination: resolvedDestination.trim(),
        ...(resolvedMemo.trim() ? { memo: resolvedMemo.trim() } : {}),
      });
      setTransactionResult(response.transactionId, "success");
      setStep("success");
    } catch (error) {
      const message =
        error instanceof Error
          ? error.message
          : "An unexpected error occurred while submitting your withdrawal.";
      setTransactionResult(null, "failed", message);
      setSubmitError(message);
    } finally {
      setConfirmOpen(false);
    }
  };

  const { handleSubmit: handleConfirmedWithdrawal, isSubmitting } =
    useSubmitOnce(submitWithdrawal);

  const handleConfirm = () => {
    setSubmitError(null);
    setConfirmOpen(true);
  };

  const handleCancel = () => {
    if (isSubmitting) return;
    close();
  };

  return (
    <div className="relative space-y-6 p-6">
      <div className="flex items-center gap-3">
        <button
          type="button"
          onClick={() => setStep("form")}
          disabled={isSubmitting}
          aria-label="Go back to withdrawal form"
          className="rounded-full px-2 py-1 text-sm text-muted-foreground hover:bg-muted disabled:opacity-50"
        >
          ← Back
        </button>
        <div>
          <h2 className="text-xl font-bold text-foreground">
            Review Withdrawal
          </h2>
          <p className="text-sm text-muted-foreground">
            Confirm your withdrawal details
          </p>
        </div>
      </div>

      <div className="space-y-4 rounded-xl border border-border bg-muted/30 p-5">
        <div className="border-b border-border pb-4 text-center">
          <p className="mb-1 text-sm text-muted-foreground">
            You are withdrawing
          </p>
          <div className="flex items-center justify-center gap-3">
            <CurrencyIcon code={resolvedCurrency} />
            <span className="text-3xl font-bold text-foreground">
              {formatMoney(resolvedAmount, resolvedCurrency)}
            </span>
          </div>
          {selectedCurrency && (
            <p className="mt-1 text-sm text-muted-foreground">
              {selectedCurrency.name}
            </p>
          )}
        </div>

        <div className="space-y-3">
          <div className="flex items-center justify-between gap-4">
            <span className="text-sm text-muted-foreground">Destination</span>
            <span
              className="text-right font-mono text-sm font-medium text-foreground"
              title={resolvedDestination}
            >
              {truncateAddress(resolvedDestination)}
            </span>
          </div>
          {resolvedMemo && (
            <div className="flex items-center justify-between gap-4">
              <span className="text-sm text-muted-foreground">Memo</span>
              <span className="break-all text-right font-mono text-sm font-medium text-foreground">
                {resolvedMemo}
              </span>
            </div>
          )}
          <div className="flex items-center justify-between gap-4">
            <span className="text-sm text-muted-foreground">Network</span>
            <span className="text-sm font-medium text-foreground">
              Stellar
            </span>
          </div>
          <div className="flex items-center justify-between gap-4">
            <span className="text-sm text-muted-foreground">Fee</span>
            <span className="text-sm font-medium text-foreground">Unknown</span>
          </div>
        </div>
      </div>

      <div className="rounded-lg border border-yellow-500/30 bg-yellow-500/10 p-3">
        <p className="text-xs text-yellow-600 dark:text-yellow-400">
          <span className="font-semibold">Important:</span> Please verify the
          wallet address is correct. Transactions cannot be reversed once
          confirmed.
        </p>
      </div>

      {submitError && (
        <p role="alert" className="text-sm text-destructive">
          {submitError}
        </p>
      )}

      <div className="space-y-3 pt-2">
        <button
          type="button"
          onClick={handleConfirm}
          disabled={isSubmitting}
          className="w-full rounded-xl bg-primary py-3 font-semibold text-primary-foreground transition-colors hover:bg-primary/90 disabled:cursor-not-allowed disabled:opacity-50"
        >
          {isSubmitting ? "Processing..." : "Confirm Withdrawal"}
        </button>
        <button
          type="button"
          onClick={handleCancel}
          disabled={isSubmitting}
          className="w-full rounded-xl bg-muted py-3 font-semibold text-foreground transition-colors hover:bg-muted/80 disabled:cursor-not-allowed disabled:opacity-50"
        >
          Cancel
        </button>
      </div>

      <ConfirmDialog
        open={confirmOpen}
        title="Confirm withdrawal"
        description={`Send ${formatMoney(resolvedAmount, resolvedCurrency)} to ${truncateAddress(resolvedDestination)}? This cannot be reversed once confirmed.`}
        confirmLabel="Confirm withdrawal"
        busy={isSubmitting}
        onConfirm={() => {
          void handleConfirmedWithdrawal();
        }}
        onCancel={() => {
          if (!isSubmitting) setConfirmOpen(false);
        }}
      />
    </div>
  );
}

export default WithdrawalReview;

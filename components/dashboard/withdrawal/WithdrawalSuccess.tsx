"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { CurrencyIcon } from "@/components/shared/currency-icon";
import { useWithdrawalStore } from "@/hooks/use-withdrawal-store";
import { fetchTransaction } from "@/lib/api/transactions";
import { formatMoney, getCurrency } from "@/lib/currencies";
import { notify } from "@/lib/notify";

const POLL_INTERVAL_MS = 3000;

/**
 * Maps a transaction status to the label shown on the success screen.
 * Exported as plain JavaScript so the node test can exercise it without JSX.
 */
export function mapTransactionStatus(status = "") {
  const normalised = String(status).toLowerCase();
  if (normalised === "completed" || normalised === "success") return "Completed";
  if (normalised === "failed" || normalised === "failure") return "Failed";
  return "Pending";
}

/**
 * A transaction is final once it reaches `completed` or `failed`; polling
 * should stop at that point.
 */
export function isFinalTransactionStatus(status = "") {
  const normalised = String(status).toLowerCase();
  return (
    normalised === "completed" ||
    normalised === "success" ||
    normalised === "failed" ||
    normalised === "failure"
  );
}

function CheckIcon() {
  return (
    <svg
      viewBox="0 0 24 24"
      width="40"
      height="40"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="m5 13 4 4L19 7" />
    </svg>
  );
}

function CrossIcon() {
  return (
    <svg
      viewBox="0 0 24 24"
      width="40"
      height="40"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M6 6l12 12M18 6 6 18" />
    </svg>
  );
}

function CopyIcon() {
  return (
    <svg
      viewBox="0 0 24 24"
      width="16"
      height="16"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <rect x="9" y="9" width="11" height="11" rx="2" />
      <path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1" />
    </svg>
  );
}

function CopiedIcon() {
  return (
    <svg
      viewBox="0 0 24 24"
      width="16"
      height="16"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="m5 13 4 4L19 7" />
    </svg>
  );
}

function StatusPill({ label }: { label: string }) {
  const isCompleted = label === "Completed";
  const isFailed = label === "Failed";

  return (
    <span
      className={[
        "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-medium",
        isCompleted
          ? "border-green-500/20 bg-green-500/10 text-green-600 dark:text-green-400"
          : isFailed
            ? "border-red-500/20 bg-red-500/10 text-red-600 dark:text-red-400"
            : "border-yellow-500/20 bg-yellow-500/10 text-yellow-600 dark:text-yellow-400",
      ].join(" ")}
    >
      <span
        className={[
          "h-1.5 w-1.5 rounded-full",
          isCompleted
            ? "bg-green-500"
            : isFailed
              ? "bg-red-500"
              : "animate-pulse bg-yellow-500",
        ].join(" ")}
      />
      {label}
    </span>
  );
}

function truncateAddress(address: string, head = 8, tail = 6): string {
  if (address.length <= head + tail + 3) return address;
  return `${address.slice(0, head)}...${address.slice(-tail)}`;
}

export function WithdrawalSuccess() {
  const {
    currency,
    amount,
    walletAddress,
    transactionId,
    transactionStatus,
    errorMessage,
    close,
    reset,
    setStep,
  } = useWithdrawalStore();

  const [copied, setCopied] = useState(false);
  const notifiedRef = useRef(false);

  const isSuccessIntent = transactionStatus === "success";
  const transactionQuery = useQuery({
    queryKey: ["transaction", transactionId],
    queryFn: () => fetchTransaction(transactionId as string),
    enabled: isSuccessIntent && Boolean(transactionId),
    staleTime: 0,
    refetchInterval: (query) => {
      if (query.state.status === "error") return false;
      const transaction = query.state.data;
      if (transaction === null) return false;
      if (transaction && isFinalTransactionStatus(transaction.status)) {
        return false;
      }
      return POLL_INTERVAL_MS;
    },
  });

  const fallbackStatus = isSuccessIntent
    ? "completed"
    : transactionStatus === "failed"
      ? "failed"
      : "pending";
  const displayStatus = transactionQuery.data?.status ?? fallbackStatus;
  const displayLabel = mapTransactionStatus(displayStatus);
  const polledFailed = transactionQuery.data?.status === "failed";
  const showSuccess = isSuccessIntent && !polledFailed;

  const resolvedCurrency = currency || "USDC";
  const selectedCurrency = getCurrency(resolvedCurrency);

  useEffect(() => {
    if (!showSuccess || notifiedRef.current) return;
    notifiedRef.current = true;
    notify.success("Withdrawal submitted");
  }, [showSuccess]);

  const handleCopyTransactionId = async () => {
    if (!transactionId) return;
    try {
      await navigator.clipboard?.writeText(transactionId);
      setCopied(true);
      notify.success("Transaction ID copied");
      if (
        typeof navigator !== "undefined" &&
        typeof navigator.vibrate === "function"
      ) {
        navigator.vibrate(10);
      }
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      notify.error("Unable to copy transaction ID");
    }
  };

  const handleDone = () => {
    close();
  };

  const handleMakeAnother = () => {
    reset();
  };

  const handleTryAgain = () => {
    setStep("review");
  };

  return (
    <div className="space-y-6 p-6">
      <div className="flex flex-col items-center pb-4 pt-4">
        <div
          className={[
            "mb-4 flex h-20 w-20 items-center justify-center rounded-full",
            showSuccess ? "bg-green-500/10" : "bg-red-500/10",
          ].join(" ")}
        >
          <span className={showSuccess ? "text-green-500" : "text-red-500"}>
            {showSuccess ? <CheckIcon /> : <CrossIcon />}
          </span>
        </div>

        <h2
          className={[
            "text-xl font-bold",
            showSuccess ? "text-green-500" : "text-red-500",
          ].join(" ")}
        >
          {showSuccess ? "Withdrawal Submitted" : "Withdrawal Failed"}
        </h2>

        <p className="mt-1 text-center text-sm text-muted-foreground">
          {showSuccess
            ? "Your withdrawal is being processed."
            : errorMessage || "Something went wrong. Please try again."}
        </p>
      </div>

      {showSuccess && (
        <div className="rounded-xl border border-border bg-muted/30 p-5 text-center">
          <p className="mb-2 text-sm text-muted-foreground">
            Amount Withdrawn
          </p>
          <div className="flex items-center justify-center gap-3">
            <CurrencyIcon code={resolvedCurrency} />
            <span className="text-2xl font-bold text-foreground">
              {formatMoney(amount || "0", resolvedCurrency)}
            </span>
          </div>
          {selectedCurrency && (
            <p className="mt-1 text-sm text-muted-foreground">
              {selectedCurrency.name}
            </p>
          )}
        </div>
      )}

      {showSuccess && transactionId && (
        <div className="space-y-3">
          <div className="flex items-center justify-between gap-3 rounded-lg border border-border bg-muted/30 p-3">
            <div className="min-w-0 space-y-0.5">
              <p className="text-xs text-muted-foreground">Transaction ID</p>
              <p className="truncate font-mono text-sm font-medium text-foreground">
                {transactionId}
              </p>
            </div>
            <button
              type="button"
              onClick={() => void handleCopyTransactionId()}
              aria-label="Copy transaction ID"
              className="ml-2 flex-shrink-0 rounded-md p-1.5 transition-colors hover:bg-muted"
            >
              {copied ? (
                <span className="text-green-500">
                  <CopiedIcon />
                </span>
              ) : (
                <span className="text-muted-foreground">
                  <CopyIcon />
                </span>
              )}
            </button>
          </div>

          <div className="flex items-center justify-between gap-3 rounded-lg border border-border bg-muted/30 p-3">
            <p className="text-xs text-muted-foreground">Status</p>
            <StatusPill label={displayLabel} />
          </div>

          {walletAddress && (
            <div className="flex items-center justify-between gap-3 rounded-lg border border-border bg-muted/30 p-3">
              <p className="text-xs text-muted-foreground">Destination</p>
              <p
                className="truncate font-mono text-sm font-medium text-foreground"
                title={walletAddress}
              >
                {truncateAddress(walletAddress)}
              </p>
            </div>
          )}
        </div>
      )}

      {showSuccess && (
        <div className="rounded-lg border border-blue-500/20 bg-blue-500/10 p-3">
          <p className="text-xs text-blue-600 dark:text-blue-400">
            Your transaction is being processed. It may take a few minutes to
            reflect in your wallet.
          </p>
        </div>
      )}

      <div className="space-y-3 pt-2">
        {showSuccess ? (
          <>
            <button
              type="button"
              onClick={handleDone}
              className="w-full rounded-xl bg-primary py-3 font-medium text-primary-foreground transition-colors hover:bg-primary/90"
            >
              Done
            </button>
            {transactionId && (
              <Link
                href={`/transactions/${encodeURIComponent(transactionId)}`}
                onClick={handleDone}
                className="flex w-full items-center justify-center py-2 text-sm font-medium text-primary hover:text-primary/80"
              >
                View Transaction
              </Link>
            )}
            <button
              type="button"
              onClick={handleMakeAnother}
              className="w-full rounded-xl bg-muted py-3 font-medium text-foreground transition-colors hover:bg-muted/80"
            >
              Make Another Withdrawal
            </button>
          </>
        ) : (
          <button
            type="button"
            onClick={handleTryAgain}
            className="w-full rounded-xl bg-primary py-3 font-medium text-primary-foreground transition-colors hover:bg-primary/90"
          >
            Try Again
          </button>
        )}
      </div>
    </div>
  );
}

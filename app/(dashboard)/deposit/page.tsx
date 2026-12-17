"use client";

import dynamic from "next/dynamic";
import Link from "next/link";
import { ArrowLeft, ChevronRight, Info, Wallet } from "lucide-react";
import { useState } from "react";
import { useWallets } from "@/hooks/use-wallets";
import { CopyButton } from "@/components/ui/copy-button";
import { DepositInfoCard } from "@/components/dashboard/deposit/deposit-info-card";
import { Skeleton } from "@/components/ui/skeleton";
import { copyToClipboard } from "@/lib/utils/clipboard";
import { MoonPayButton } from "@/components/deposit/moonpay-button";

const QRCodeSVG = dynamic(
  () => import("qrcode.react").then((mod) => mod.QRCodeSVG),
  {
    ssr: false,
    loading: () => (
      <div
        className="h-48 w-48 md:h-56 md:w-56 rounded-lg bg-muted animate-pulse"
        aria-hidden="true"
      />
    ),
  },
);

function isPlausibleAddress(addr: string) {
  return /^0x[a-fA-F0-9]{40}$/.test(addr) || /^[A-Za-z0-9]{25,60}$/.test(addr);
}

export default function DepositPage() {
  const { depositAddress, memo, isLoading, error, refetch } = useWallets();
  const [copyStatus, setCopyStatus] = useState<"idle" | "copied" | "failed">(
    "idle",
  );

  const address = depositAddress.trim();
  const addressReady = !isLoading && !error && address.length > 0 && isPlausibleAddress(address);
  const hasAddressButInvalid =
    !isLoading && !error && address.length > 0 && !isPlausibleAddress(address);

  const handleCopy = async () => {
    if (!addressReady) return;
    const ok = await copyToClipboard(address);
    setCopyStatus(ok ? "copied" : "failed");
    window.setTimeout(() => setCopyStatus("idle"), 2000);
  };

  return (
    <div className="mx-auto w-full max-w-3xl space-y-6 py-2 md:py-6">
      <div className="flex items-center gap-3">
        <Link
          href="/dashboard"
          className="inline-flex size-10 items-center justify-center rounded-full border border-border bg-card text-foreground transition-colors hover:bg-muted focus:outline-none focus:ring-2 focus:ring-yellow-400 focus:ring-offset-2"
          aria-label="Back to dashboard"
        >
          <ArrowLeft className="size-5" />
        </Link>
        <div>
          <h1 className="text-2xl font-semibold text-foreground">Deposit</h1>
          <p className="text-sm text-muted-foreground">
            Fund your account by sending crypto to your wallet address.
          </p>
        </div>
      </div>

      <div className="rounded-xl border border-border bg-card p-4 shadow-sm md:p-6">
        <div className="mb-6 flex items-start gap-3">
          <div className="mt-0.5 rounded-lg bg-muted p-2 text-foreground">
            <Wallet className="size-5" />
          </div>
          <div>
            <h2 className="text-base font-semibold text-foreground">
              Your funding address
            </h2>
            <p className="text-sm text-muted-foreground">
              Send only supported assets to this address. Transfers to the wrong
              network may be lost.
            </p>
          </div>
        </div>

        <div className="flex flex-col items-center gap-6 md:flex-row md:items-start">
          <div className="flex shrink-0 items-center justify-center rounded-xl border border-border bg-white p-4">
            {isLoading ? (
              <Skeleton className="h-48 w-48 md:h-56 md:w-56 rounded-lg" />
            ) : addressReady ? (
              <QRCodeSVG
                value={address}
                size={224}
                level="M"
                marginSize={2}
                aria-label="Deposit wallet address QR code"
              />
            ) : (
              <div className="flex h-48 w-48 md:h-56 md:w-56 items-center justify-center rounded-lg bg-muted p-4 text-center text-sm text-muted-foreground">
                {hasAddressButInvalid
                  ? "Wallet address unavailable"
                  : "No deposit address"}
              </div>
            )}
          </div>

          <div className="w-full min-w-0 space-y-4">
            <div className="rounded-xl border border-border bg-muted/40 p-4">
              <p className="mb-2 flex items-center text-sm font-medium text-muted-foreground">
                Wallet address <ChevronRight className="ml-1 size-4" aria-hidden="true" />
              </p>

              {isLoading ? (
                <div className="space-y-2" aria-live="polite">
                  <Skeleton className="h-5 w-full" />
                  <Skeleton className="h-5 w-2/3" />
                </div>
              ) : error ? (
                <div className="space-y-3">
                  <p className="text-sm text-destructive" role="alert">
                    We couldn&apos;t load your deposit address.
                  </p>
                  <button
                    type="button"
                    onClick={refetch}
                    className="text-sm font-medium text-foreground underline underline-offset-4 focus:outline-none focus:ring-2 focus:ring-yellow-400 focus:ring-offset-2 rounded"
                  >
                    Try again
                  </button>
                </div>
              ) : addressReady ? (
                <div className="flex items-start gap-3">
                  <p className="min-w-0 flex-1 break-all font-mono text-sm text-foreground md:text-base">
                    {address}
                  </p>
                  <CopyButton value={address} label="Copy deposit address" />
                </div>
              ) : hasAddressButInvalid ? (
                <p className="text-sm text-destructive" role="alert">
                  The deposit address returned looks invalid, so it has been
                  hidden for your safety. Please contact support.
                </p>
              ) : (
                <div className="space-y-2">
                  <p className="text-sm font-medium text-foreground">
                    No deposit address yet
                  </p>
                  <p className="text-sm text-muted-foreground">
                    Your funding address isn&apos;t available right now. If you
                    just created your account, try again in a moment or contact
                    support.
                  </p>
                  <button
                    type="button"
                    onClick={refetch}
                    className="text-sm font-medium text-foreground underline underline-offset-4 focus:outline-none focus:ring-2 focus:ring-yellow-400 focus:ring-offset-2 rounded"
                  >
                    Refresh
                  </button>
                </div>
              )}
            </div>

            {memo ? (
              <div className="rounded-xl border border-amber-300/60 bg-amber-50 p-4 text-amber-950 dark:border-amber-500/30 dark:bg-amber-950/20 dark:text-amber-100">
                <div className="flex items-start gap-2">
                  <Info className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
                  <div className="min-w-0 space-y-2">
                    <p className="text-sm font-semibold">Memo required</p>
                    <p className="text-sm">
                      Include this memo when sending funds. Deposits sent
                      without the correct memo may be delayed or lost.
                    </p>
                    <div className="flex items-start gap-3 rounded-md bg-white/70 p-2 dark:bg-black/20">
                      <p className="min-w-0 flex-1 break-all font-mono text-sm">
                        {memo}
                      </p>
                      <CopyButton value={memo} label="Copy memo" size="sm" />
                    </div>
                  </div>
                </div>
              </div>
            ) : null}

            <div className="flex flex-col gap-3 sm:flex-row">
              <button
                type="button"
                onClick={handleCopy}
                disabled={!addressReady}
                className="inline-flex items-center justify-center rounded-lg bg-yellow-400 px-5 py-3 text-sm font-medium text-black transition-colors hover:bg-yellow-500 focus:outline-none focus:ring-2 focus:ring-yellow-400 focus:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50"
              >
                {copyStatus === "copied" ? "Copied!" : "Copy address"}
              </button>
              <Link
                href="/transactions"
                className="inline-flex items-center justify-center rounded-lg border border-border px-5 py-3 text-sm font-medium text-foreground transition-colors hover:bg-muted focus:outline-none focus:ring-2 focus:ring-yellow-400 focus:ring-offset-2"
              >
                View transactions
              </Link>
            </div>

            <p className="sr-only" role="status" aria-live="polite" aria-atomic="true">
              {copyStatus === "copied"
                ? "Deposit address copied to clipboard."
                : copyStatus === "failed"
                  ? "Failed to copy deposit address."
                  : ""}
            </p>
          </div>
        </div>
      </div>

      {/* #1408: card on-ramp funds the same address; disabled with a reason when key/address is missing. */}
      <MoonPayButton walletAddress={addressReady ? address : null} />

      <DepositInfoCard />
    </div>
  );
}

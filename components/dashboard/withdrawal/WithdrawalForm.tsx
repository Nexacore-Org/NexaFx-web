"use client";

import { useMemo, useState, type FormEvent } from "react";
import { useQuery } from "@tanstack/react-query";
import { useWallets } from "@/hooks/use-wallets";
import { useWithdrawalStore } from "@/hooks/use-withdrawal-store";
import { currencies, formatMoney, getCurrency } from "@/lib/currencies";
import { fetchUserLimits } from "@/lib/api/limits";
import { validateWithdrawAmount } from "@/lib/validation/withdraw";
import {
  requiresMemo,
  validateStellarAddress,
} from "@/lib/utils/stellar-validation";

function parseBalance(value: string): number {
  const numeric = Number(String(value).replace(/,/g, ""));
  return Number.isFinite(numeric) ? numeric : 0;
}

function validateAddressValue(value: string): string | undefined {
  const result = validateStellarAddress(value.trim());
  return result.valid
    ? undefined
    : (result.error ?? "Enter a valid Stellar address.");
}

export function WithdrawalForm() {
  const {
    currency,
    amount,
    walletAddress,
    memo,
    setStep,
    setFormData,
    close,
  } = useWithdrawalStore();

  const currencyOptions = useMemo(() => Object.values(currencies), []);
  const [selectedCurrency, setSelectedCurrency] = useState(
    currency || "USDC",
  );
  const [amountValue, setAmountValue] = useState(amount);
  const [addressValue, setAddressValue] = useState(walletAddress);
  const [memoValue, setMemoValue] = useState(memo);
  const [errors, setErrors] = useState<{
    address?: string;
    amount?: string;
  }>({});

  const walletsQuery = useWallets();
  const limitsQuery = useQuery({
    queryKey: ["user-limits"],
    queryFn: fetchUserLimits,
    staleTime: 60_000,
    enabled: Boolean(selectedCurrency),
  });

  const selected = getCurrency(selectedCurrency) ?? currencyOptions[0];
  const balanceMap = useMemo(() => {
    const map: Record<string, string> = {};
    for (const entry of walletsQuery.data?.balances ?? []) {
      map[entry.currency.toUpperCase()] = entry.balance;
    }
    return map;
  }, [walletsQuery.data]);

  const balanceRaw = balanceMap[selected.code] ?? "0";
  const balanceNumber = parseBalance(balanceRaw);
  const limits = limitsQuery.data ?? null;

  const validateAmount = (value: string): string | undefined => {
    const trimmed = value.trim();
    if (!trimmed) return "Enter an amount.";
    if (!/^\d+(\.\d+)?$/.test(trimmed)) return "Enter a valid amount.";
    const numeric = Number(trimmed);
    if (!Number.isFinite(numeric) || numeric <= 0) {
      return "Amount must be greater than zero.";
    }
    if (numeric > balanceNumber) {
      return "Amount exceeds your available balance.";
    }
    return validateWithdrawAmount(numeric, limits) ?? undefined;
  };

  const handleCancel = () => {
    close();
  };

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();

    const addressError = validateAddressValue(addressValue);
    const amountError = validateAmount(amountValue);
    setErrors({ address: addressError, amount: amountError });

    if (addressError || amountError) return;

    setFormData({
      currency: selected.code,
      amount: amountValue.trim(),
      walletAddress: addressValue.trim(),
      memo: memoValue.trim(),
    });
    setStep("review");
  };

  const showMemoWarning =
    requiresMemo(addressValue.trim()) && !memoValue.trim();

  return (
    <div className="space-y-6 p-6">
      <div>
        <h2 className="text-xl font-bold text-foreground">
          Withdraw to Wallet
        </h2>
        <p className="text-sm text-muted-foreground">
          Enter the destination and amount for your withdrawal.
        </p>
      </div>

      {walletsQuery.isError && (
        <div
          role="alert"
          className="flex items-start justify-between gap-4 rounded-xl border border-destructive bg-destructive/10 px-4 py-3"
        >
          <span className="text-sm text-destructive">
            Unable to load your balances. Please try again.
          </span>
          <button
            type="button"
            onClick={() => void walletsQuery.refetch()}
            className="text-sm font-medium text-destructive underline"
          >
            Retry
          </button>
        </div>
      )}

      <form onSubmit={handleSubmit} className="space-y-5" noValidate>
        <div className="space-y-2">
          <label
            htmlFor="withdrawal-currency"
            className="text-sm font-medium text-foreground"
          >
            Currency
          </label>
          <select
            id="withdrawal-currency"
            value={selected.code}
            onChange={(event) => {
              setSelectedCurrency(event.target.value);
              setAmountValue("");
              setErrors((previous) => ({
                ...previous,
                amount: undefined,
              }));
            }}
            className="w-full rounded-xl border border-border bg-background px-4 py-3 text-sm text-foreground"
          >
            {currencyOptions.map((option) => (
              <option key={option.code} value={option.code}>
                {option.code} — {option.name}
              </option>
            ))}
          </select>
          <p className="text-xs text-muted-foreground">
            Available balance:{" "}
            {walletsQuery.isLoading
              ? "Loading…"
              : walletsQuery.isError
                ? "Unavailable"
                : formatMoney(balanceRaw, selected.code)}
          </p>
        </div>

        <div className="space-y-2">
          <label
            htmlFor="withdrawal-address"
            className="text-sm font-medium text-foreground"
          >
            Wallet address
          </label>
          <input
            id="withdrawal-address"
            name="walletAddress"
            type="text"
            autoComplete="off"
            spellCheck={false}
            placeholder="G..."
            value={addressValue}
            onChange={(event) => {
              const next = event.target.value;
              setAddressValue(next);
              if (errors.address) {
                setErrors((previous) => ({
                  ...previous,
                  address: validateAddressValue(next),
                }));
              }
            }}
            onBlur={() => {
              if (addressValue.trim()) {
                setErrors((previous) => ({
                  ...previous,
                  address: validateAddressValue(addressValue),
                }));
              }
            }}
            aria-invalid={Boolean(errors.address)}
            aria-describedby={
              errors.address ? "withdrawal-address-error" : undefined
            }
            className="w-full rounded-xl border border-border bg-background px-4 py-3 text-sm text-foreground"
          />
          {errors.address && (
            <p
              id="withdrawal-address-error"
              role="alert"
              className="text-sm text-destructive"
            >
              {errors.address}
            </p>
          )}
          {showMemoWarning && (
            <p className="text-xs text-amber-600 dark:text-amber-400">
              This address may require a memo. Add one to avoid lost funds.
            </p>
          )}
        </div>

        <div className="space-y-2">
          <label
            htmlFor="withdrawal-memo"
            className="text-sm font-medium text-foreground"
          >
            Memo (optional)
          </label>
          <input
            id="withdrawal-memo"
            name="memo"
            type="text"
            autoComplete="off"
            placeholder="Optional memo"
            value={memoValue}
            onChange={(event) => setMemoValue(event.target.value)}
            className="w-full rounded-xl border border-border bg-background px-4 py-3 text-sm text-foreground"
          />
        </div>

        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <label
              htmlFor="withdrawal-amount"
              className="text-sm font-medium text-foreground"
            >
              Amount
            </label>
            <button
              type="button"
              onClick={() => {
                setAmountValue(balanceRaw.replace(/,/g, ""));
                setErrors((previous) => ({
                  ...previous,
                  amount: undefined,
                }));
              }}
              disabled={walletsQuery.isLoading || walletsQuery.isError}
              className="text-xs font-medium text-primary hover:underline disabled:opacity-40"
            >
              Max
            </button>
          </div>
          <input
            id="withdrawal-amount"
            name="amount"
            type="text"
            inputMode="decimal"
            autoComplete="off"
            placeholder="0.00"
            value={amountValue}
            onChange={(event) => {
              const next = event.target.value;
              setAmountValue(next);
              if (errors.amount) {
                setErrors((previous) => ({
                  ...previous,
                  amount: validateAmount(next),
                }));
              }
            }}
            onBlur={() => {
              if (amountValue.trim()) {
                setErrors((previous) => ({
                  ...previous,
                  amount: validateAmount(amountValue),
                }));
              }
            }}
            aria-invalid={Boolean(errors.amount)}
            aria-describedby={
              errors.amount ? "withdrawal-amount-error" : undefined
            }
            className="w-full rounded-xl border border-border bg-background px-4 py-3 text-sm text-foreground"
          />
          {errors.amount && (
            <p
              id="withdrawal-amount-error"
              role="alert"
              className="text-sm text-destructive"
            >
              {errors.amount}
            </p>
          )}
          <p className="text-xs text-muted-foreground">
            Network fee: Unknown until the provider quotes it.
          </p>
        </div>

        <div className="flex gap-3 pt-2">
          <button
            type="button"
            onClick={handleCancel}
            className="flex-1 rounded-xl border border-border px-4 py-3 text-sm font-medium text-foreground hover:bg-muted"
          >
            Cancel
          </button>
          <button
            type="submit"
            className="flex-1 rounded-xl bg-primary px-4 py-3 text-sm font-medium text-primary-foreground hover:bg-primary/90"
          >
            Continue
          </button>
        </div>
      </form>
    </div>
  );
}

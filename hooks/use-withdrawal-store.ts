"use client";

import { useCallback, useSyncExternalStore } from "react";

export type WithdrawalStep = "form" | "review" | "success";
export type WithdrawalTransactionStatus = "success" | "failed" | "pending";

export interface WithdrawalFormData {
  currency: string;
  amount: string;
  walletAddress: string;
  memo: string;
}

export interface WithdrawalState extends WithdrawalFormData {
  step: WithdrawalStep;
  transactionId: string | null;
  transactionStatus: WithdrawalTransactionStatus | null;
  errorMessage: string | null;
  setStep: (step: WithdrawalStep) => void;
  setFormData: (data: Partial<WithdrawalFormData>) => void;
  setTransactionResult: (
    transactionId: string | null,
    status: WithdrawalTransactionStatus,
    errorMessage?: string | null,
  ) => void;
  close: () => void;
  reset: () => void;
}

export const initialWithdrawalState: WithdrawalFormData & {
  step: WithdrawalStep;
  transactionId: string | null;
  transactionStatus: WithdrawalTransactionStatus | null;
  errorMessage: string | null;
} = {
  step: "form",
  currency: "USDC",
  amount: "",
  walletAddress: "",
  memo: "",
  transactionId: null,
  transactionStatus: null,
  errorMessage: null,
};

const listeners = new Set<() => void>();

function emit() {
  for (const listener of listeners) listener();
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

function reset() {
  state = buildState();
  emit();
}

function setStep(step: WithdrawalStep) {
  state = { ...state, step };
  emit();
}

function setFormData(data: Partial<WithdrawalFormData>) {
  state = { ...state, ...data };
  emit();
}

function setTransactionResult(
  transactionId: string | null,
  transactionStatus: WithdrawalTransactionStatus,
  errorMessage: string | null = null,
) {
  state = {
    ...state,
    transactionId,
    transactionStatus,
    errorMessage,
  };
  emit();
}

function close() {
  reset();
}

const actions = {
  setStep,
  setFormData,
  setTransactionResult,
  close,
  reset,
};

function buildState(): WithdrawalState {
  return {
    ...initialWithdrawalState,
    ...actions,
  };
}

let state: WithdrawalState = buildState();

function getState() {
  return state;
}

export const withdrawalStore = {
  getState,
  subscribe,
  setStep,
  setFormData,
  setTransactionResult,
  close,
  reset,
};

export function useWithdrawalStore(): WithdrawalState;
export function useWithdrawalStore<T>(selector: (state: WithdrawalState) => T): T;
export function useWithdrawalStore<T>(
  selector?: (state: WithdrawalState) => T,
): T | WithdrawalState {
  const getSnapshot = useCallback(
    () => (selector ? selector(state) : state),
    [selector],
  );
  const getServerSnapshot = useCallback(
    () => (selector ? selector(state) : state),
    [selector],
  );

  return useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);
}

export default useWithdrawalStore;

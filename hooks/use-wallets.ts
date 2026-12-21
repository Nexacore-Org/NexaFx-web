"use client";

import { useEffect, useState } from "react";
import { getProfile } from "@/lib/api/users";

export type Wallet = {
  depositAddress: string;
  memo?: string | null;
};

type UseWalletsState = {
  depositAddress: string;
  memo: string | null;
  isLoading: boolean;
  error: string | null;
  refetch: () => void;
};

export function useWallets(): UseWalletsState {
  const [depositAddress, setDepositAddress] = useState("");
  const [memo, setMemo] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [version, setVersion] = useState(0);

  useEffect(() => {
    let cancelled = false;

    const load = async () => {
      setIsLoading(true);
      setError(null);
      try {
        const profile = await getProfile();
        if (cancelled) return;
        const addr = profile?.walletAddress?.trim() ?? "";
        const profileMemo =
          (profile as { memo?: string | null; walletMemo?: string | null }).memo ??
          (profile as { memo?: string | null; walletMemo?: string | null }).walletMemo ??
          null;
        setDepositAddress(addr);
        setMemo(typeof profileMemo === "string" && profileMemo.trim() ? profileMemo.trim() : null);
      } catch (err) {
        if (cancelled) return;
        setError(err instanceof Error ? err.message : "Failed to load wallet details");
        setDepositAddress("");
        setMemo(null);
      } finally {
        if (!cancelled) setIsLoading(false);
      }
    };

    void load();
    return () => {
      cancelled = true;
    };
  }, [version]);

  return {
    depositAddress,
    memo,
    isLoading,
    error,
    refetch: () => setVersion((v) => v + 1),
  };
}

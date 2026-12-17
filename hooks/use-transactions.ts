"use client";

import { useEffect } from "react";
import {
  keepPreviousData,
  useQuery,
  useQueryClient,
  type QueryClient,
} from "@tanstack/react-query";
import {
  fetchTransactions,
  type TransactionsQuery,
  type TransactionsResponse,
} from "@/lib/api/transactions";
import { queryKeys } from "@/lib/query-keys";

export function useTransactions(query: TransactionsQuery = {}) {
  const queryClient = useQueryClient();
  const result = useQuery<TransactionsResponse, Error>({
    queryKey: [...queryKeys.transactions, query],
    queryFn: () => fetchTransactions(query),
    staleTime: 30_000,
    // #1395: keep the current page on screen while the next one loads.
    placeholderData: keepPreviousData,
  });

  const nextCursor = result.isPlaceholderData ? undefined : result.data?.nextCursor;
  useEffect(() => {
    if (!nextCursor) return;
    const nextQuery = { ...query, cursor: nextCursor };
    void queryClient.prefetchQuery({
      queryKey: [...queryKeys.transactions, nextQuery],
      queryFn: () => fetchTransactions(nextQuery),
      staleTime: 30_000,
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps -- query identity changes every render
  }, [nextCursor, queryClient, JSON.stringify(query)]);

  return result;
}

/**
 * Invalidates the transactions query cache so fresh data is fetched after a
 * conversion or withdrawal.
 */
export function invalidateTransactions(queryClient: QueryClient) {
  return queryClient.invalidateQueries({
    queryKey: queryKeys.transactions,
  });
}

export function useInvalidateTransactions() {
  const queryClient = useQueryClient();
  return () => invalidateTransactions(queryClient);
}

import { ApiError, apiRequest } from "../api-client";
import { generateIdempotencyKey, idempotencyHeader } from "../idempotency";
import type { SortDirection, SortField } from "../transaction-sort";

/** Resolve API paths against the configured backend base (#1168). */
function apiUrl(path: string): string {
  const base = (process.env.NEXT_PUBLIC_API_URL ?? "/api").replace(/\/$/, "");
  return `${base}${path.startsWith("/") ? path : `/${path}`}`;
}

/**
 * NOTE: The backend transactions contract is NOT confirmed. The app has no reachable
 * backend, so the shapes below are documented assumptions kept in this module.
 * Every field is normalised at the read boundary with `??`, so a partial response
 * renders safely rather than crashing.
 */

export type TransactionType = "convert" | "deposit" | "withdraw" | "transfer";
export type TransactionStatus = "completed" | "pending" | "failed";

export interface Transaction {
  id: string;
  type: TransactionType;
  status: TransactionStatus;
  sourceAmount: number;
  sourceCurrency: string;
  destinationAmount?: number;
  destinationCurrency?: string;
  /** Exchange rate applied (source per destination unit). */
  rate?: number;
  /** Fee charged in source currency. */
  fee?: number;
  createdAt: string;
  updatedAt?: string;
  counterparty?: string;
  /** Stellar memo attached to the on-chain operation. */
  memo?: string;
  description?: string;
  /** Stellar transaction hash (hex). */
  hash?: string;
  /** Human-readable reference ID (may differ from internal UUID). */
  referenceId?: string;
}

export interface TransactionsQuery {
  limit?: number;
  /** Zero-based page index for page-based pagination. */
  page?: number;
  cursor?: string;
  type?: TransactionType;
  status?: TransactionStatus;
  currency?: string;
  search?: string;
  dateFrom?: string;
  dateTo?: string;
  /** Server-side sort field; omitted when the caller uses the default. */
  sort?: SortField;
  /** Server-side sort direction; omitted when the caller uses the default. */
  dir?: SortDirection;
}

export interface TransactionsResponse {
  transactions: Transaction[];
  nextCursor?: string | null;
  total?: number;
  /** Total number of pages when using page-based pagination. */
  totalPages?: number;
  /** Current page (0-based). */
  page?: number;
  /** True for the local development fallback, which needs client-side sorting. */
  isFallback?: boolean;
}

/**
 * Maps a `TransactionStatus` to the label shown in the withdrawal success pill.
 * `completed` -> "Completed", `failed` -> "Failed", `pending` -> "Pending".
 */
export function getTransactionStatusLabel(status: TransactionStatus): string {
  switch (status) {
    case "completed":
      return "Completed";
    case "failed":
      return "Failed";
    case "pending":
    default:
      return "Pending";
  }
}

/**
 * A transaction is final once it reaches `completed` or `failed`; polling
 * should stop at that point.
 */
export function isFinalTransactionStatus(status: TransactionStatus): boolean {
  return status === "completed" || status === "failed";
}

/**
 * Thrown when a money-moving request succeeds but the backend response does not
 * include a transaction id. Callers should treat this as a failed operation.
 */
export class MissingTransactionIdError extends Error {
  constructor(operation: string) {
    super(`${operation} response did not include a transaction id`);
    this.name = "MissingTransactionIdError";
  }
}

function num(val: unknown, fallback = 0): number {
  if (typeof val === "number" && Number.isFinite(val)) return val;
  if (typeof val === "string") {
    const parsed = parseFloat(val);
    if (Number.isFinite(parsed)) return parsed;
  }
  return fallback;
}

function str(val: unknown, fallback = ""): string {
  return typeof val === "string" ? val : fallback;
}

/**
 * Extract a transaction id from a create response, throwing a typed error when
 * the backend omits it instead of silently casting `undefined` to a string.
 */
function requireTransactionId(data: unknown, operation: string): string {
  const id =
    data && typeof data === "object"
      ? (data as Record<string, unknown>).transactionId ??
        (data as Record<string, unknown>).id
      : undefined;
  if (typeof id !== "string" || id.length === 0) {
    throw new MissingTransactionIdError(operation);
  }
  return id;
}

export function normaliseTransaction(raw: unknown): Transaction {
  if (!raw || typeof raw !== "object") {
    return {
      id: "unknown",
      type: "convert",
      status: "completed",
      sourceAmount: 0,
      sourceCurrency: "USD",
      createdAt: new Date().toISOString(),
    };
  }

  const d = raw as Record<string, unknown>;
  const rawType = str(d.type).toLowerCase();
  const type: TransactionType = [
    "convert",
    "deposit",
    "withdraw",
    "transfer",
  ].includes(rawType)
    ? (rawType as TransactionType)
    : "convert";

  const rawStatus = str(d.status).toLowerCase();
  const status: TransactionStatus = ["completed", "pending", "failed"].includes(
    rawStatus,
  )
    ? (rawStatus as TransactionStatus)
    : "pending";

  const destAmt =
    d.destinationAmount !== undefined ? num(d.destinationAmount) : undefined;
  const destCurr =
    typeof d.destinationCurrency === "string"
      ? d.destinationCurrency
      : undefined;

  return {
    id: str(d.id),
    type,
    status,
    sourceAmount: num(d.sourceAmount ?? d.amount),
    sourceCurrency: str(d.sourceCurrency ?? d.currency, "USD").toUpperCase(),
    destinationAmount: destAmt,
    destinationCurrency: destCurr ? destCurr.toUpperCase() : undefined,
    rate: d.rate !== undefined ? num(d.rate) : undefined,
    fee: d.fee !== undefined ? num(d.fee) : undefined,
    createdAt: str(d.createdAt ?? d.timestamp),
    updatedAt: typeof d.updatedAt === "string" ? d.updatedAt : undefined,
    counterparty:
      typeof d.counterparty === "string" ? d.counterparty : undefined,
    memo: typeof d.memo === "string" ? d.memo : undefined,
    description: typeof d.description === "string" ? d.description : undefined,
    hash: typeof d.hash === "string" ? d.hash : undefined,
    referenceId: typeof d.referenceId === "string" ? d.referenceId : undefined,
  };
}

export async function fetchTransactions(
  query: TransactionsQuery = {},
): Promise<TransactionsResponse> {
  try {
    const queryParams: Record<string, string | number> = {};
    if (query.limit) queryParams.limit = query.limit;
    if (query.cursor) queryParams.cursor = query.cursor;
    if (query.type) queryParams.type = query.type;
    if (query.status) queryParams.status = query.status;
    if (query.currency) queryParams.currency = query.currency;
    if (query.search) queryParams.search = query.search;
    if (query.dateFrom) queryParams.dateFrom = query.dateFrom;
    if (query.dateTo) queryParams.dateTo = query.dateTo;
    if (query.page !== undefined) queryParams.page = query.page;
    if (query.sort) queryParams.sort = query.sort;
    if (query.dir) queryParams.dir = query.dir;

    const data = await apiRequest<unknown>(apiUrl("/transactions"), {
      query: queryParams,
    });

    if (!data || typeof data !== "object") {
      return { transactions: [] };
    }

    const res = data as Record<string, unknown>;
    const rawList = Array.isArray(res.transactions)
      ? res.transactions
      : Array.isArray(data)
        ? data
        : [];

    const total = typeof res.total === "number" ? res.total : rawList.length;
    const limit = query.limit ?? 10;

    return {
      transactions: rawList
        .filter(
          (item) =>
            item &&
            typeof item === "object" &&
            typeof (item as Record<string, unknown>).id === "string",
        )
        .map(normaliseTransaction),
      nextCursor: typeof res.nextCursor === "string" ? res.nextCursor : null,
      total,
      totalPages:
        typeof res.totalPages === "number"
          ? res.totalPages
          : Math.ceil(total / limit),
      page: query.page ?? 0,
    };
  } catch (err) {
    if (
      isTransactionFallbackEnabled() &&
      err instanceof ApiError &&
      err.isNetworkError
    ) {
      return getFallbackTransactions(query.limit ?? 5, query.page ?? 0);
    }
    throw err;
  }
}

function isTransactionFallbackEnabled(): boolean {
  return (
    process.env.NODE_ENV === "development" &&
    process.env.NEXT_PUBLIC_API_MOCKING === "enabled"
  );
}

function getFallbackTransactions(
  limit: number,
  page = 0,
): TransactionsResponse {
  const fallbackList: Transaction[] = [
    {
      id: "tx-1",
      type: "convert",
      status: "completed",
      sourceAmount: 100,
      sourceCurrency: "USDC",
      destinationAmount: 155000,
      destinationCurrency: "NGN",
      rate: 1550,
      fee: 0.5,
      createdAt: new Date(Date.now() - 1000 * 60 * 30).toISOString(),
      description: "Convert USDC to NGN",
      referenceId: "REF-001",
    },
    {
      id: "tx-2",
      type: "deposit",
      status: "completed",
      sourceAmount: 250,
      sourceCurrency: "USDC",
      createdAt: new Date(Date.now() - 1000 * 60 * 60 * 2).toISOString(),
      description: "Deposit via Stellar Horizon",
      hash: "abc123def456abc123def456abc123def456abc123def456abc123def456abc1",
      referenceId: "REF-002",
    },
    {
      id: "tx-3",
      type: "withdraw",
      status: "completed",
      sourceAmount: 50000,
      sourceCurrency: "NGN",
      createdAt: new Date(Date.now() - 1000 * 60 * 60 * 24).toISOString(),
      counterparty: "Access Bank ****1234",
      description: "Bank transfer payout",
      fee: 100,
      referenceId: "REF-003",
    },
    {
      id: "tx-4",
      type: "convert",
      status: "completed",
      sourceAmount: 50,
      sourceCurrency: "EUR",
      destinationAmount: 54.5,
      destinationCurrency: "USDC",
      rate: 1.09,
      createdAt: new Date(Date.now() - 1000 * 60 * 60 * 48).toISOString(),
      description: "Convert EUR to USDC",
      referenceId: "REF-004",
    },
    {
      id: "tx-5",
      type: "transfer",
      status: "pending",
      sourceAmount: 120,
      sourceCurrency: "XLM",
      createdAt: new Date(Date.now() - 1000 * 60 * 60 * 72).toISOString(),
      counterparty: "GABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789ABCDEFGHIJKLMNOPQRS",
      description: "Transfer to external wallet",
      memo: "payment-ref-42",
      referenceId: "REF-005",
    },
  ];

  const start = page * limit;
  const paged = fallbackList.slice(start, start + limit);

  return {
    transactions: paged,
    nextCursor: null,
    total: fallbackList.length,
    totalPages: Math.ceil(fallbackList.length / limit),
    page,
    isFallback: true,
  };
}

export interface CreateWithdrawalParams {
  amount: number;
  currency: string;
  destination: string;
  memo?: string;
}

/**
 * Fetch a single transaction by ID.
 *
 * Returns the transaction if found, or `null` if the server returns 404.
 * Throws for other errors.
 */
/** #1387: user disputes stay hidden until the backend endpoint ships. */
export const disputesEnabled = process.env.NEXT_PUBLIC_DISPUTES_ENABLED === "true";
export type DisputeReason = "not_received" | "wrong_amount" | "charged_but_failed" | "other";

/** #1387: POST /transactions/:id/disputes (endpoint to be confirmed with the backend team). */
export async function createDispute(
  transactionId: string,
  input: { reason: DisputeReason; description: string },
): Promise<{ id: string; status: string }> {
  const data = await apiRequest<Record<string, unknown> | null>(
    apiUrl(`/transactions/${encodeURIComponent(transactionId)}/disputes`),
    { method: "POST", body: input, headers: idempotencyHeader(generateIdempotencyKey()) },
  );
  return { id: String(data?.id ?? ""), status: String(data?.status ?? "open") };
}

export async function fetchTransaction(
  id: string,
): Promise<Transaction | null> {
  try {
    const data = await apiRequest<unknown>(
      apiUrl(`/transactions/${encodeURIComponent(id)}`),
    );
    if (!data) return null;
    return normaliseTransaction(data);
  } catch (err) {
    // 404 / 403 — not found or forbidden. Match on the HTTP status, not the
    // message: the backend's JSON `message` replaces the default text.
    if (
      err instanceof ApiError &&
      err.status !== null &&
      [403, 404].includes(err.status)
    ) {
      return null;
    }
    // Dev fallback: only when the backend is unreachable. HTTP errors such as
    // 401 or 500 must surface instead of rendering a mock transaction.
    if (
      isTransactionFallbackEnabled() &&
      err instanceof ApiError &&
      err.isNetworkError
    ) {
      const { transactions } = getFallbackTransactions(10);
      return transactions.find((tx) => tx.id === id) ?? null;
    }
    throw err;
  }
}

export interface CreateDepositParams {
  amount: number;
  currency: string;
  source?: string;
  memo?: string;
}

export interface CreateSwapParams {
  fromCurrency: string;
  toCurrency: string;
  amount: number;
}

export async function createWithdrawal(
  params: CreateWithdrawalParams,
): Promise<{ transactionId: string }> {
  const idempotencyKey = generateIdempotencyKey();
  const data = await apiRequest<unknown>(apiUrl("/transactions/withdraw"), {
    method: "POST",
    // Pass a plain object: apiRequest serialises the body itself. Passing a
    // JSON string here would double-encode and send a string literal.
    body: {
      amount: params.amount,
      currency: params.currency,
      destination: params.destination,
      memo: params.memo,
    },
    headers: idempotencyHeader(idempotencyKey),
  });

  return { transactionId: requireTransactionId(data, "createWithdrawal") };
}

export async function createDeposit(
  params: CreateDepositParams,
): Promise<{ transactionId: string }> {
  const idempotencyKey = generateIdempotencyKey();
  const data = await apiRequest<unknown>(apiUrl("/transactions/deposit"), {
    method: "POST",
    // Pass a plain object: apiRequest serialises the body itself. Passing a
    // JSON string here would double-encode and send a string literal.
    body: {
      amount: params.amount,
      currency: params.currency,
      source: params.source,
      memo: params.memo,
    },
    headers: idempotencyHeader(idempotencyKey),
  });

  return { transactionId: requireTransactionId(data, "createDeposit") };
}

export async function createSwap(
  params: CreateSwapParams,
  idempotencyKey?: string,
): Promise<{ transactionId: string }> {
  const key = idempotencyKey ?? generateIdempotencyKey();
  // NOTE: pass a plain object, not JSON.stringify — apiRequest serialises the
  // body itself, so stringifying here would double-encode the payload.
  const data = await apiRequest<unknown>(apiUrl("/transactions/swap"), {
    method: "POST",
    body: {
      fromCurrency: params.fromCurrency,
      toCurrency: params.toCurrency,
      amount: params.amount,
    },
    headers: idempotencyHeader(key),
  });

  return { transactionId: requireTransactionId(data, "createSwap") };
}

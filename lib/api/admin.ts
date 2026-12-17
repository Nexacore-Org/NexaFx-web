import { apiRequest } from "../api-client";

function toApiBase(path: string): string {
  const base = process.env.NEXT_PUBLIC_API_URL?.replace(/\/$/, "") ?? "/api";
  return `${base}${path}`;
}

/* -------------------------------------------------------------------------- */
/* Admin transactions                                                         */
/* -------------------------------------------------------------------------- */

export interface AdminTransaction {
  id: string;
  reference: string;
  type: string;
  amount: string;
  currency: string;
  status: string;
  createdAt: string;
  counterparty?: string | null;
}

export interface AdminTransactionsQuery {
  page?: number;
  pageSize?: number;
  search?: string;
  type?: string;
  status?: string;
  from?: string;
  to?: string;
}

export interface AdminTransactionsResponse {
  transactions: AdminTransaction[];
  total: number;
  page: number;
  pageSize: number;
}

export async function getAdminTransactions(
  query: AdminTransactionsQuery,
): Promise<AdminTransactionsResponse> {
  const data = await apiRequest<Partial<AdminTransactionsResponse>>(
    toApiBase("/admin/transactions"),
    {
      query: {
        page: query.page ?? 1,
        pageSize: query.pageSize ?? 20,
        search: query.search ?? "",
        type: query.type ?? "",
        status: query.status ?? "",
        from: query.from ?? "",
        to: query.to ?? "",
      },
    },
  );
  return {
    transactions: (data.transactions ?? []).map((t) => ({
      id: t.id ?? "",
      reference: t.reference ?? "",
      type: t.type ?? "",
      amount: t.amount ?? "0",
      currency: t.currency ?? "",
      status: t.status ?? "",
      createdAt: t.createdAt ?? "",
      counterparty: t.counterparty ?? null,
    })),
    total: data.total ?? 0,
    page: data.page ?? 1,
    pageSize: data.pageSize ?? 20,
  };
}

/* -------------------------------------------------------------------------- */
/* Admin audit log                                                            */
/* -------------------------------------------------------------------------- */

export interface AdminAuditLogEntry {
  id: string;
  actorId: string;
  actorEmail: string;
  action: string;
  targetType: string;
  targetId: string;
  metadata?: Record<string, unknown> | null;
  createdAt: string;
}

export interface AdminAuditQuery {
  page?: number;
  pageSize?: number;
  action?: string;
  targetType?: string;
  actorEmail?: string;
  from?: string;
  to?: string;
}

export interface AdminAuditResponse {
  entries: AdminAuditLogEntry[];
  total: number;
  page: number;
  pageSize: number;
}

export async function getAuditLog(
  query: AdminAuditQuery,
): Promise<AdminAuditResponse> {
  const data = await apiRequest<Partial<AdminAuditResponse>>(
    toApiBase("/admin/audit-log"),
    {
      query: {
        page: query.page ?? 1,
        pageSize: query.pageSize ?? 20,
        action: query.action ?? "",
        targetType: query.targetType ?? "",
        actorEmail: query.actorEmail ?? "",
        from: query.from ?? "",
        to: query.to ?? "",
      },
    },
  );
  return {
    entries: (data.entries ?? []).map((e) => ({
      id: e.id ?? "",
      actorId: e.actorId ?? "",
      actorEmail: e.actorEmail ?? "",
      action: e.action ?? "",
      targetType: e.targetType ?? "",
      targetId: e.targetId ?? "",
      metadata: e.metadata ?? null,
      createdAt: e.createdAt ?? "",
    })),
    total: data.total ?? 0,
    page: data.page ?? 1,
    pageSize: data.pageSize ?? 20,
  };
}

/* -------------------------------------------------------------------------- */
/* Admin transaction detail (#1217)                                           */
/* -------------------------------------------------------------------------- */

export async function getAdminTransaction(
  id: string,
): Promise<AdminTransaction | null> {
  const t = await apiRequest<Partial<AdminTransaction> | null>(
    toApiBase(`/admin/transactions/${encodeURIComponent(id)}`),
  ).catch((err: { status?: number }) => {
    if (err?.status === 404) return null;
    throw err;
  });
  if (!t) return null;
  return {
    id: t.id ?? id,
    reference: t.reference ?? "",
    type: t.type ?? "",
    amount: t.amount ?? "0",
    currency: t.currency ?? "",
    status: t.status ?? "",
    createdAt: t.createdAt ?? "",
    counterparty: t.counterparty ?? null,
  };
}

/* -------------------------------------------------------------------------- */
/* Admin overview counts (#1410)                                              */
/* -------------------------------------------------------------------------- */

export type AdminOverviewMetricKey =
  | "users"
  | "transactionsToday"
  | "openDisputes"
  | "pendingKyc";

/**
 * A single overview count. `value` is `null` when the backend does not expose
 * the endpoint (404/405/501) or returns no usable count: the UI then shows
 * "unavailable" instead of inventing a number.
 */
export interface AdminOverviewMetric {
  key: AdminOverviewMetricKey;
  value: number | null;
}

const UNAVAILABLE_STATUSES = new Set([404, 405, 501]);

/** Today's date (YYYY-MM-DD) in the platform's reporting time zone. */
export function adminToday(now: Date = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Africa/Lagos",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(now);
}

/** Reads a count from a list response: `total` wins, else the list length. */
export function countFromResponse(data: unknown, listKey: string): number | null {
  if (Array.isArray(data)) return data.length;
  if (!data || typeof data !== "object") return null;
  const record = data as Record<string, unknown>;
  if (typeof record.total === "number" && Number.isFinite(record.total)) return record.total;
  if (Array.isArray(record[listKey])) return (record[listKey] as unknown[]).length;
  return null;
}

function overviewRequest(
  key: AdminOverviewMetricKey,
  now: Date,
): { path: string; listKey: string; query: Record<string, string | number> } {
  switch (key) {
    case "users":
      return { path: "/admin/users", listKey: "users", query: { page: 1, pageSize: 1 } };
    case "transactionsToday": {
      const today = adminToday(now);
      return {
        path: "/admin/transactions",
        listKey: "transactions",
        query: { page: 1, pageSize: 1, from: today, to: today },
      };
    }
    case "openDisputes":
      return { path: "/admin/disputes", listKey: "disputes", query: { status: "open" } };
    case "pendingKyc":
      return { path: "/admin/kyc", listKey: "submissions", query: { status: "pending" } };
  }
}

export async function getAdminOverviewMetric(
  key: AdminOverviewMetricKey,
  now: Date = new Date(),
): Promise<AdminOverviewMetric> {
  const { path, listKey, query } = overviewRequest(key, now);
  try {
    const data = await apiRequest<unknown>(toApiBase(path), { query });
    return { key, value: countFromResponse(data, listKey) };
  } catch (err) {
    const status = (err as { status?: number | null } | null)?.status;
    if (typeof status === "number" && UNAVAILABLE_STATUSES.has(status)) {
      return { key, value: null };
    }
    throw err;
  }
}

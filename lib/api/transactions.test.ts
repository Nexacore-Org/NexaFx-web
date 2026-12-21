import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ApiError } from "@/lib/api-client";
import {
  createDeposit,
  createWithdrawal,
  fetchTransaction,
  fetchTransactions,
  MissingTransactionIdError,
} from "@/lib/api/transactions";

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllEnvs();
});

function mockJson(status: number, body: unknown) {
  return vi.spyOn(globalThis, "fetch").mockResolvedValue(
    new Response(JSON.stringify(body), {
      status,
      headers: { "content-type": "application/json" },
    }),
  );
}

describe("fetchTransaction", () => {
  it("returns the normalised transaction on success", async () => {
    mockJson(200, { id: "tx-9", type: "deposit", amount: "12.5" });
    const tx = await fetchTransaction("tx-9");
    expect(tx).toMatchObject({
      id: "tx-9",
      type: "deposit",
      sourceAmount: 12.5,
    });
  });

  it("returns null for a 404 whose JSON message hides the status", async () => {
    mockJson(404, { message: "Transaction not found" });
    await expect(fetchTransaction("tx-1")).resolves.toBeNull();
  });

  it("returns null for a 403 whose JSON message hides the status", async () => {
    mockJson(403, { message: "You do not have access" });
    await expect(fetchTransaction("tx-1")).resolves.toBeNull();
  });

  it("surfaces a 500 instead of returning mock data outside production", async () => {
    vi.stubEnv("NODE_ENV", "development");
    mockJson(500, { message: "Internal error" });
    await expect(fetchTransaction("tx-1")).rejects.toMatchObject({
      status: 500,
      message: "Internal error",
    });
  });

  it("surfaces a 401 instead of returning mock data outside production", async () => {
    vi.stubEnv("NODE_ENV", "development");
    mockJson(401, { message: "Unauthorized" });
    await expect(fetchTransaction("tx-1")).rejects.toBeInstanceOf(ApiError);
  });

  it("falls back to mock data on a network error outside production", async () => {
    vi.stubEnv("NODE_ENV", "development");
    vi.stubEnv("NEXT_PUBLIC_API_MOCKING", "enabled");
    vi.spyOn(globalThis, "fetch").mockRejectedValue(
      new TypeError("fetch failed"),
    );
    const tx = await fetchTransaction("tx-1");
    expect(tx?.id).toBe("tx-1");
  });

  it("does not use a network fallback unless explicitly enabled", async () => {
    vi.stubEnv("NODE_ENV", "development");
    vi.spyOn(globalThis, "fetch").mockRejectedValue(
      new TypeError("fetch failed"),
    );

    await expect(fetchTransaction("tx-1")).rejects.toMatchObject({
      isNetworkError: true,
    });
  });

  it("rethrows a network error in production", async () => {
    vi.stubEnv("NODE_ENV", "production");
    vi.spyOn(globalThis, "fetch").mockRejectedValue(
      new TypeError("fetch failed"),
    );
    await expect(fetchTransaction("tx-1")).rejects.toMatchObject({
      isNetworkError: true,
    });
  });
});

describe("fetchTransactions", () => {
  it("sends the query to the endpoint and normalises the page", async () => {
    const fetchSpy = mockJson(200, {
      transactions: [{ id: "tx-7", type: "swap", amount: "3" }, { type: "x" }],
      total: 21,
    });

    const result = await fetchTransactions({
      limit: 10,
      page: 1,
      status: "pending",
    });

    const url = new URL(String(fetchSpy.mock.calls[0][0]));
    expect(url.pathname).toBe("/api/transactions");
    expect(Object.fromEntries(url.searchParams)).toEqual({
      limit: "10",
      page: "1",
      status: "pending",
    });
    expect(result.transactions.map((tx) => tx.id)).toEqual(["tx-7"]);
    expect(result).toMatchObject({ total: 21, totalPages: 3, page: 1 });
  });

  it(
    "uses the development fallback only for network errors with mocking enabled",
    async () => {
      vi.stubEnv("NODE_ENV", "development");
      vi.stubEnv("NEXT_PUBLIC_API_MOCKING", "enabled");
      vi.spyOn(globalThis, "fetch").mockRejectedValue(
        new TypeError("fetch failed"),
      );
      await expect(fetchTransactions()).resolves.toMatchObject({
        isFallback: true,
      });
    },
  );

  it.each([401, 500])(
    "surfaces HTTP %s instead of returning mock data in development",
    async (status) => {
      vi.stubEnv("NODE_ENV", "development");
      vi.stubEnv("NEXT_PUBLIC_API_MOCKING", "enabled");
      mockJson(status, { message: "Request failed" });

      await expect(fetchTransactions()).rejects.toMatchObject({ status });
    },
  );

  it("rethrows network errors when development mocking is not enabled", async () => {
    vi.stubEnv("NODE_ENV", "development");
    vi.spyOn(globalThis, "fetch").mockRejectedValue(
      new TypeError("fetch failed"),
    );

    await expect(fetchTransactions()).rejects.toMatchObject({
      isNetworkError: true,
    });
  });

  it("rethrows in production", async () => {
    vi.stubEnv("NODE_ENV", "production");
    mockJson(500, { message: "Internal error" });
    await expect(fetchTransactions()).rejects.toMatchObject({ status: 500 });
  });
});

describe("transaction creation request bodies", () => {
  const withdrawal = { amount: 10, currency: "XLM", destination: "GDEST" };
  const deposit = { amount: 5, currency: "USDC" };

  const fetchSpy = () => vi.mocked(globalThis.fetch);

  beforeEach(() => {
    mockJson(200, { transactionId: "tx-1" });
  });

  it.each([
    ["createWithdrawal", () => createWithdrawal(withdrawal), withdrawal],
    ["createDeposit", () => createDeposit(deposit), deposit],
  ])("%s serialises the body exactly once", async (_name, run, expected) => {
    await expect(run()).resolves.toEqual({ transactionId: "tx-1" });

    const init = fetchSpy().mock.calls[0][1] as RequestInit;
    expect(JSON.parse(init.body as string)).toEqual(expected);
  });

  it.each([
    ["createWithdrawal", () => createWithdrawal(withdrawal)],
    ["createDeposit", () => createDeposit(deposit)],
  ])("%s throws a typed error without an id", async (_name, run) => {
    mockJson(200, {});
    await expect(run()).rejects.toBeInstanceOf(MissingTransactionIdError);
  });
});

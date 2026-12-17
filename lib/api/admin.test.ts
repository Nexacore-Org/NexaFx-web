import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("../api-client", () => ({ apiRequest: vi.fn() }));
import { apiRequest } from "../api-client";
import { adminToday, countFromResponse, getAdminOverviewMetric, getAdminTransactions, getAuditLog } from "./admin";

const mock = vi.mocked(apiRequest);
beforeEach(() => mock.mockReset());

describe("admin API normalisers", () => {
  it("fills default page, pageSize and query values", async () => {
    mock.mockResolvedValueOnce({});
    expect(await getAdminTransactions({})).toEqual({ transactions: [], total: 0, page: 1, pageSize: 20 });
    expect((mock.mock.calls[0][1] as { query: Record<string, unknown> }).query).toMatchObject({ page: 1, pageSize: 20, search: "" });
  });

  it("fills partial transaction rows", async () => {
    mock.mockResolvedValueOnce({ transactions: [{ id: "t1" }], total: 1 });
    const { transactions } = await getAdminTransactions({ page: 2 });
    expect(transactions[0]).toEqual({ id: "t1", reference: "", type: "", amount: "0", currency: "", status: "", createdAt: "", counterparty: null });
  });

  it("fills partial audit rows", async () => {
    mock.mockResolvedValueOnce({ entries: [{ id: "a1", action: "login" }] });
    const res = await getAuditLog({});
    expect(res.entries[0]).toMatchObject({ id: "a1", action: "login", actorEmail: "", metadata: null });
    expect(res.pageSize).toBe(20);
  });
});

describe("admin overview metrics", () => {
  it("reads total, then list length, else null", () => {
    expect(countFromResponse({ total: 42, users: [] }, "users")).toBe(42);
    expect(countFromResponse({ disputes: [{}, {}] }, "disputes")).toBe(2);
    expect(countFromResponse([{}, {}, {}], "x")).toBe(3);
    expect(countFromResponse({}, "users")).toBeNull();
    expect(countFromResponse(null, "users")).toBeNull();
  });

  it("queries today's transactions in the platform time zone", async () => {
    mock.mockResolvedValueOnce({ total: 7 });
    const now = new Date("2026-03-01T23:30:00Z"); // already 2 March in Lagos
    expect(adminToday(now)).toBe("2026-03-02");
    expect(await getAdminOverviewMetric("transactionsToday", now)).toEqual({ key: "transactionsToday", value: 7 });
    expect(String(mock.mock.calls[0][0])).toContain("/admin/transactions");
    expect((mock.mock.calls[0][1] as { query: Record<string, unknown> }).query).toMatchObject({ from: "2026-03-02", to: "2026-03-02" });
  });

  it("returns null when the endpoint is missing", async () => {
    mock.mockRejectedValueOnce({ status: 404 });
    expect(await getAdminOverviewMetric("pendingKyc")).toEqual({ key: "pendingKyc", value: null });
  });

  it("rethrows other errors", async () => {
    mock.mockRejectedValueOnce({ status: 500 });
    await expect(getAdminOverviewMetric("users")).rejects.toEqual({ status: 500 });
  });
});

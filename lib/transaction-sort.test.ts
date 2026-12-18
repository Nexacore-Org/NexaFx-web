import { describe, expect, it } from "vitest";
import type { Transaction } from "@/lib/api/transactions";
import {
  DEFAULT_SORT,
  parseSortParams,
  serializeSortParams,
  sortTransactions,
  toggleSort,
  type SortField,
  type TransactionSortState,
} from "./transaction-sort";

function tx(overrides: Partial<Transaction>): Transaction {
  return {
    id: "tx-1",
    type: "transfer",
    status: "completed",
    sourceAmount: 100,
    sourceCurrency: "USD",
    createdAt: "2026-01-01T00:00:00.000Z",
    ...overrides,
  };
}

const asc: TransactionSortState = { field: "date", dir: "asc" };
const desc: TransactionSortState = { field: "date", dir: "desc" };

function sortField(
  transactions: Transaction[],
  field: SortField,
  dir: TransactionSortState["dir"],
) {
  return sortTransactions(transactions, { field, dir }).map((t) => t.id);
}

describe("sortTransactions", () => {
  describe("date", () => {
    const rows = [
      tx({ id: "middle", createdAt: "2026-01-02T00:00:00.000Z" }),
      tx({ id: "oldest", createdAt: "2026-01-01T00:00:00.000Z" }),
      tx({ id: "newest", createdAt: "2026-01-03T00:00:00.000Z" }),
    ];

    it("sorts ascending", () => {
      expect(sortField(rows, "date", "asc")).toEqual([
        "oldest",
        "middle",
        "newest",
      ]);
    });

    it("sorts descending", () => {
      expect(sortField(rows, "date", "desc")).toEqual([
        "newest",
        "middle",
        "oldest",
      ]);
    });
  });

  describe("amount", () => {
    const rows = [
      tx({ id: "usd-200", sourceCurrency: "USD", sourceAmount: 200 }),
      tx({ id: "eur-50", sourceCurrency: "EUR", sourceAmount: 50 }),
      tx({ id: "usd-50", sourceCurrency: "USD", sourceAmount: 50 }),
      tx({ id: "eur-300", sourceCurrency: "EUR", sourceAmount: 300 }),
    ];

    it("sorts by currency then amount ascending", () => {
      expect(sortField(rows, "amount", "asc")).toEqual([
        "eur-50",
        "eur-300",
        "usd-50",
        "usd-200",
      ]);
    });

    it("sorts by currency then amount descending", () => {
      expect(sortField(rows, "amount", "desc")).toEqual([
        "usd-200",
        "usd-50",
        "eur-300",
        "eur-50",
      ]);
    });

    it("uses date then id as tie-breakers within the same currency and amount", () => {
      const ties = [
        tx({
          id: "b",
          sourceCurrency: "USD",
          sourceAmount: 100,
          createdAt: "2026-01-02T00:00:00.000Z",
        }),
        tx({
          id: "a",
          sourceCurrency: "USD",
          sourceAmount: 100,
          createdAt: "2026-01-02T00:00:00.000Z",
        }),
        tx({
          id: "c",
          sourceCurrency: "USD",
          sourceAmount: 100,
          createdAt: "2026-01-01T00:00:00.000Z",
        }),
      ];
      expect(sortField(ties, "amount", "asc")).toEqual(["c", "a", "b"]);
    });
  });

  describe("status", () => {
    const rows = [
      tx({ id: "failed", status: "failed" }),
      tx({ id: "pending", status: "pending" }),
      tx({ id: "completed", status: "completed" }),
    ];

    it("sorts ascending", () => {
      expect(sortField(rows, "status", "asc")).toEqual([
        "pending",
        "completed",
        "failed",
      ]);
    });

    it("sorts descending", () => {
      expect(sortField(rows, "status", "desc")).toEqual([
        "failed",
        "completed",
        "pending",
      ]);
    });
  });

  it("is independent of input order for mixed currencies", () => {
    const rows = [
      tx({ id: "usd-200", sourceCurrency: "USD", sourceAmount: 200 }),
      tx({ id: "eur-50", sourceCurrency: "EUR", sourceAmount: 50 }),
      tx({ id: "usd-5", sourceCurrency: "USD", sourceAmount: 5 }),
      tx({ id: "eur-80", sourceCurrency: "EUR", sourceAmount: 80 }),
      tx({ id: "gbp-10", sourceCurrency: "GBP", sourceAmount: 10 }),
    ];

    const permutations = [
      rows,
      [...rows].reverse(),
      [rows[2], rows[0], rows[4], rows[1], rows[3]],
      [rows[4], rows[3], rows[2], rows[1], rows[0]],
    ];

    for (const input of permutations) {
      for (const field of ["date", "amount", "status"] as SortField[]) {
        for (const dir of ["asc", "desc"] as const) {
          expect(sortField(input, field, dir)).toEqual(
            sortField(rows, field, dir),
          );
        }
      }
    }
  });

  it("does not mutate the input array", () => {
    const rows = [
      tx({ id: "b", createdAt: "2026-01-02T00:00:00.000Z" }),
      tx({ id: "a", createdAt: "2026-01-01T00:00:00.000Z" }),
    ];
    const snapshot = [...rows];
    sortTransactions(rows, asc);
    expect(rows).toEqual(snapshot);
  });
});

describe("parseSortParams", () => {
  it("parses valid URLSearchParams", () => {
    const params = new URLSearchParams("sort=amount&dir=asc");
    expect(parseSortParams(params)).toEqual({ field: "amount", dir: "asc" });
  });

  it("parses valid plain records", () => {
    expect(parseSortParams({ sort: "status", dir: "desc" })).toEqual({
      field: "status",
      dir: "desc",
    });
  });

  it("falls back to defaults for missing values", () => {
    expect(parseSortParams(new URLSearchParams())).toEqual(DEFAULT_SORT);
    expect(parseSortParams({})).toEqual(DEFAULT_SORT);
  });

  it("falls back to defaults for unknown values", () => {
    expect(parseSortParams({ sort: "bogus", dir: "sideways" })).toEqual(
      DEFAULT_SORT,
    );
  });

  it("keeps valid field with invalid direction fallback", () => {
    expect(parseSortParams({ sort: "amount", dir: "up" })).toEqual({
      field: "amount",
      dir: DEFAULT_SORT.dir,
    });
  });
});

describe("serializeSortParams", () => {
  it("returns an empty object for the default sort", () => {
    expect(serializeSortParams(DEFAULT_SORT)).toEqual({});
  });

  it("serialises non-default sort states", () => {
    expect(serializeSortParams({ field: "amount", dir: "asc" })).toEqual({
      sort: "amount",
      dir: "asc",
    });
  });
});

describe("toggleSort", () => {
  it("starts ascending on a new field", () => {
    expect(toggleSort(desc, "amount")).toEqual({ field: "amount", dir: "asc" });
  });

  it("toggles direction on the active field", () => {
    expect(toggleSort(asc, "date")).toEqual({ field: "date", dir: "desc" });
    expect(toggleSort(desc, "date")).toEqual({ field: "date", dir: "asc" });
  });
});

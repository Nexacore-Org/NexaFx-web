import type { Transaction } from "@/lib/api/transactions";
import { compareAmounts } from "@/lib/money";

// ---------------------------------------------------------------------------
// Sort types
// ---------------------------------------------------------------------------

export type SortField = "date" | "amount" | "status";
export type SortDirection = "asc" | "desc";

export interface TransactionSortState {
  field: SortField;
  dir: SortDirection;
}

export const DEFAULT_SORT: TransactionSortState = {
  field: "date",
  dir: "desc",
};

// ---------------------------------------------------------------------------
// Parsing / serialisation
// ---------------------------------------------------------------------------

const VALID_FIELDS: SortField[] = ["date", "amount", "status"];
const VALID_DIRS: SortDirection[] = ["asc", "desc"];

/**
 * Parse `?sort=date&dir=desc` from `URLSearchParams` or a plain record.
 * Unknown values fall back to `DEFAULT_SORT`.
 */
export function parseSortParams(
  params: URLSearchParams | Record<string, string>,
): TransactionSortState {
  const get = (key: string): string => {
    if (params instanceof URLSearchParams) return params.get(key) ?? "";
    return params[key] ?? "";
  };

  const field = get("sort");
  const dir = get("dir");

  return {
    field: (VALID_FIELDS.includes(field as SortField)
      ? field
      : DEFAULT_SORT.field) as SortField,
    dir: (VALID_DIRS.includes(dir as SortDirection)
      ? dir
      : DEFAULT_SORT.dir) as SortDirection,
  };
}

/**
 * Serialise a `TransactionSortState` into URL params. If the state matches
 * the default, returns an empty object so the URL stays clean.
 */
export function serializeSortParams(
  s: TransactionSortState,
): Record<string, string> {
  if (s.field === DEFAULT_SORT.field && s.dir === DEFAULT_SORT.dir) return {};
  return { sort: s.field, dir: s.dir };
}

// ---------------------------------------------------------------------------
// Comparison helpers
// ---------------------------------------------------------------------------

const STATUS_ORDER: Record<string, number> = {
  pending: 0,
  completed: 1,
  failed: 2,
};

function compareDates(a: Transaction, b: Transaction): number {
  return new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime();
}

function compareIds(a: Transaction, b: Transaction): number {
  return a.id.localeCompare(b.id);
}

/**
 * Compare two transactions by the given sort field.
 *
 * The comparator defines a total order so sorting is independent of input
 * order (and therefore transitive) even for mixed-currency lists:
 *  - `amount`: currency code first, then amount within that currency.
 *  - All fields fall back to date, then id, as deterministic tie-breakers.
 */
function compareTransactions(
  a: Transaction,
  b: Transaction,
  field: SortField,
): number {
  switch (field) {
    case "date": {
      return compareDates(a, b) || compareIds(a, b);
    }

    case "amount": {
      const byCurrency = a.sourceCurrency.localeCompare(b.sourceCurrency);
      if (byCurrency !== 0) return byCurrency;
      return (
        compareAmounts(a.sourceAmount, b.sourceAmount) ||
        compareDates(a, b) ||
        compareIds(a, b)
      );
    }

    case "status": {
      const oa = STATUS_ORDER[a.status] ?? 99;
      const ob = STATUS_ORDER[b.status] ?? 99;
      return oa - ob || compareDates(a, b) || compareIds(a, b);
    }
  }
}

/**
 * Sort a transaction array by the given `TransactionSortState`.
 * Returns a **new** array; the original is not mutated.
 */
export function sortTransactions(
  transactions: Transaction[],
  sort: TransactionSortState,
): Transaction[] {
  const multiplier = sort.dir === "asc" ? 1 : -1;
  return [...transactions].sort(
    (a, b) => multiplier * compareTransactions(a, b, sort.field),
  );
}

/**
 * Returns the next sort state when a column header is clicked:
 *  - First click on a new column → ascending
 *  - Clicking the active column → toggle direction
 */
export function toggleSort(
  current: TransactionSortState,
  field: SortField,
): TransactionSortState {
  if (current.field !== field) return { field, dir: "asc" };
  return { field, dir: current.dir === "asc" ? "desc" : "asc" };
}

import { describe, expect, it } from "vitest";
import {
  applyDatePreset,
  validateDateRange,
  parseFilters,
  serializeFilters,
  type DatePreset,
} from "./transaction-filters";

// ---------------------------------------------------------------------------
// applyDatePreset
// ---------------------------------------------------------------------------

describe("applyDatePreset", () => {
  /**
   * Build a Date at a given local wall-clock time.
   * When tests run with TZ=Africa/Lagos (UTC+1) a midnight-local Date has
   * toISOString() one hour behind, which would yield yesterday in a UTC-slice
   * implementation.
   */
  function localDate(
    year: number,
    month: number, // 1-based
    day: number,
    hour = 0,
    minute = 0,
    second = 0,
  ): Date {
    return new Date(year, month - 1, day, hour, minute, second);
  }

  it.each<DatePreset>(["7d", "30d", "90d"])(
    "returns today as dateTo for preset %s",
    (preset) => {
      const now = localDate(2024, 1, 15, 0, 30); // 00:30 local
      const { dateTo } = applyDatePreset(preset, now);
      expect(dateTo).toBe("2024-01-15");
    },
  );

  it("7d: dateFrom is 7 days before today in local calendar", () => {
    const now = localDate(2024, 1, 15, 0, 30);
    const { dateFrom, dateTo } = applyDatePreset("7d", now);
    expect(dateFrom).toBe("2024-01-08");
    expect(dateTo).toBe("2024-01-15");
  });

  it("30d: dateFrom is 30 days before today in local calendar", () => {
    const now = localDate(2024, 2, 1, 0, 1); // 00:01 local — UTC is yesterday
    const { dateFrom, dateTo } = applyDatePreset("30d", now);
    expect(dateFrom).toBe("2024-01-02");
    expect(dateTo).toBe("2024-02-01");
  });

  it("90d: dateFrom is 90 days before today in local calendar", () => {
    const now = localDate(2024, 4, 1, 0, 0);
    const { dateFrom, dateTo } = applyDatePreset("90d", now);
    expect(dateFrom).toBe("2024-01-02");
    expect(dateTo).toBe("2024-04-01");
  });

  it("does not shift dates near midnight (UTC+1 scenario)", () => {
    // 00:30 local in UTC+1 is 23:30 the previous day in UTC.
    // toISOString().slice(0,10) would yield yesterday; local formatting must not.
    const now = localDate(2024, 3, 1, 0, 30); // 2024-03-01 00:30 local
    const { dateTo } = applyDatePreset("7d", now);
    expect(dateTo).toBe("2024-03-01");
  });
});

// ---------------------------------------------------------------------------
// validateDateRange
// ---------------------------------------------------------------------------

describe("validateDateRange", () => {
  it("returns null when both values are empty", () => {
    expect(validateDateRange("", "")).toBeNull();
  });

  it("returns null when only one value is provided", () => {
    expect(validateDateRange("2024-01-01", "")).toBeNull();
    expect(validateDateRange("", "2024-01-31")).toBeNull();
  });

  it("returns null when dateFrom equals dateTo", () => {
    expect(validateDateRange("2024-01-15", "2024-01-15")).toBeNull();
  });

  it("returns null when dateFrom is before dateTo", () => {
    expect(validateDateRange("2024-01-01", "2024-01-31")).toBeNull();
  });

  it("returns an error message when dateFrom is after dateTo", () => {
    const result = validateDateRange("2024-02-01", "2024-01-01");
    expect(result).toBeTruthy();
    expect(typeof result).toBe("string");
  });
});

// ---------------------------------------------------------------------------
// parseFilters / serializeFilters round-trip
// ---------------------------------------------------------------------------

describe("parseFilters / serializeFilters round-trip", () => {
  it("round-trips a full filter set through URLSearchParams", () => {
    const original = {
      search: "alice",
      type: "deposit" as const,
      status: "completed" as const,
      currency: "NGN",
      dateFrom: "2024-01-01",
      dateTo: "2024-01-31",
    };

    const serialized = serializeFilters(original);
    const params = new URLSearchParams(serialized);
    const parsed = parseFilters(params);

    expect(parsed).toEqual(original);
  });

  it("omits empty fields from serialization", () => {
    const serialized = serializeFilters({
      search: "",
      type: "",
      status: "",
      currency: "",
      dateFrom: "",
      dateTo: "",
    });
    expect(Object.keys(serialized)).toHaveLength(0);
  });

  it("ignores unknown type values when parsing", () => {
    const params = new URLSearchParams({ type: "unknown_type" });
    const { type } = parseFilters(params);
    expect(type).toBe("");
  });

  it("ignores unknown status values when parsing", () => {
    const params = new URLSearchParams({ status: "unknown_status" });
    const { status } = parseFilters(params);
    expect(status).toBe("");
  });

  it("rejects malformed date strings", () => {
    const params = new URLSearchParams({
      dateFrom: "not-a-date",
      dateTo: "2024-99-99",
    });
    const { dateFrom, dateTo } = parseFilters(params);
    expect(dateFrom).toBe("");
    expect(dateTo).toBe("");
  });

  it("uppercases the currency value", () => {
    const params = new URLSearchParams({ currency: "ngn" });
    const { currency } = parseFilters(params);
    expect(currency).toBe("NGN");
  });
});

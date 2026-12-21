import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  listAlerts,
  normalizeAlert,
  validateAlertInput,
} from "./alerts";

function mockJsonResponse(payload: unknown) {
  const fetchMock = vi.fn().mockResolvedValue(
    new Response(JSON.stringify(payload), {
      status: 200,
      headers: { "content-type": "application/json" },
    }),
  );
  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
}

describe("lib/api/alerts", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  describe("validateAlertInput", () => {
    it("accepts a valid alert input", () => {
      expect(
        validateAlertInput({
          pair: "XLM/USD",
          direction: "above",
          targetRate: 1.25,
        }),
      ).toBeNull();
    });

    it("rejects invalid pairs, directions and rates", () => {
      expect(
        validateAlertInput({
          pair: "XLMUSD",
          direction: "above",
          targetRate: 1,
        }),
      ).toMatch(/pair/i);
      expect(
        validateAlertInput({
          pair: "XLM/USD",
          direction: "sideways",
          targetRate: 1,
        }),
      ).toMatch(/above or below/i);
      expect(
        validateAlertInput({
          pair: "XLM/USD",
          direction: "below",
          targetRate: 0,
        }),
      ).toMatch(/greater than zero/i);
    });
  });

  describe("normalizeAlert", () => {
    it("normalizes snake_case payloads into the expected alert shape", () => {
      const normalized = normalizeAlert({
        id: "alert-1",
        pair: "XLM/USD",
        direction: "below",
        target_rate: 0.25,
        note: "Buy the dip",
        created_at: "2026-01-15T10:00:00.000Z",
        current_rate: 0.31,
        triggered: true,
      });

      expect(normalized).toEqual({
        id: "alert-1",
        pair: "XLM/USD",
        direction: "below",
        targetRate: 0.25,
        note: "Buy the dip",
        createdAt: "2026-01-15T10:00:00.000Z",
        currentRate: 0.31,
        triggered: true,
      });
    });

    it("keeps a missing createdAt null instead of inventing a timestamp", () => {
      const normalized = normalizeAlert({
        id: "alert-2",
        pair: "XLM/USD",
        direction: "above",
        targetRate: 2,
      });

      expect(normalized).not.toBeNull();
      expect(normalized?.createdAt).toBeNull();
    });

    it("rejects malformed entries", () => {
      expect(normalizeAlert(null)).toBeNull();
      expect(normalizeAlert({ id: "alert-3" })).toBeNull();
      expect(
        normalizeAlert({
          id: "alert-4",
          pair: "XLM/USD",
          target_rate: -1,
        }),
      ).toBeNull();
    });
  });

  describe("listAlerts", () => {
    it("normalizes the wrapped object response", async () => {
      mockJsonResponse({
        alerts: [
          {
            id: "alert-1",
            pair: "XLM/USD",
            direction: "above",
            targetRate: 1.5,
            createdAt: "2026-01-15T10:00:00.000Z",
          },
          { id: "broken" },
        ],
        maxAlerts: 5,
      });

      const result = await listAlerts();

      expect(result.maxAlerts).toBe(5);
      expect(result.alerts).toHaveLength(1);
      expect(result.alerts[0]).toMatchObject({
        id: "alert-1",
        pair: "XLM/USD",
        targetRate: 1.5,
      });
    });

    it("still accepts the legacy bare-array response", async () => {
      mockJsonResponse([
        {
          id: "alert-2",
          pair: "USDC/NGN",
          direction: "below",
          targetRate: 1500,
          createdAt: null,
        },
      ]);

      const result = await listAlerts();

      expect(result.maxAlerts).toBe(20);
      expect(result.alerts).toHaveLength(1);
      expect(result.alerts[0]?.createdAt).toBeNull();
    });

    it("applies the maxAlerts fallback cleanly", async () => {
      const manyAlerts = Array.from({ length: 25 }, (_, index) => ({
        id: `alert-${index + 1}`,
        pair: "XLM/USD",
        direction: "above",
        targetRate: 1,
        createdAt: "2026-01-15T10:00:00.000Z",
      }));
      mockJsonResponse({ alerts: manyAlerts });

      const result = await listAlerts();

      expect(result.maxAlerts).toBe(20);
      expect(result.alerts).toHaveLength(manyAlerts.length);
    });
  });
});

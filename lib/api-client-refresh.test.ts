import { afterEach, describe, expect, it, vi } from "vitest";

import { ApiError, apiRequest } from "./api-client";
import { configureApiClient } from "./api-client-refresh";

afterEach(() => {
  configureApiClient(null);
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("API client refresh handling", () => {
  it(
    "calls the auth-failure callback once for concurrent failed refreshes",
    async () => {
      const onRefresh = vi.fn().mockRejectedValue(new Error("refresh failed"));
      const onAuthFailure = vi.fn();
      const fetchMock = vi.fn().mockResolvedValue(
        Response.json({ message: "Unauthorized" }, { status: 401 }),
      );
      vi.stubGlobal("fetch", fetchMock);
      configureApiClient({ onRefresh, onAuthFailure });

      const results = await Promise.allSettled([
        apiRequest("/api/first"),
        apiRequest("/api/second"),
      ]);

      expect(onRefresh).toHaveBeenCalledOnce();
      expect(onAuthFailure).toHaveBeenCalledOnce();
      expect(results.map((result) => result.status)).toEqual([
        "rejected",
        "rejected",
      ]);
      expect(results[0]).toMatchObject({
        reason: expect.objectContaining({ status: 401 }),
      });
      expect(results[1]).toMatchObject({
        reason: expect.any(ApiError),
      });
      expect(fetchMock).toHaveBeenCalledTimes(2);
    },
  );
});

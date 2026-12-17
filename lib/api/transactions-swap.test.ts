// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const { apiRequest } = vi.hoisted(() => ({ apiRequest: vi.fn() }));

vi.mock("../api-client", () => ({
  apiRequest,
  ApiError: class ApiError extends Error {},
}));

import { createSwap, MissingTransactionIdError } from "./transactions";

const params = {
  fromCurrency: "USD",
  toCurrency: "NGN",
  amount: 10,
};

describe("createSwap", () => {
  beforeEach(() => {
    apiRequest.mockReset();
    vi.stubEnv("NEXT_PUBLIC_API_URL", "https://api.test");
  });

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("sends the caller's idempotency key as the Idempotency-Key header", async () => {
    apiRequest.mockResolvedValue({ transactionId: "tx-1" });

    const result = await createSwap(params, "attempt-key-123");

    expect(apiRequest).toHaveBeenCalledWith(
      "https://api.test/transactions/swap",
      expect.objectContaining({
        method: "POST",
        body: params,
        headers: { "Idempotency-Key": "attempt-key-123" },
      }),
    );
    expect(result).toEqual({ transactionId: "tx-1" });
  });

  it("generates an idempotency key when the caller does not provide one", async () => {
    apiRequest.mockResolvedValue({ id: "tx-2" });

    await createSwap(params);

    const headers = apiRequest.mock.calls[0][1].headers as Record<
      string,
      string
    >;
    expect(typeof headers["Idempotency-Key"]).toBe("string");
    expect(headers["Idempotency-Key"].length).toBeGreaterThan(0);
  });

  it("throws a typed error when the response omits the transaction id", async () => {
    apiRequest.mockResolvedValue({ ok: true });

    await expect(createSwap(params, "key")).rejects.toBeInstanceOf(
      MissingTransactionIdError,
    );
  });
});

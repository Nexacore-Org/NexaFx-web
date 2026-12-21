import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  fetchHorizonTransaction,
  isValidTransactionHash,
  stroopsToXlm,
  explorerUrl,
  STROOPS_PER_XLM,
} from "./horizon";

// A valid 64-character hex hash used across tests.
const VALID_HASH =
  "a1b2c3d4e5f6a1b2c3d4e5f6a1b2c3d4e5f6a1b2c3d4e5f6a1b2c3d4e5f6a1b2";

// Minimal Horizon JSON response shape.
const HORIZON_RESPONSE = {
  hash: VALID_HASH,
  ledger: 123456,
  created_at: "2024-01-15T10:30:00Z",
  fee_charged: "100",
  operation_count: 1,
  successful: true,
};

// ---------------------------------------------------------------------------
// isValidTransactionHash
// ---------------------------------------------------------------------------

describe("isValidTransactionHash", () => {
  it("accepts a valid 64-character lowercase hex string", () => {
    expect(isValidTransactionHash(VALID_HASH)).toBe(true);
  });

  it("accepts a valid 64-character uppercase hex string", () => {
    expect(isValidTransactionHash(VALID_HASH.toUpperCase())).toBe(true);
  });

  it("rejects a string shorter than 64 characters", () => {
    expect(isValidTransactionHash(VALID_HASH.slice(0, 63))).toBe(false);
  });

  it("rejects a string longer than 64 characters", () => {
    expect(isValidTransactionHash(VALID_HASH + "0")).toBe(false);
  });

  it("rejects a string with non-hex characters", () => {
    expect(
      isValidTransactionHash(
        "z1b2c3d4e5f6a1b2c3d4e5f6a1b2c3d4e5f6a1b2c3d4e5f6a1b2c3d4e5f6a1b2",
      ),
    ).toBe(false);
  });

  it("rejects an empty string", () => {
    expect(isValidTransactionHash("")).toBe(false);
  });

  it("rejects a plain transaction ID that is not a hex hash", () => {
    expect(isValidTransactionHash("tx_12345")).toBe(false);
  });
});

// ---------------------------------------------------------------------------
// stroopsToXlm
// ---------------------------------------------------------------------------

describe("stroopsToXlm", () => {
  it("converts 10 000 000 stroops to 1.0000000 XLM", () => {
    expect(stroopsToXlm(STROOPS_PER_XLM)).toBe("1.0000000");
  });

  it("converts 1 000 000 stroops to 0.1000000 XLM", () => {
    expect(stroopsToXlm(1_000_000)).toBe("0.1000000");
  });

  it("converts 100 stroops correctly", () => {
    expect(stroopsToXlm(100)).toBe("0.0000100");
  });

  it("produces 7 decimal places", () => {
    const result = stroopsToXlm(STROOPS_PER_XLM);
    expect(result.split(".")[1]).toHaveLength(7);
  });
});

// ---------------------------------------------------------------------------
// explorerUrl
// ---------------------------------------------------------------------------

describe("explorerUrl", () => {
  const originalEnv = process.env.NEXT_PUBLIC_HORIZON_URL;

  afterEach(() => {
    if (originalEnv === undefined) {
      delete process.env.NEXT_PUBLIC_HORIZON_URL;
    } else {
      process.env.NEXT_PUBLIC_HORIZON_URL = originalEnv;
    }
    vi.resetModules();
  });

  it("builds a mainnet explorer URL for the default Horizon endpoint", () => {
    const url = explorerUrl(VALID_HASH);
    // The default HORIZON_URL points to mainnet (no "testnet" substring).
    expect(url).toContain("/public/tx/");
    expect(url).toContain(VALID_HASH);
  });

  it("includes the hash in the URL", () => {
    const url = explorerUrl(VALID_HASH);
    expect(url).toBe(`https://stellar.expert/explorer/public/tx/${VALID_HASH}`);
  });
});

// ---------------------------------------------------------------------------
// fetchHorizonTransaction
// ---------------------------------------------------------------------------

describe("fetchHorizonTransaction", () => {
  const originalFetch = global.fetch;

  beforeEach(() => {
    vi.restoreAllMocks();
  });

  afterEach(() => {
    global.fetch = originalFetch;
    vi.restoreAllMocks();
  });

  it("returns invalid_hash without making a network request for a bad hash", async () => {
    const spy = vi.fn();
    global.fetch = spy;

    const result = await fetchHorizonTransaction("not-a-valid-hash");

    expect(result).toEqual({ status: "invalid_hash" });
    expect(spy).not.toHaveBeenCalled();
  });

  it("returns invalid_hash for a 63-character hex string", async () => {
    const spy = vi.fn();
    global.fetch = spy;

    const result = await fetchHorizonTransaction(VALID_HASH.slice(0, 63));

    expect(result).toEqual({ status: "invalid_hash" });
    expect(spy).not.toHaveBeenCalled();
  });

  it("returns ok with parsed data for a successful Horizon response", async () => {
    global.fetch = vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => HORIZON_RESPONSE,
    } as unknown as Response);

    const result = await fetchHorizonTransaction(VALID_HASH);

    expect(result.status).toBe("ok");
    if (result.status === "ok") {
      expect(result.data.ledger).toBe(123456);
      expect(result.data.createdAt).toBe("2024-01-15T10:30:00Z");
      expect(result.data.feeCharged).toBe(100);
      expect(result.data.operationCount).toBe(1);
      expect(result.data.successful).toBe(true);
      expect(result.data.explorerUrl).toContain(VALID_HASH);
    }
  });

  it("returns not_found for a 404 response", async () => {
    global.fetch = vi.fn().mockResolvedValue({
      ok: false,
      status: 404,
      json: async () => ({ status: 404, title: "Resource Missing" }),
    } as unknown as Response);

    const result = await fetchHorizonTransaction(VALID_HASH);

    expect(result).toEqual({ status: "not_found" });
  });

  it("returns error for a non-404 HTTP error", async () => {
    global.fetch = vi.fn().mockResolvedValue({
      ok: false,
      status: 500,
      json: async () => ({}),
    } as unknown as Response);

    const result = await fetchHorizonTransaction(VALID_HASH);

    expect(result.status).toBe("error");
    if (result.status === "error") {
      expect(result.message).toContain("500");
    }
  });

  it("returns error on network timeout / abort", async () => {
    const abortError = new DOMException(
      "The operation was aborted.",
      "AbortError",
    );
    global.fetch = vi.fn().mockRejectedValue(abortError);

    const result = await fetchHorizonTransaction(VALID_HASH);

    expect(result.status).toBe("error");
  });

  it("returns error when Horizon returns invalid JSON", async () => {
    global.fetch = vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => {
        throw new SyntaxError("Unexpected token");
      },
    } as unknown as Response);

    const result = await fetchHorizonTransaction(VALID_HASH);

    expect(result.status).toBe("error");
    if (result.status === "error") {
      expect(result.message).toContain("JSON");
    }
  });

  it("builds the correct Horizon URL including the hash", async () => {
    let capturedUrl = "";
    global.fetch = vi.fn().mockImplementation((url: string) => {
      capturedUrl = url;
      return Promise.resolve({
        ok: true,
        status: 200,
        json: async () => HORIZON_RESPONSE,
      } as unknown as Response);
    });

    await fetchHorizonTransaction(VALID_HASH);

    expect(capturedUrl).toContain(`/transactions/${VALID_HASH}`);
  });
});

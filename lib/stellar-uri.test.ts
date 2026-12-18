import { describe, expect, it } from "vitest";
import { looksLikeStellarContent, parseStellarUri } from "./stellar-uri";

const ADDRESS = `G${"A".repeat(55)}`;
const ISSUER = `G${"B".repeat(55)}`;
const INVALID_ADDRESS = `G${"A".repeat(54)}`;

function payUri(params: string): string {
  return `web+stellar:pay?destination=${ADDRESS}${params ? `&${params}` : ""}`;
}

describe("parseStellarUri", () => {
  it("accepts a bare Stellar address", () => {
    expect(parseStellarUri(ADDRESS)).toEqual({
      valid: true,
      destination: ADDRESS,
    });
  });

  it("accepts a valid pay URI with all supported fields", () => {
    const uri = payUri(
      [
        "amount=12.50",
        "memo=invoice%201",
        "memo_type=MEMO_TEXT",
        "asset_code=USDC",
        `asset_issuer=${ISSUER}`,
      ].join("&"),
    );

    expect(parseStellarUri(uri)).toEqual({
      valid: true,
      destination: ADDRESS,
      amount: "12.50",
      memo: "invoice 1",
      memoType: "MEMO_TEXT",
      assetCode: "USDC",
      assetIssuer: ISSUER,
    });
  });

  it("accepts the scheme and operation case-insensitively", () => {
    const result = parseStellarUri(`WEB+STELLAR:PAY?destination=${ADDRESS}`);
    expect(result).toEqual({ valid: true, destination: ADDRESS });
  });

  it("rejects empty or whitespace-only input", () => {
    expect(parseStellarUri("")).toEqual({
      valid: false,
      error: "Empty QR code",
    });
    expect(parseStellarUri("   ")).toEqual({
      valid: false,
      error: "Empty QR code",
    });
  });

  it.each([
    "web+stellar:payment?destination=" + ADDRESS,
    "web+stellar:payload?destination=" + ADDRESS,
    "web+stellar:tx?destination=" + ADDRESS,
    "web+stellar:pay",
  ])("rejects malformed or unsupported URI %s", (uri) => {
    const result = parseStellarUri(uri);
    expect(result.valid).toBe(false);
    expect(result.error).toBeTruthy();
  });

  it("rejects a URI with a missing destination", () => {
    const result = parseStellarUri("web+stellar:pay?amount=10");
    expect(result.valid).toBe(false);
    expect(result.error).toMatch(/destination/i);
  });

  it("rejects an invalid destination address", () => {
    const result = parseStellarUri(
      `web+stellar:pay?destination=${INVALID_ADDRESS}`,
    );
    expect(result.valid).toBe(false);
    expect(result.error).toMatch(/destination address/i);
  });

  it("rejects a bare string that is not a valid address", () => {
    const result = parseStellarUri("not-a-stellar-code");
    expect(result.valid).toBe(false);
    expect(result.error).toBeTruthy();
  });

  it.each(["0", "0.0", "-1", "1.5.2", "abc", "", "1e3", ".5", "1,000"])(
    "rejects invalid amount %j",
    (amount) => {
      const result = parseStellarUri(
        payUri(`amount=${encodeURIComponent(amount)}`),
      );
      expect(result.valid).toBe(false);
      expect(result.error).toMatch(/amount/i);
    },
  );

  it.each(["0.0000001", "1", "10.25", "1000"])(
    "accepts positive decimal amount %s",
    (amount) => {
      const result = parseStellarUri(payUri(`amount=${amount}`));
      expect(result.valid).toBe(true);
      expect(result.amount).toBe(amount);
    },
  );

  it.each([
    "MEMO_TEXT",
    "MEMO_ID",
    "MEMO_HASH",
    "MEMO_RETURN",
    "text",
    "id",
    "hash",
    "return",
  ])("accepts valid memo_type %s", (memoType) => {
    const result = parseStellarUri(payUri(`memo_type=${memoType}`));
    expect(result.valid).toBe(true);
    expect(result.memoType).toBe(memoType);
  });

  it.each(["MEMO_FOO", "bogus", "", "text2"])(
    "rejects invalid memo_type %j",
    (memoType) => {
      const result = parseStellarUri(
        payUri(`memo_type=${encodeURIComponent(memoType)}`),
      );
      expect(result.valid).toBe(false);
      expect(result.error).toMatch(/memo_type/i);
    },
  );

  it("accepts a valid asset issuer address", () => {
    const result = parseStellarUri(payUri(`asset_issuer=${ISSUER}`));
    expect(result.valid).toBe(true);
    expect(result.assetIssuer).toBe(ISSUER);
  });

  it.each([INVALID_ADDRESS, "", "not-an-address", `S${"A".repeat(55)}`])(
    "rejects invalid asset issuer %j",
    (issuer) => {
      const result = parseStellarUri(
        payUri(`asset_issuer=${encodeURIComponent(issuer)}`),
      );
      expect(result.valid).toBe(false);
      expect(result.error).toMatch(/asset issuer/i);
    },
  );
});

describe("looksLikeStellarContent", () => {
  it("recognises bare addresses and pay URIs", () => {
    expect(looksLikeStellarContent(ADDRESS)).toBe(true);
    expect(looksLikeStellarContent(`  ${payUri("")}  `)).toBe(true);
  });

  it("rejects unrelated strings", () => {
    expect(looksLikeStellarContent("https://example.com")).toBe(false);
    expect(looksLikeStellarContent("G123")).toBe(false);
    expect(looksLikeStellarContent("")).toBe(false);
  });
});

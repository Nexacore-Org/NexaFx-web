import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("../api-client", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../api-client")>();
  return { ...actual, apiRequest: vi.fn() };
});

import { ApiError, apiRequest } from "../api-client";
import {
  IdentityVerificationError,
  fetchKycStatus,
  normaliseKycStatus,
  offersDocumentFallback,
  submitBvn,
} from "./kyc";

const mock = vi.mocked(apiRequest);

beforeEach(() => {
  mock.mockReset();
});

describe("normaliseKycStatus", () => {
  it("normalises a complete camelCase payload", () => {
    expect(
      normaliseKycStatus({
        status: "rejected",
        rejectionReason: "Document was blurry",
        limitsAvailable: true,
        requiredMethod: "document",
        tiers: [
          {
            id: "tier-2",
            label: "Tier 2",
            perTransaction: 1000,
            perDay: 5000,
            perMonth: 50000,
          },
        ],
      }),
    ).toEqual({
      status: "rejected",
      rejectionReason: "Document was blurry",
      limitsAvailable: true,
      requiredMethod: "document",
      tiers: [
        {
          id: "tier-2",
          label: "Tier 2",
          limits: {
            perTransaction: 1000,
            perDay: 5000,
            perMonth: 50000,
          },
        },
      ],
    });
  });

  it("normalises snake_case fields", () => {
    expect(
      normaliseKycStatus({
        status: "approved",
        rejection_reason: "should be ignored",
        limits_available: true,
        required_method: "nin",
        tiers: [
          {
            id: "tier-1",
            per_transaction: 10,
            per_day: 20,
            per_month: 30,
          },
        ],
      }),
    ).toEqual({
      status: "approved",
      rejectionReason: null,
      limitsAvailable: true,
      requiredMethod: "nin",
      tiers: [
        {
          id: "tier-1",
          label: "tier-1",
          limits: {
            perTransaction: 10,
            perDay: 20,
            perMonth: 30,
          },
        },
      ],
    });
  });

  it("falls back to not_started for unknown status values", () => {
    const result = normaliseKycStatus({
      status: "under_review",
      limitsAvailable: true,
    });
    expect(result.status).toBe("not_started");
    expect(result.limitsAvailable).toBe(true);
  });

  it("clears rejectionReason unless status is rejected", () => {
    expect(
      normaliseKycStatus({
        status: "pending",
        rejectionReason: "Not applicable",
      }).rejectionReason,
    ).toBeNull();
    expect(
      normaliseKycStatus({ status: "rejected" }).rejectionReason,
    ).toBeNull();
  });

  it("handles unknown requiredMethod and non-boolean limitsAvailable", () => {
    const result = normaliseKycStatus({
      status: "pending",
      requiredMethod: "passport",
      limitsAvailable: "yes",
    });
    expect(result.requiredMethod).toBeNull();
    expect(result.limitsAvailable).toBe(false);
  });

  it("skips malformed tiers and ignores non-numeric or non-finite limits", () => {
    const result = normaliseKycStatus({
      status: "pending",
      tiers: [
        null,
        "nope",
        { label: "Missing id" },
        {
          id: "tier-a",
          label: "",
          perTransaction: "100",
          perDay: Number.NaN,
          perMonth: Number.POSITIVE_INFINITY,
        },
        { id: "tier-b", perDay: 0 },
      ],
    });

    expect(result.tiers).toEqual([
      { id: "tier-a", label: "tier-a", limits: null },
      {
        id: "tier-b",
        label: "tier-b",
        limits: { perTransaction: undefined, perDay: 0, perMonth: undefined },
      },
    ]);
  });

  it("ignores a non-array tiers field", () => {
    expect(
      normaliseKycStatus({ status: "approved", tiers: "none" }).tiers,
    ).toEqual([]);
  });

  it.each([null, undefined, "nope", 42, [], {}])(
    "returns the empty status for malformed payload %j",
    (raw) => {
      expect(normaliseKycStatus(raw)).toEqual({
        status: "not_started",
        rejectionReason: null,
        limitsAvailable: false,
        tiers: [],
        requiredMethod: null,
      });
    },
  );
});

describe("KYC fetchers and identity error mapping", () => {
  it("normalises the fetchKycStatus response", async () => {
    mock.mockResolvedValueOnce({
      status: "pending",
      required_method: "bvn",
    });
    const result = await fetchKycStatus();
    expect(result.status).toBe("pending");
    expect(result.requiredMethod).toBe("bvn");
    expect(mock).toHaveBeenCalledWith("/api/kyc/status");
  });

  it("maps validation failures to an identity mismatch", async () => {
    mock.mockRejectedValueOnce(
      new ApiError({
        status: 422,
        code: null,
        message: "mismatch",
        details: null,
        isNetworkError: false,
      }),
    );

    await expect(submitBvn("12345678901")).rejects.toMatchObject({
      name: "IdentityVerificationError",
      reason: "mismatch",
    });
  });

  it("maps provider outages to a fallback-friendly error", async () => {
    mock.mockRejectedValueOnce(
      new ApiError({
        status: 503,
        code: null,
        message: "unavailable",
        details: null,
        isNetworkError: false,
      }),
    );

    const error = await submitBvn("12345678901").catch((err: unknown) => err);
    expect(error).toBeInstanceOf(IdentityVerificationError);
    expect(offersDocumentFallback(error)).toBe(true);
  });

  it("maps unknown errors without echoing the identity number", async () => {
    mock.mockRejectedValueOnce(new Error("boom"));
    const error = await submitBvn("12345678901").catch((err: unknown) => err);
    expect(error).toBeInstanceOf(IdentityVerificationError);
    expect((error as Error).message).not.toContain("12345678901");
    expect(offersDocumentFallback(error)).toBe(false);
  });
});



describe("uploadKycDocument", () => {
  class MockXhr {
    static last: MockXhr | null = null;
    status = 200;
    responseText = JSON.stringify({ id: "doc-1" });
    upload = { onprogress: null as ((e: any) => void) | null };
    onerror: (() => void) | null = null;
    onabort: (() => void) | null = null;
    onload: (() => void) | null = null;
    opened: string[] = [];
    sent: any = null;
    aborted = false;

    constructor() {
      MockXhr.last = this;
    }
    open(_method: string, url: string) {
      this.opened.push(url);
    }
    addEventListener() {}
    removeEventListener() {}
    abort() {
      this.aborted = true;
      this.onabort?.();
    }
    send(body: any) {
      this.sent = body;
      this.onload?.();
    }
  }

  beforeEach(() => {
    MockXhr.last = null;
    vi.stubGlobal("XMLHttpRequest", MockXhr as any);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("uploads through the /api/kyc base and returns the document id", async () => {
    const progress: number[] = [];
    const result = await uploadKycDocument({
      kind: "identity",
      file: new File(["x"], "id.jpg", { type: "image/jpeg" }),
      onProgress: (p) => progress.push(p),
    });

    expect(result.id).toBe("doc-1");
    expect(MockXhr.last?.opened).toEqual(["/api/kyc/upload"]);
    expect(progress).toContain(100);
  });

  it("surfaces API error messages with the code", async () => {
    vi.stubGlobal(
      "XMLHttpRequest",
      class extends MockXhr {
        constructor() {
          super();
          this.status = 400;
          this.responseText = JSON.stringify({
            code: "BAD_FILE",
            message: "The file could not be read.",
          });
        }
      } as any,
    );

    await expect(
      uploadKycDocument({
        kind: "identity",
        file: new File(["x"], "id.jpg", { type: "image/jpeg" }),
      }),
    ).rejects.toMatchObject({
      name: "KycUploadError",
      code: "BAD_FILE",
      message: "The file could not be read.",
    });
  });

  it("throws when no document id is returned", async () => {
    vi.stubGlobal(
      "XMLHttpRequest",
      class extends MockXhr {
        constructor() {
          super();
          this.responseText = JSON.stringify({ ok: true });
        }
      } as any,
    );

    await expect(
      uploadKycDocument({
        kind: "identity",
        file: new File(["x"], "id.jpg", { type: "image/jpeg" }),
      }),
    ).rejects.toMatchObject({ code: "MISSING_DOCUMENT_ID" });
  });
});

describe("submitKycDocuments", () => {
  it("rejects missing document ids", async () => {
    await expect(
      submitKycDocuments({ documentIds: ["", "doc-2"] }),
    ).rejects.toMatchObject({
      code: "MISSING_DOCUMENT_ID",
    });
    expect(mock).not.toHaveBeenCalled();
  });
});

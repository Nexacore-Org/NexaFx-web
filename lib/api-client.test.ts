import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { ApiError, apiRequest } from "./api-client";

describe("apiRequest error handling", () => {
  const originalFetch = global.fetch;

  beforeEach(() => {
    vi.restoreAllMocks();
  });

  afterEach(() => {
    global.fetch = originalFetch;
    vi.restoreAllMocks();
  });

  it("reports a timed-out request as REQUEST_TIMEOUT", async () => {
    const timeoutError = new DOMException(
      "The operation was aborted due to timeout",
      "TimeoutError",
    );
    global.fetch = vi.fn().mockRejectedValue(timeoutError);

    await expect(apiRequest("/slow")).rejects.toMatchObject({
      name: "ApiError",
      code: "REQUEST_TIMEOUT",
    });
  });

  it("keeps caller-initiated aborts separate from timeouts", async () => {
    const abortError = new DOMException(
      "The operation was aborted",
      "AbortError",
    );
    global.fetch = vi.fn().mockRejectedValue(abortError);

    const error = await apiRequest("/aborted").catch((err: unknown) => err);

    expect(error).toBeInstanceOf(ApiError);
    expect((error as ApiError).code).not.toBe("REQUEST_TIMEOUT");
  });

  it("reports an offline device as NETWORK_ERROR", async () => {
    global.fetch = vi.fn().mockRejectedValue(new TypeError("Failed to fetch"));

    await expect(apiRequest("/offline")).rejects.toMatchObject({
      name: "ApiError",
      code: "NETWORK_ERROR",
    });
  });
});

describe("apiRequest response parsing", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  function respond(body: string | null, status: number, contentType?: string) {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(
        new Response(body, {
          status,
          headers: contentType ? { "content-type": contentType } : {},
        }),
      ),
    );
  }

  it("resolves undefined for a 204 No Content response", async () => {
    respond(null, 204);
    await expect(
      apiRequest("/sessions/abc", { method: "DELETE" }),
    ).resolves.toBeUndefined();
  });

  it("resolves undefined for an empty 200 JSON body", async () => {
    respond("", 200, "application/json");
    await expect(apiRequest("/empty")).resolves.toBeUndefined();
  });

  it("throws for a 200 with a non-JSON body", async () => {
    respond("<html>ok</html>", 200, "text/html");
    await expect(apiRequest("/html")).rejects.toMatchObject({
      message: "Unexpected non-JSON response",
      status: 200,
    });
  });

  it("surfaces message and code from { code, message } responses", async () => {
    respond(
      JSON.stringify({ code: "EMAIL_TAKEN", message: "Email taken" }),
      409,
      "application/json",
    );
    await expect(apiRequest("/signup")).rejects.toMatchObject({
      status: 409,
      code: "EMAIL_TAKEN",
      message: "Email taken",
    });
  });

  it("falls back to error for legacy { error } responses", async () => {
    respond(JSON.stringify({ error: "Bad input" }), 400, "application/json");
    await expect(apiRequest("/legacy")).rejects.toMatchObject({
      status: 400,
      message: "Bad input",
    });
  });

  it("falls back to a generic message without error text", async () => {
    respond("{}", 500, "application/json");
    await expect(apiRequest("/profile")).rejects.toMatchObject({
      message: "Request failed with status 500",
    });
  });

  it("serializes query values and omits undefined parameters", async () => {
    const fetchMock = vi.fn().mockResolvedValue(Response.json({ ok: true }));
    vi.stubGlobal("fetch", fetchMock);

    await apiRequest("/search", {
      query: {
        term: "hello world",
        page: 2,
        tag: ["one", "two"],
        ignored: undefined,
      },
    });

    const url = new URL(String(fetchMock.mock.calls[0][0]));
    expect(url.searchParams.toString()).toBe(
      "term=hello+world&page=2&tag=one&tag=two",
    );
  });

  it("serializes an explicit null JSON body", async () => {
    const fetchMock = vi.fn().mockResolvedValue(Response.json({ ok: true }));
    vi.stubGlobal("fetch", fetchMock);

    await apiRequest("/nullable", { method: "POST", body: null });

    expect(fetchMock.mock.calls[0][1]).toMatchObject({ body: "null" });
  });
});

import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("../api-client", () => ({ apiRequest: vi.fn() }));

import { apiRequest } from "../api-client";
import { fetchActivity } from "./activity";

const mock = vi.mocked(apiRequest);

beforeEach(() => {
  mock.mockReset();
});

describe("fetchActivity", () => {
  it("normalises a wrapped camelCase payload and cursor", async () => {
    mock.mockResolvedValueOnce({
      events: [
        {
          id: "e1",
          occurredAt: "2026-01-02T10:00:00.000Z",
          type: "login",
          description: "Signed in",
          device: "iPhone",
          ipAddress: "1.2.3.4",
          redacted: false,
        },
      ],
      nextCursor: "cursor-1",
    });

    const result = await fetchActivity({});

    expect(result).toEqual({
      events: [
        {
          id: "e1",
          occurredAt: "2026-01-02T10:00:00.000Z",
          type: "login",
          description: "Signed in",
          device: "iPhone",
          ipAddress: "1.2.3.4",
          redacted: false,
        },
      ],
      cursor: "cursor-1",
    });
  });

  it("normalises snake_case fields and wrapped next_cursor", async () => {
    mock.mockResolvedValueOnce({
      events: [
        {
          id: "e2",
          occurred_at: "2026-01-01T09:00:00.000Z",
          type: "new_device",
          description: null,
          device: "Pixel",
          ip_address: "5.6.7.8",
          redacted: false,
        },
      ],
      next_cursor: "cursor-2",
    });

    const result = await fetchActivity({});
    expect(result.events[0]).toMatchObject({
      id: "e2",
      occurredAt: "2026-01-01T09:00:00.000Z",
      ipAddress: "5.6.7.8",
    });
    expect(result.cursor).toBe("cursor-2");
  });

  it("accepts a bare array payload", async () => {
    mock.mockResolvedValueOnce([
      {
        id: "e3",
        occurredAt: "2026-01-03T10:00:00.000Z",
        type: "logout",
      },
    ]);

    const result = await fetchActivity({});
    expect(result.events).toHaveLength(1);
    expect(result.events[0].id).toBe("e3");
    expect(result.cursor).toBeNull();
  });

  it("never exposes device or IP on redacted events", async () => {
    mock.mockResolvedValueOnce({
      events: [
        {
          id: "e4",
          occurredAt: "2026-01-04T10:00:00.000Z",
          type: "login",
          device: "Sensitive Device",
          ipAddress: "9.9.9.9",
          redacted: true,
        },
      ],
    });

    const result = await fetchActivity({});
    expect(result.events[0]).toMatchObject({
      redacted: true,
      device: null,
      ipAddress: null,
    });
  });

  it("skips missing ids, invalid types and malformed rows", async () => {
    mock.mockResolvedValueOnce({
      events: [
        null,
        "nope",
        { occurredAt: "2026-01-01T00:00:00.000Z", type: "login" },
        { id: "e5", occurredAt: "2026-01-01T00:00:00.000Z" },
        { id: "e6", type: "login" },
        { id: "e7", occurredAt: "2026-01-01T00:00:00.000Z", type: "bogus" },
        { id: "e8", occurredAt: "2026-01-01T00:00:00.000Z", type: "login" },
      ],
    });

    const result = await fetchActivity({});
    expect(result.events.map((e) => e.id)).toEqual(["e8"]);
  });

  it.each([null, "oops", { events: "not-an-array" }, {}])(
    "returns an empty page for malformed payload %j",
    async (payload) => {
      mock.mockResolvedValueOnce(payload);
      await expect(fetchActivity({})).resolves.toEqual({
        events: [],
        cursor: null,
      });
    },
  );

  it("passes cursor and type query parameters, omitting type 'all'", async () => {
    mock.mockResolvedValue({ events: [], cursor: null });

    await fetchActivity({ cursor: "cur", type: "all" });
    expect(mock).toHaveBeenLastCalledWith("/api/user/activity", {
      query: { cursor: "cur" },
    });

    await fetchActivity({ cursor: null, type: "login" });
    expect(mock).toHaveBeenLastCalledWith("/api/user/activity", {
      query: { type: "login" },
    });
  });
});

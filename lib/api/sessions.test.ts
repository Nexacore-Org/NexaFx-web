import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("../api-client", () => ({ apiRequest: vi.fn() }));

import { apiRequest } from "../api-client";
import {
  fetchSessions,
  normaliseSessions,
  revokeOtherSessions,
  revokeSession,
} from "./sessions";

const mock = vi.mocked(apiRequest);

beforeEach(() => {
  mock.mockReset();
});

describe("normaliseSessions", () => {
  it("normalises complete camelCase sessions", () => {
    expect(
      normaliseSessions([
        {
          id: "s1",
          device: "iPhone 15",
          browser: "Safari",
          location: "Lagos, Nigeria",
          lastActiveAt: "2026-01-02T10:00:00.000Z",
          createdAt: "2026-01-01T10:00:00.000Z",
          current: true,
        },
      ]),
    ).toEqual([
      {
        id: "s1",
        device: "iPhone 15",
        browser: "Safari",
        location: "Lagos, Nigeria",
        lastActiveAt: "2026-01-02T10:00:00.000Z",
        createdAt: "2026-01-01T10:00:00.000Z",
        current: true,
      },
    ]);
  });

  it("normalises snake_case fields", () => {
    expect(
      normaliseSessions([
        {
          id: "s2",
          last_active_at: "2026-02-02T10:00:00.000Z",
          created_at: "2026-02-01T10:00:00.000Z",
          current: false,
        },
      ]),
    ).toEqual([
      {
        id: "s2",
        device: null,
        browser: null,
        location: null,
        lastActiveAt: "2026-02-02T10:00:00.000Z",
        createdAt: "2026-02-01T10:00:00.000Z",
        current: false,
      },
    ]);
  });

  it("handles partial input with empty strings and non-boolean current", () => {
    expect(
      normaliseSessions([
        {
          id: "s3",
          device: "",
          browser: 123,
          location: null,
          lastActiveAt: "2026-03-01T00:00:00.000Z",
          current: "true",
        },
      ]),
    ).toEqual([
      {
        id: "s3",
        device: null,
        browser: null,
        location: null,
        lastActiveAt: "2026-03-01T00:00:00.000Z",
        createdAt: null,
        current: false,
      },
    ]);
  });

  it("skips entries missing an id or usable timestamp", () => {
    expect(
      normaliseSessions([
        null,
        "nope",
        { lastActiveAt: "2026-01-01T00:00:00.000Z" },
        { id: "s4" },
        { id: "", lastActiveAt: "2026-01-01T00:00:00.000Z" },
        { id: "s5", lastActiveAt: "" },
        { id: "s6", lastActiveAt: "2026-01-01T00:00:00.000Z" },
      ]),
    ).toHaveLength(1);
  });

  it.each([null, undefined, {}, "nope", 42])(
    "returns an empty array for malformed input %j",
    (raw) => {
      expect(normaliseSessions(raw)).toEqual([]);
    },
  );
});

describe("session fetchers and revocation", () => {
  it("normalises a wrapped sessions payload", async () => {
    mock.mockResolvedValueOnce({
      sessions: [
        {
          id: "s7",
          last_active_at: "2026-01-01T00:00:00.000Z",
        },
      ],
    });

    const sessions = await fetchSessions();
    expect(sessions).toHaveLength(1);
    expect(sessions[0]).toMatchObject({
      id: "s7",
      lastActiveAt: "2026-01-01T00:00:00.000Z",
    });
    expect(mock).toHaveBeenCalledWith("/api/auth/sessions");
  });

  it("normalises a bare array sessions payload", async () => {
    mock.mockResolvedValueOnce([
      { id: "s8", lastActiveAt: "2026-01-01T00:00:00.000Z" },
    ]);
    const sessions = await fetchSessions();
    expect(sessions.map((s) => s.id)).toEqual(["s8"]);
  });

  it("returns an empty array for a malformed wrapped payload", async () => {
    mock.mockResolvedValueOnce({ sessions: { nope: true } });
    await expect(fetchSessions()).resolves.toEqual([]);
  });

  it("encodes the session id when revoking", async () => {
    mock.mockResolvedValueOnce(undefined);
    await revokeSession("a/b c");
    expect(mock).toHaveBeenCalledWith("/api/auth/sessions/a%2Fb%20c", {
      method: "DELETE",
    });
  });

  it("revokes all other sessions", async () => {
    mock.mockResolvedValueOnce(undefined);
    await revokeOtherSessions();
    expect(mock).toHaveBeenCalledWith("/api/auth/sessions", {
      method: "DELETE",
    });
  });
});

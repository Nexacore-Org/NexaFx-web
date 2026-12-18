import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/api-client", () => ({ apiRequest: vi.fn() }));

import { apiRequest } from "@/lib/api-client";
import {
  categoryLabel,
  defaultPreferences,
  fetchNotificationPreferences,
  getNotifications,
  normalisePreferences,
  saveNotificationPreference,
} from "./notifications";

const mock = vi.mocked(apiRequest);

beforeEach(() => {
  mock.mockReset();
});

describe("getNotifications", () => {
  it("normalises a bare array payload", async () => {
    mock.mockResolvedValueOnce([
      {
        id: "n1",
        title: "Deposit received",
        body: "Your deposit arrived",
        category: "transactions",
        createdAt: "2026-01-02T10:00:00.000Z",
      },
      {
        id: "n2",
        title: "Using message fallback",
        message: "Fallback body",
        category: "unknown-category",
        created_at: "2026-01-01T10:00:00.000Z",
      },
      {
        id: "n3",
        title: "Missing createdAt",
        category: "security",
      },
      null,
      "nope",
      { id: "n4" },
      { title: "Missing id" },
    ]);

    const result = await getNotifications();
    expect(result).toHaveLength(3);
    expect(result[0]).toEqual({
      id: "n1",
      title: "Deposit received",
      body: "Your deposit arrived",
      category: "transactions",
      createdAt: "2026-01-02T10:00:00.000Z",
    });
    expect(result[1]).toEqual({
      id: "n2",
      title: "Using message fallback",
      body: "Fallback body",
      category: "system",
      createdAt: "2026-01-01T10:00:00.000Z",
    });
    expect(result[2].body).toBe("");
    expect(result[2].createdAt).toMatch(/^\d{4}-\d{2}-\d{2}T/);
  });

  it("normalises a wrapped notifications payload", async () => {
    mock.mockResolvedValueOnce({
      notifications: [
        {
          id: "n5",
          title: "Security alert",
          body: "New login",
          category: "security",
          createdAt: "2026-01-03T10:00:00.000Z",
        },
      ],
    });

    const result = await getNotifications();
    expect(result.map((n) => n.id)).toEqual(["n5"]);
    expect(mock).toHaveBeenCalledWith("/api/notifications");
  });

  it("normalises a non-string body or title fallback safely", async () => {
    mock.mockResolvedValueOnce([
      {
        id: "n6",
        title: "Title",
        message: 123,
        category: "promotions",
      },
    ]);

    const [notification] = await getNotifications();
    expect(notification.body).toBe("");
    expect(notification.category).toBe("promotions");
  });

  it.each([null, undefined, "nope", 42, {}, { notifications: "nope" }])(
    "returns an empty list for malformed payload %j",
    async (payload) => {
      mock.mockResolvedValueOnce(payload);
      await expect(getNotifications()).resolves.toEqual([]);
    },
  );
});

describe("categoryLabel", () => {
  it("capitalises the category name", () => {
    expect(categoryLabel("transactions")).toBe("Transactions");
    expect(categoryLabel("security")).toBe("Security");
  });
});

describe("notification preferences", () => {
  it("returns fresh defaults", () => {
    const first = defaultPreferences();
    expect(first).toEqual({
      transactions: { email: true, inApp: true },
      securityAlerts: { email: true, inApp: true },
      marketing: { email: false, inApp: false },
    });

    first.marketing.email = true;
    expect(defaultPreferences().marketing.email).toBe(false);
  });

  it("normalises partial preferences and ignores non-boolean values", () => {
    expect(
      normalisePreferences({
        transactions: { email: false, inApp: "yes" },
        marketing: { email: true },
        securityAlerts: { email: false, inApp: false },
      }),
    ).toEqual({
      transactions: { email: false, inApp: true },
      securityAlerts: { email: true, inApp: true },
      marketing: { email: true, inApp: false },
    });
  });

  it("always forces security alerts on regardless of hostile input", () => {
    const result = normalisePreferences({
      securityAlerts: { email: false, inApp: false },
      transactions: { email: false, inApp: false },
    });
    expect(result.securityAlerts).toEqual({ email: true, inApp: true });
    expect(result.transactions).toEqual({ email: false, inApp: false });
  });

  it.each([null, undefined, "nope", 42, [], { transactions: false }])(
    "falls back to defaults for malformed input %j",
    (raw) => {
      expect(normalisePreferences(raw)).toEqual(defaultPreferences());
    },
  );

  it("fetches and normalises preferences", async () => {
    mock.mockResolvedValueOnce({
      marketing: { email: true, inApp: true },
      securityAlerts: { email: false, inApp: false },
    });
    const result = await fetchNotificationPreferences();
    expect(result.marketing).toEqual({ email: true, inApp: true });
    expect(result.securityAlerts).toEqual({ email: true, inApp: true });
    expect(mock).toHaveBeenCalledWith("/api/user/notification-preferences");
  });

  it("refuses to turn off security alerts without calling the API", async () => {
    const result = await saveNotificationPreference(
      "securityAlerts",
      "email",
      false,
    );
    expect(result).toEqual(defaultPreferences());
    expect(mock).not.toHaveBeenCalled();
  });

  it("saves a preference for an unlocked category", async () => {
    mock.mockResolvedValueOnce({
      marketing: { email: true, inApp: false },
    });
    const result = await saveNotificationPreference("marketing", "email", true);
    expect(result.marketing).toEqual({ email: true, inApp: false });
    expect(mock).toHaveBeenCalledWith("/api/user/notification-preferences", {
      method: "PATCH",
      body: { category: "marketing", channel: "email", enabled: true },
    });
  });
});

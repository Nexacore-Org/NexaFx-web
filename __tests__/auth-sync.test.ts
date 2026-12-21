import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  AUTH_LOGOUT_STORAGE_KEY,
  broadcastLogout,
  subscribeToLogout,
} from "@/lib/auth-sync";

const originalBroadcastChannel = (
  window as unknown as { BroadcastChannel?: unknown }
).BroadcastChannel;

function restoreBroadcastChannel() {
  Object.defineProperty(window, "BroadcastChannel", {
    configurable: true,
    writable: true,
    value: originalBroadcastChannel,
  });
}

describe("auth-sync", () => {
  beforeEach(() => {
    Object.defineProperty(window, "BroadcastChannel", {
      configurable: true,
      writable: true,
      value: undefined,
    });
    window.localStorage.clear();
    vi.restoreAllMocks();
  });

  afterEach(() => {
    restoreBroadcastChannel();
  });

  it("handles a logout storage event when BroadcastChannel is unavailable", () => {
    const handler = vi.fn();
    const unsubscribe = subscribeToLogout(handler);

    window.dispatchEvent(
      new StorageEvent("storage", {
        key: AUTH_LOGOUT_STORAGE_KEY,
        newValue: JSON.stringify({ type: "logout", at: 1, nonce: "abc" }),
      }),
    );

    expect(handler).toHaveBeenCalledTimes(1);

    window.dispatchEvent(
      new StorageEvent("storage", {
        key: "unrelated-key",
        newValue: JSON.stringify({ type: "logout", at: 2, nonce: "def" }),
      }),
    );
    expect(handler).toHaveBeenCalledTimes(1);

    unsubscribe();
    window.dispatchEvent(
      new StorageEvent("storage", {
        key: AUTH_LOGOUT_STORAGE_KEY,
        newValue: JSON.stringify({ type: "logout", at: 3, nonce: "ghi" }),
      }),
    );
    expect(handler).toHaveBeenCalledTimes(1);
  });

  it("falls back to a storage write when broadcasting", () => {
    const setItem = vi.spyOn(Storage.prototype, "setItem");

    broadcastLogout();

    expect(setItem).toHaveBeenCalledWith(
      AUTH_LOGOUT_STORAGE_KEY,
      expect.stringContaining('"type":"logout"'),
    );
  });

  it("notifies subscribers over BroadcastChannel when available", () => {
    class FakeBroadcastChannel {
      static channels: FakeBroadcastChannel[] = [];
      name: string;
      listeners = new Set<(event: MessageEvent) => void>();

      constructor(name: string) {
        this.name = name;
        FakeBroadcastChannel.channels.push(this);
      }

      addEventListener(type: string, listener: (event: MessageEvent) => void) {
        if (type === "message") this.listeners.add(listener);
      }

      removeEventListener(type: string, listener: (event: MessageEvent) => void) {
        if (type === "message") this.listeners.delete(listener);
      }

      postMessage(data: unknown) {
        for (const channel of FakeBroadcastChannel.channels) {
          if (channel !== this && channel.name === this.name) {
            for (const listener of channel.listeners) {
              listener({ data } as MessageEvent);
            }
          }
        }
      }

      close() {
        FakeBroadcastChannel.channels = FakeBroadcastChannel.channels.filter(
          (channel) => channel !== this,
        );
      }
    }

    Object.defineProperty(window, "BroadcastChannel", {
      configurable: true,
      writable: true,
      value: FakeBroadcastChannel,
    });

    const handler = vi.fn();
    const unsubscribe = subscribeToLogout(handler);
    broadcastLogout();

    expect(handler).toHaveBeenCalledTimes(1);
    unsubscribe();
  });
});

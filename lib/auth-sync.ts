export const AUTH_LOGOUT_CHANNEL = "nexafx-auth";
export const AUTH_LOGOUT_STORAGE_KEY = "nexafx:auth:logout";

type AuthLogoutMessage = {
  type: "logout";
  at: number;
  nonce: string;
};

function isLogoutMessage(value: unknown): value is AuthLogoutMessage {
  return (
    Boolean(value) &&
    typeof value === "object" &&
    (value as { type?: unknown }).type === "logout"
  );
}

function getBroadcastChannelCtor(): typeof BroadcastChannel | null {
  if (typeof window === "undefined") return null;
  const ctor = (
    window as Window & { BroadcastChannel?: typeof BroadcastChannel }
  ).BroadcastChannel;
  return typeof ctor === "function" ? ctor : null;
}

/**
 * Notify other open tabs that the user signed out.
 *
 * Prefers BroadcastChannel and falls back to a localStorage write, which
 * triggers a `storage` event in other tabs.
 */
export function broadcastLogout(): void {
  const message: AuthLogoutMessage = {
    type: "logout",
    at: Date.now(),
    nonce: Math.random().toString(36).slice(2),
  };

  const BroadcastChannelCtor = getBroadcastChannelCtor();
  if (BroadcastChannelCtor) {
    let channel: BroadcastChannel | null = null;
    try {
      channel = new BroadcastChannelCtor(AUTH_LOGOUT_CHANNEL);
      channel.postMessage(message);
      channel.close();
      return;
    } catch {
      try {
        channel?.close();
      } catch {
        // Ignore close failures and fall through to storage.
      }
    }
  }

  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(
      AUTH_LOGOUT_STORAGE_KEY,
      JSON.stringify(message),
    );
  } catch {
    // Storage can be unavailable (private mode or quota); nothing else to do.
  }
}

/**
 * Subscribe to logout broadcasts from other tabs. Returns an unsubscribe
 * function. Uses BroadcastChannel when available, otherwise `storage` events.
 */
export function subscribeToLogout(handler: () => void): () => void {
  if (typeof window === "undefined") return () => {};

  const BroadcastChannelCtor = getBroadcastChannelCtor();
  if (BroadcastChannelCtor) {
    let channel: BroadcastChannel | null = null;
    try {
      channel = new BroadcastChannelCtor(AUTH_LOGOUT_CHANNEL);
      const onMessage = (event: MessageEvent) => {
        if (isLogoutMessage(event.data)) handler();
      };
      channel.addEventListener("message", onMessage);
      return () => {
        channel?.removeEventListener("message", onMessage);
        channel?.close();
      };
    } catch {
      try {
        channel?.close();
      } catch {
        // Ignore close failures and fall through to storage.
      }
    }
  }

  const onStorage = (event: StorageEvent) => {
    if (event.key !== AUTH_LOGOUT_STORAGE_KEY || !event.newValue) return;
    try {
      if (isLogoutMessage(JSON.parse(event.newValue))) handler();
    } catch {
      // Ignore malformed storage payloads.
    }
  };

  window.addEventListener("storage", onStorage);
  return () => window.removeEventListener("storage", onStorage);
}

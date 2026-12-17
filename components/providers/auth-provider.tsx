"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from "react";
import { useRouter } from "next/navigation";
import { useQueryClient } from "@tanstack/react-query";
import {
  User,
  SessionStatus,
  isAdmin as checkIsAdmin,
  displayName,
} from "@/types/user";
import { configureApiClient } from "@/lib/api-client-refresh";
import { broadcastLogout, subscribeToLogout } from "@/lib/auth-sync";
import { setUnauthorizedHandler } from "@/lib/api-client";
import { shouldSkipRefresh } from "@/lib/api-client-refresh";
import { SessionExpiredDialog } from "@/components/auth/session-expired-dialog";

type AuthContextValue = {
  user: User | null;
  status: SessionStatus;
  sessionExpired: boolean;
  logout: (options?: { redirectTo?: string }) => Promise<void>;
  dismissSessionExpired: () => void;
  refresh: () => Promise<void>;
  retry: () => Promise<void>;
  setUser: (user: User | null) => void;
  isAdmin: (user: User) => boolean;
  displayName: (user: User) => string;
};

type SessionResult =
  | { kind: "authenticated"; user: User }
  | { kind: "unauthenticated" }
  | { kind: "error" };

async function requestSession(): Promise<SessionResult> {
  try {
    const res = await fetch("/api/auth/profile", {
      credentials: "include",
    });

    if (res.status === 401) {
      return { kind: "unauthenticated" };
    }

    if (!res.ok) {
      return { kind: "error" };
    }

    const data = await res.json().catch(() => null);
    const user = data?.user;
    if (!user || typeof user !== "object") {
      return { kind: "error" };
    }

    return { kind: "authenticated", user: user as User };
  } catch {
    return { kind: "error" };
  }
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error("useAuth must be used within an AuthProvider");
  }
  return ctx;
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const queryClient = useQueryClient();
  const [user, setUser] = useState<User | null>(null);
  const [status, setStatus] = useState<SessionStatus>("loading");
  const [sessionExpired, setSessionExpired] = useState(false);

  const clearLocalSession = useCallback(() => {
    setUser(null);
    setStatus("unauthenticated");
    setSessionExpired(false);
    queryClient.clear();
  }, [queryClient]);

  // #1398: callers such as account deletion can choose where to land.
  const logout = useCallback(async (options?: { redirectTo?: string }) => {
    try {
      await fetch("/api/auth/logout", {
        method: "POST",
        credentials: "include",
      });
    } catch {
      // Best-effort: clear local state even when the revoke request fails.
    }

    clearLocalSession();
    broadcastLogout();
    router.replace(options?.redirectTo ?? "/login");
  }, [clearLocalSession, router]);

  const dismissSessionExpired = useCallback(() => {
    setSessionExpired(false);
  }, []);

  const refreshToken = useCallback(async () => {
    const res = await fetch("/api/auth/refresh", {
      method: "POST",
      credentials: "include",
    });
    if (!res.ok) {
      throw new Error("Session refresh failed");
    }
  }, []);

  const applySessionResult = useCallback((result: SessionResult) => {
    if (result.kind === "authenticated") {
      setUser(result.user);
      setStatus("authenticated");
      setSessionExpired(false);
    } else if (result.kind === "unauthenticated") {
      setUser(null);
      setStatus("unauthenticated");
    } else {
      setStatus("error");
    }
  }, []);

  // Re-fetch the current session so in-memory user state (topbar name/avatar)
  // reflects server-side changes such as a profile update, or retry after a
  // network failure.
  const refresh = useCallback(async () => {
    setStatus("loading");
    const result = await requestSession();
    applySessionResult(result);
  }, [applySessionResult]);

  const retry = refresh;

  // Route API client 401s through the single-flight refresh. When refresh is
  // no longer possible, surface the re-authentication dialog instead of an
  // unhandled error.
  useEffect(() => {
    // Concurrent 401s share one refresh request.
    let inFlight: Promise<boolean> | null = null;

    setUnauthorizedHandler((path) => {
      if (shouldSkipRefresh(path)) return Promise.resolve(false);
      inFlight ??= refreshToken()
        .then(
          () => true,
          () => {
            setUser(null);
            setStatus("unauthenticated");
            setSessionExpired(true);
            return false;
          },
        )
        .finally(() => {
          inFlight = null;
        });
      return inFlight;
    });

    return () => setUnauthorizedHandler(null);
  }, [refreshToken]);

  useEffect(() => {
    let cancelled = false;
    void requestSession().then((result) => {
      if (!cancelled) applySessionResult(result);
    });
    return () => {
      cancelled = true;
    };
  }, [applySessionResult]);

  // Sign out this tab when another tab logs out.
  useEffect(() => {
    return subscribeToLogout(() => {
      clearLocalSession();
      router.replace("/login");
    });
  }, [clearLocalSession, router]);

  const value = useMemo<AuthContextValue>(
    () => ({
      user,
      status,
      sessionExpired,
      logout,
      dismissSessionExpired,
      refresh,
      retry,
      setUser,
      isAdmin: checkIsAdmin,
      displayName,
    }),
    [
      user,
      status,
      sessionExpired,
      logout,
      dismissSessionExpired,
      refresh,
      retry,
    ],
  );

  return (
    <AuthContext.Provider value={value}>
      {status === "error" && (
        <div
          role="alert"
          className="fixed inset-x-0 top-0 z-50 flex items-center justify-center gap-3 border-b border-amber-300 bg-amber-50 px-4 py-2 text-sm text-amber-900 shadow-sm dark:border-amber-800 dark:bg-amber-950 dark:text-amber-100"
        >
          <span>You appear to be offline. We couldn&apos;t verify your session.</span>
          <button
            type="button"
            onClick={() => void retry()}
            className="font-semibold underline underline-offset-2"
          >
            Retry
          </button>
        </div>
      )}
      {children}
      <SessionExpiredDialog
        open={sessionExpired}
        onDismiss={dismissSessionExpired}
        onSignedOut={() => logout()}
      />
    </AuthContext.Provider>
  );
}

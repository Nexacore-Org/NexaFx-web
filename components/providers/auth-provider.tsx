"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from "react";
import { useQueryClient } from "@tanstack/react-query";
import {
  User,
  SessionStatus,
  isAdmin as checkIsAdmin,
  displayName,
} from "@/types/user";
import { setUnauthorizedHandler } from "@/lib/api-client";
import { shouldSkipRefresh } from "@/lib/api-client-refresh";
import { SessionExpiredDialog } from "@/components/auth/session-expired-dialog";

type AuthContextValue = {
  user: User | null;
  status: SessionStatus;
  sessionExpired: boolean;
  logout: () => void;
  dismissSessionExpired: () => void;
  refresh: () => Promise<void>;
  setUser: (user: User | null) => void;
  isAdmin: (user: User) => boolean;
  displayName: (user: User) => string;
};

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error("useAuth must be used within an AuthProvider");
  }
  return ctx;
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const queryClient = useQueryClient();
  const [user, setUser] = useState<User | null>(null);
  const [status, setStatus] = useState<SessionStatus>("loading");
  const [sessionExpired, setSessionExpired] = useState(false);

  const logout = useCallback(() => {
    setUser(null);
    setStatus("unauthenticated");
    setSessionExpired(false);
    queryClient.clear();
    void fetch("/api/auth/logout", {
      method: "POST",
      credentials: "include",
    }).catch(() => {
      // Best-effort: local state is already cleared.
    });
  }, [queryClient]);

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

  // Re-fetch the current session so in-memory user state (topbar name/avatar)
  // reflects server-side changes such as a profile update.
  const refresh = useCallback(async () => {
    try {
      const res = await fetch("/api/auth/profile", {
        credentials: "include",
      });
      if (res.ok) {
        const data = await res.json();
        setUser(data?.user ?? null);
        setStatus(data?.user ? "authenticated" : "unauthenticated");
      } else {
        setUser(null);
        setStatus("unauthenticated");
      }
    } catch {
      setUser(null);
      setStatus("unauthenticated");
    }
  }, []);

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

    async function fetchSession() {
      try {
        const res = await fetch("/api/auth/profile", {
          credentials: "include",
        });
        if (cancelled) return;
        if (res.ok) {
          const data = await res.json();
          setUser(data?.user ?? null);
          setStatus(data?.user ? "authenticated" : "unauthenticated");
        } else {
          setUser(null);
          setStatus("unauthenticated");
        }
      } catch {
        if (!cancelled) {
          setUser(null);
          setStatus("unauthenticated");
        }
      }
    }

    fetchSession();

    return () => {
      cancelled = true;
    };
  }, []);

  const value = useMemo<AuthContextValue>(
    () => ({
      user,
      status,
      sessionExpired,
      logout,
      dismissSessionExpired,
      refresh,
      setUser,
      isAdmin: checkIsAdmin,
      displayName,
    }),
    [user, status, sessionExpired, logout, dismissSessionExpired, refresh],
  );

  return (
    <AuthContext.Provider value={value}>
      {children}
      <SessionExpiredDialog
        open={sessionExpired}
        onDismiss={dismissSessionExpired}
        onSignedOut={logout}
      />
    </AuthContext.Provider>
  );
}

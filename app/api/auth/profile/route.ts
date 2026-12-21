import { NextResponse } from "next/server";
import { isMockMode } from "@/app/api/auth/lib/mock-mode";
import { getSessionCookie } from "@/app/api/auth/lib/session";
import { getAuthApiUrl } from "@/lib/server-env";

type ProfileUser = {
  id: string;
  email: string;
  firstName: string | null;
  lastName: string | null;
};

const E2E_SESSION_PREFIX = "e2e-session-";
const PROFILE_TIMEOUT_MS = 10_000;

function isMockMode(): boolean {
  return process.env.E2E_MOCK === "1";
  if (process.env.E2E_MOCK === "1") return true;
  if (process.env.E2E_MOCK === "0") return false;
  return process.env.NODE_ENV === "test";
}

function mockUserFromSession(session: string): ProfileUser {
  const email = session.startsWith(E2E_SESSION_PREFIX)
    ? session.slice(E2E_SESSION_PREFIX.length)
    : "user@example.com";

  return {
    id: "e2e-user",
    email,
    firstName: null,
    lastName: null,
  };
}

/**
 * Returns the signed-in user's profile.
 *
 * The provider calls this on mount so a reload restores the session from the
 * httpOnly cookie. A missing/invalid session returns 401; an upstream/network
 * failure returns 502/503 so the client can distinguish it from signed out.
 */
export async function GET() {
  const session = await getSessionCookie();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  if (isMockMode()) {
    return NextResponse.json({ user: mockUserFromSession(session) });
  }

  const authApiUrl = getAuthApiUrl();
  if (!process.env.AUTH_API_URL) {
  const authApiUrl = process.env.AUTH_API_URL?.trim().replace(/\/+$/, "");
  if (!authApiUrl) {
    return NextResponse.json(
      { error: "Authentication service is not configured" },
      { status: 503 },
    );
  }

  try {
    const res = await fetch(`${authApiUrl}/auth/profile`, {
      headers: { Authorization: `Bearer ${session}` },
      cache: "no-store",
      signal: AbortSignal.timeout(PROFILE_TIMEOUT_MS),
    });

    if (res.status === 401) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    if (!res.ok) {
      return NextResponse.json(
        { error: "Profile service unavailable" },
        { status: 502 },
      );
    }

    const data = await res.json().catch(() => null);
    if (!data || typeof data !== "object") {
      return NextResponse.json(
        { error: "Profile service returned an invalid response" },
        { status: 502 },
      );
    }

    return NextResponse.json({ user: data?.user ?? data });
  } catch {
    return NextResponse.json(
      { error: "Profile service unavailable" },
      { status: 503 },
    );
  }
}

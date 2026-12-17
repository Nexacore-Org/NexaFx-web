import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import {
  setSessionCookie,
  deleteSessionCookie,
} from "@/app/api/auth/lib/session";
import { getAuthApiUrl } from "@/lib/server-env";

const REFRESH_TIMEOUT_MS = 10_000;

export async function POST(request: Request) {
  void request;
  const authApiUrl = getAuthApiUrl();
export async function POST() {
  const authApiUrl = process.env.AUTH_API_URL?.trim().replace(/\/+$/, "");
  if (!authApiUrl) {
    return NextResponse.json(
      {
        code: "SERVICE_UNAVAILABLE",
        error: "Auth backend not configured",
      },
      { status: 503 },
    );
  }

  const sessionToken = (await cookies()).get("session")?.value;
  const store = await cookies();
  const sessionToken = store.get("session")?.value;

  let res: Response;
  try {
    res = await fetch(`${authApiUrl}/auth/refresh`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        ...(sessionToken ? { Cookie: `session=${sessionToken}` } : {}),
      },
      body: JSON.stringify({}),
      signal: AbortSignal.timeout(REFRESH_TIMEOUT_MS),
    });
  } catch {
    // Network error or timeout: treat as refresh failure
    await deleteSessionCookie();
    return NextResponse.json(
      { code: "REFRESH_FAILED", error: "Refresh failed" },
      { status: 401 },
    );
  }

  if (res.status === 401) {
    await deleteSessionCookie();
    return NextResponse.json(
      { code: "REFRESH_FAILED", error: "Refresh failed" },
      { status: 401 },
    );
  }

  if (res.ok) {
    const data = await res.json().catch(() => null);

    // Validate the upstream response before trusting it
    if (
      !data ||
      typeof data.sessionToken !== "string" ||
      data.sessionToken.length === 0 ||
      typeof data.expiresIn !== "number" ||
      !Number.isFinite(data.expiresIn) ||
      data.expiresIn <= 0
    ) {
      await deleteSessionCookie();
      return NextResponse.json(
        { code: "REFRESH_FAILED", error: "Refresh failed" },
        { status: 401 },
      );
    }

    // Refresh httpOnly cookie
    await setSessionCookie(data.sessionToken, {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "lax",
      path: "/",
      maxAge: data.expiresIn,
    });
    return NextResponse.json({ user: data.user }, { status: 200 });
  }

  // Upstream rejected the refresh for a reason other than 401; leave the
  // existing session cookie intact and surface the upstream failure.
  return NextResponse.json(
    { code: "REFRESH_FAILED", error: "Refresh failed" },
    { status: 502 },
  );
}

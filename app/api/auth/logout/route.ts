import { NextResponse } from "next/server";
import { deleteSessionCookie } from "@/app/api/auth/lib/session";
import { getAuthApiUrl } from "@/lib/server-env";

const REVOKE_TIMEOUT_MS = 5000;

export async function POST(request: Request) {
  const authApiUrl = getAuthApiUrl();

  // Revoke upstream first, forwarding the session cookie, then clear the cookie.
  // When the auth backend is not configured we still clear the local cookie
  // and never call an upstream host.
  if (authApiUrl) {
    try {
      const cookie = request.headers.get("cookie");
      await fetch(`${authApiUrl}/auth/revoke`, {
        method: "POST",
        headers: cookie ? { cookie } : undefined,
        signal: AbortSignal.timeout(REVOKE_TIMEOUT_MS),
      });
    } catch {
      // ignore revoke errors
    }
  }

  await deleteSessionCookie();

  return NextResponse.json({ success: true }, { status: 200 });
}

export async function GET() {
  return NextResponse.json(
    { error: "Method Not Allowed" },
    { status: 405, headers: { Allow: "POST" } },
  );
}

import { NextResponse } from "next/server";
import { getSessionCookie } from "@/app/api/auth/lib/session";
import { isMockMode } from "@/app/api/auth/lib/mock-mode";
import { getSeededNotifications } from "./story";

const NOTIFICATIONS_TIMEOUT_MS = 10_000;

export async function GET() {
  if (isMockMode()) {
    return NextResponse.json({
      notifications: getSeededNotifications(),
    });
  }

  const apiUrl = process.env.NEXT_PUBLIC_API_URL?.trim().replace(/\/+$/, "");
  if (!apiUrl) {
    return NextResponse.json(
      { code: "SERVICE_UNAVAILABLE", error: "API backend not configured" },
      { status: 503 },
    );
  }

  const session = await getSessionCookie();
  if (!session) {
    return NextResponse.json(
      { code: "UNAUTHORIZED", error: "Unauthorized" },
      { status: 401 },
    );
  }

  let upstream: Response;
  try {
    upstream = await fetch(`${apiUrl}/notifications`, {
      headers: {
        Accept: "application/json",
        Authorization: `Bearer ${session}`,
      },
      cache: "no-store",
      signal: AbortSignal.timeout(NOTIFICATIONS_TIMEOUT_MS),
    });
  } catch {
    return NextResponse.json(
      {
        code: "SERVICE_UNAVAILABLE",
        error: "Notification service is temporarily unavailable",
      },
      { status: 503 },
    );
  }

  if (!upstream.ok) {
    const status = upstream.status >= 500 ? 502 : upstream.status;
    return NextResponse.json(
      {
        code: "NOTIFICATIONS_REQUEST_FAILED",
        error:
          upstream.status === 401
            ? "Unauthorized"
            : "Unable to load notifications",
      },
      { status },
    );
  }

  let data: unknown;
  try {
    data = await upstream.json();
  } catch {
    return NextResponse.json(
      {
        code: "INVALID_NOTIFICATIONS_RESPONSE",
        error: "Notification service returned an invalid response",
      },
      { status: 502 },
    );
  }

  return NextResponse.json(data);
}

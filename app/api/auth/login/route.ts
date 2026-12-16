import { NextResponse } from "next/server";
import { z } from "zod";
import { setSessionCookie } from "@/app/api/auth/lib/session";
import { getAuthApiUrl } from "@/lib/server-env";

const UPSTREAM_TIMEOUT_MS = 10_000;

const upstreamLoginSchema = z.object({
  sessionToken: z.string().min(1),
  expiresIn: z.number().int().positive(),
});

const loginBodySchema = z.object({
  email: z.string().trim().min(1),
  password: z.string().min(1),
});

function serviceUnavailable(status: 502 | 503) {
  return NextResponse.json(
    {
      error: "service_unavailable",
      message:
        "The authentication service is temporarily unavailable. Please try again later.",
    },
    { status },
  );
}

/**
 * Login handler. The mock path only runs when E2E_MOCK=1; every other
 * environment requires AUTH_API_URL and there is no placeholder fallback.
 */
export async function POST(request: Request) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      {
        error: "invalid_request",
        code: "INVALID_BODY",
        message: "Invalid body",
      },
      { status: 400 },
    );
  }

  const parsedBody = loginBodySchema.safeParse(body);
  if (!parsedBody.success) {
    return NextResponse.json(
      {
        error: "invalid_credentials",
        code: "INVALID_CREDENTIALS",
        message: "Invalid credentials",
      },
      { status: 401 },
    );
  }

  const { email, password } = parsedBody.data;
  const useMock = process.env.E2E_MOCK === "1";

  if (useMock) {
    if (password === "wrong") {
      return NextResponse.json(
        {
          error: "invalid_credentials",
          code: "INVALID_CREDENTIALS",
          message: "Invalid credentials",
        },
        { status: 401 },
      );
    }
    await setSessionCookie(`e2e-session-${email}`, {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "lax",
      path: "/",
      maxAge: 60 * 60,
    });
    return NextResponse.json(
      {
        ok: true,
        user: {
          id: "e2e-user",
          email,
          role: email.startsWith("admin@") ? "admin" : "user",
        },
      },
      { status: 200 },
    );
  }

  const authApiUrl = getAuthApiUrl();
  if (!authApiUrl) {
    return NextResponse.json(
      {
        error: "service_unavailable",
        message: "Authentication service is not configured.",
      },
      { status: 503 },
    );
  }

  let upstream: Response;
  try {
    upstream = await fetch(`${authApiUrl}/auth/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email, password }),
      signal: AbortSignal.timeout(UPSTREAM_TIMEOUT_MS),
    });
  } catch {
    return serviceUnavailable(503);
  }

  if (upstream.status >= 500) {
    return serviceUnavailable(502);
  }

  if (upstream.status === 401) {
    return NextResponse.json(
      { error: "invalid_credentials", message: "Invalid credentials." },
      { status: 401 },
    );
  }

  if (!upstream.ok) {
    return NextResponse.json(
      { error: "login_failed", message: "Unable to complete login." },
      { status: upstream.status },
    );
  }

  let data: unknown;
  try {
    data = await upstream.json();
  } catch {
    return serviceUnavailable(502);
  }

  const parsed = upstreamLoginSchema.safeParse(data);
  if (!parsed.success) {
    return serviceUnavailable(502);
  }

  await setSessionCookie(parsed.data.sessionToken, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: parsed.data.expiresIn,
  });
  return NextResponse.json({ ok: true }, { status: 200 });
}

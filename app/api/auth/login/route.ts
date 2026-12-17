import { NextResponse } from "next/server";
import { z } from "zod";
import { setSessionCookie } from "@/app/api/auth/lib/session";
import { getAuthApiUrl } from "@/lib/server-env";
import { isMockMode } from "@/app/api/auth/lib/mock-mode";
import { setSessionCookie } from "@/app/api/auth/lib/session";

const UPSTREAM_TIMEOUT_MS = 10_000;
const MOCK_SESSION_SECONDS = 60 * 60;

const credentialsSchema = z.object({
  email: z.string().trim(),
  password: z.string(),
});

const upstreamLoginSchema = z.object({
  sessionToken: z.string().min(1),
  expiresIn: z.number().int().positive(),
  user: z
    .object({ id: z.string(), email: z.string(), role: z.string() })
    .optional(),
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
function failure(status: number, error: string, message: string) {
  return NextResponse.json({ error, message }, { status });
}

const invalidCredentials = () =>
  failure(401, "invalid_credentials", "Invalid credentials.");

const unavailable = (status: number) =>
  failure(
    status,
    "service_unavailable",
    "The authentication service is temporarily unavailable. Please try again later.",
  );

/**
 * Login handler. The mock path only runs in E2E/test mode (see `isMockMode`);
 * any other environment requires `AUTH_API_URL`.
 */
export async function POST(request: Request) {
  const body = credentialsSchema.safeParse(
    await request.json().catch(() => null),
  );
  if (!body.success) {
    return failure(400, "invalid_request", "Invalid request body.");
  }
  const { email, password } = body.data;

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
  if (isMockMode()) {
    // The password "wrong" is the E2E sentinel for rejected credentials.
    if (!email || !password || password === "wrong") {
      return invalidCredentials();
    }
    await setSessionCookie(`e2e-session-${email}`, {
      maxAge: MOCK_SESSION_SECONDS,
    });
    const role = email.startsWith("admin@") ? "admin" : "user";
    return NextResponse.json({
      ok: true,
      user: { id: "e2e-user", email, role },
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

  if (!process.env.AUTH_API_URL) {
    return unavailable(503);
  }

  let upstream: Response;
  try {
    upstream = await fetch(`${process.env.AUTH_API_URL}/auth/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email, password }),
      signal: AbortSignal.timeout(UPSTREAM_TIMEOUT_MS),
    });
  } catch {
    return unavailable(503);
  }

  if (upstream.status >= 500) return unavailable(502);
  if (upstream.status === 401) return invalidCredentials();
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
    return failure(
      upstream.status,
      "login_failed",
      "Unable to complete login.",
    );
  }

  const parsed = upstreamLoginSchema.safeParse(
    await upstream.json().catch(() => null),
  );
  if (!parsed.success) {
    return failure(
      502,
      "service_unavailable",
      "The authentication service returned an invalid response.",
    );
  }

  const { sessionToken, expiresIn, user } = parsed.data;
  await setSessionCookie(sessionToken, { maxAge: expiresIn });
  return NextResponse.json({ ok: true, user });
}

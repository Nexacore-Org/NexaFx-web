import { NextResponse } from "next/server";
import { z } from "zod";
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

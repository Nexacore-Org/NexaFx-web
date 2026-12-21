import { NextResponse } from "next/server";
import { z } from "zod";
import { isMockMode } from "@/app/api/auth/lib/mock-mode";
import { setSessionCookie } from "@/app/api/auth/lib/session";

const UPSTREAM_TIMEOUT_MS = 10_000;

/** A 6-digit authenticator code or a backup code such as "abcd-1234". */
const bodySchema = z.object({
  challengeToken: z.string().min(1),
  code: z.string().trim().regex(/^(\d{6}|[a-z0-9]{4}-[a-z0-9]{4})$/i),
});

const upstreamSchema = z.object({ sessionToken: z.string().min(1), expiresIn: z.number().int().positive() });

const fail = (status: number, error: string, message: string) => NextResponse.json({ error, message }, { status });

/**
 * #1392: completes a login that answered `two_factor_required`. The session
 * cookie is only set here, after the second factor is accepted.
 */
export async function POST(request: Request) {
  const body = bodySchema.safeParse(await request.json().catch(() => null));
  if (!body.success) return fail(400, "invalid_code", "Enter the 6-digit code or a backup code.");

  if (isMockMode()) {
    if (body.data.code !== "123456") return fail(401, "invalid_code", "That code is not valid.");
    await setSessionCookie(`e2e-session-2fa-${body.data.challengeToken}`, { maxAge: 60 * 60 });
    return NextResponse.json({ ok: true });
  }

  const authApiUrl = process.env.AUTH_API_URL;
  if (!authApiUrl) return fail(503, "service_unavailable", "Authentication service is not configured.");

  let upstream: Response;
  try {
    upstream = await fetch(`${authApiUrl.replace(/\/$/, "")}/auth/login/2fa`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body.data),
      signal: AbortSignal.timeout(UPSTREAM_TIMEOUT_MS),
    });
  } catch {
    return fail(503, "service_unavailable", "The authentication service is temporarily unavailable.");
  }
  if (upstream.status === 401 || upstream.status === 400) return fail(401, "invalid_code", "That code is not valid.");
  if (!upstream.ok) return fail(502, "service_unavailable", "The authentication service is temporarily unavailable.");

  const parsed = upstreamSchema.safeParse(await upstream.json().catch(() => null));
  if (!parsed.success) return fail(502, "service_unavailable", "The authentication service returned an invalid response.");
  await setSessionCookie(parsed.data.sessionToken, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    maxAge: parsed.data.expiresIn,
  });
  return NextResponse.json({ ok: true });
}

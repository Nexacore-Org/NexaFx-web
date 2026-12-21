import { NextResponse } from "next/server";
import { z } from "zod";
import { isMockMode } from "@/app/api/auth/lib/mock-mode";
import { isValidPassword } from "@/lib/password";

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const UPSTREAM_TIMEOUT_MS = 10_000;

// #1388: same rules the signup form enforces.
const SignupSchema = z.object({
  email: z.string().trim().regex(EMAIL_RE),
  password: z.string().refine(isValidPassword),
  firstName: z.string().trim().max(50).optional(),
  lastName: z.string().trim().max(50).optional(),
});

async function proxySignup(request: Request, authApiUrl: string) {
  const parsed = SignupSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid signup details" }, { status: 400 });
  }
  let upstream: Response;
  try {
    upstream = await fetch(`${authApiUrl}/auth/signup`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(parsed.data),
      signal: AbortSignal.timeout(UPSTREAM_TIMEOUT_MS),
    });
  } catch {
    return NextResponse.json({ error: "Signup is temporarily unavailable" }, { status: 502 });
  }
  if (upstream.status === 409) {
    return NextResponse.json({ error: "Email already taken" }, { status: 409 });
  }
  if (upstream.status === 400) {
    return NextResponse.json({ error: "Invalid signup details" }, { status: 400 });
  }
  if (!upstream.ok) {
    return NextResponse.json({ error: "Signup is temporarily unavailable" }, { status: 502 });
  }
  return NextResponse.json({ ok: true, email: parsed.data.email }, { status: 201 });
}

/** Signup: the stub below in E2E/test mode, otherwise forwarded to AUTH_API_URL. */
export async function POST(request: Request) {
  if (!isMockMode()) {
    const authApiUrl = process.env.AUTH_API_URL;
    if (!authApiUrl) return NextResponse.json({ error: "Not found" }, { status: 404 });
    return proxySignup(request, authApiUrl.replace(/\/$/, ""));
  }

  let body: { email?: string; password?: string; firstName?: string };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid body" }, { status: 400 });
  }
  const email = body.email?.trim() ?? "";
  if (!email || !EMAIL_RE.test(email) || !body.password) {
    return NextResponse.json({ error: "Missing fields" }, { status: 400 });
  }
  if (email === "taken@example.com") {
    return NextResponse.json({ error: "Email already taken" }, { status: 409 });
  }
  return NextResponse.json({ ok: true, email }, { status: 201 });
}

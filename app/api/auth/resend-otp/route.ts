import { NextResponse } from "next/server";
import { z } from "zod";

const UPSTREAM_TIMEOUT_MS = 10_000;
const GENERIC_MESSAGE =
  "If an account exists for that email, a verification code has been sent.";

const resendSchema = z.object({
  email: z.string().trim().email(),
});

export async function POST(request: Request) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { error: "Invalid JSON body" },
      { status: 400 },
    );
  }

  const parsed = resendSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "A valid email is required" },
      { status: 400 },
    );
  }

  const authApiUrl = process.env.AUTH_API_URL?.trim().replace(/\/+$/, "");
  if (!authApiUrl) {
    return NextResponse.json(
      { error: "Authentication service is not configured" },
      { status: 503 },
    );
  }

  try {
    const upstream = await fetch(`${authApiUrl}/auth/resend-otp`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email: parsed.data.email }),
      signal: AbortSignal.timeout(UPSTREAM_TIMEOUT_MS),
    });

    if (upstream.status === 429) {
      const retryAfter = upstream.headers.get("Retry-After") ?? "60";
      return NextResponse.json(
        { error: "Too many requests. Please try again later." },
        { status: 429, headers: { "Retry-After": retryAfter } },
      );
    }

    if (upstream.status >= 500) {
      return NextResponse.json(
        { error: "Failed to resend verification code" },
        { status: 503 },
      );
    }

    return NextResponse.json({ message: GENERIC_MESSAGE }, { status: 200 });
  } catch {
    return NextResponse.json(
      { error: "Failed to resend verification code" },
      { status: 503 },
    );
  }
}

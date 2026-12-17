import { NextResponse } from "next/server";
import { z } from "zod";
import { isValidPassword } from "@/lib/password";

const UPSTREAM_TIMEOUT_MS = 10_000;
const INVALID_TOKEN_STATUSES = new Set([400, 401, 404, 410]);

const resetPasswordSchema = z.object({
  token: z.string().trim().min(1),
  password: z.string().min(1),
});

export async function POST(request: Request) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { code: "INVALID_REQUEST", message: "Invalid request body." },
      { status: 400 },
    );
  }

  const parsed = resetPasswordSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      {
        code: "INVALID_REQUEST",
        message: "A valid reset token and password are required.",
      },
      { status: 400 },
    );
  }

  if (!isValidPassword(parsed.data.password)) {
    return NextResponse.json(
      {
        code: "WEAK_PASSWORD",
        message:
          "Password must be at least 8 characters and include at least one letter and one number.",
      },
      { status: 400 },
    );
  }

  const authApiUrl = process.env.AUTH_API_URL?.trim().replace(/\/+$/, "");
  if (!authApiUrl) {
    return NextResponse.json(
      {
        code: "SERVICE_UNAVAILABLE",
        message: "Authentication service is not configured.",
      },
      { status: 503 },
    );
  }

  try {
    const upstream = await fetch(`${authApiUrl}/auth/reset-password`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(parsed.data),
      signal: AbortSignal.timeout(UPSTREAM_TIMEOUT_MS),
    });

    if (INVALID_TOKEN_STATUSES.has(upstream.status)) {
      return NextResponse.json(
        {
          code: "INVALID_TOKEN",
          message: "This password reset link is invalid or has expired.",
        },
        { status: 400 },
      );
    }

    if (upstream.status === 429) {
      const retryAfter = upstream.headers.get("Retry-After") ?? "60";
      return NextResponse.json(
        { code: "RATE_LIMITED", message: "Too many requests. Please try again later." },
        { status: 429, headers: { "Retry-After": retryAfter } },
      );
    }

    if (!upstream.ok) {
      return NextResponse.json(
        { code: "RESET_FAILED", message: "Unable to reset password." },
        { status: 502 },
      );
    }

    return NextResponse.json({ success: true }, { status: 200 });
  } catch {
    return NextResponse.json(
      { code: "SERVICE_UNAVAILABLE", message: "Unable to reset password." },
      { status: 503 },
    );
  }
}

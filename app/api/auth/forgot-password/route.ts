import { NextResponse } from "next/server";
import { getAuthApiUrl } from "@/lib/server-env";

export async function POST(request: Request) {
  let email: unknown;

  try {
    const body = await request.json();
    email = body?.email;
  } catch {
    return NextResponse.json(
      { message: "If an account exists, a reset email has been sent." },
      { status: 400 },
    );
  }

  if (typeof email !== "string" || email.trim() === "") {
    return NextResponse.json(
      { message: "If an account exists, a reset email has been sent." },
      { status: 400 },
    );
  }

  const authApiUrl = getAuthApiUrl();
  if (!authApiUrl) {
    return NextResponse.json(
      { message: "Authentication service is not configured." },
      { status: 503 },
    );
  }

  try {
    const backendResponse = await fetch(
      `${authApiUrl}/api/auth/forgot-password`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email }),
      },
    );

    if (!backendResponse.ok) {
      return NextResponse.json(
        { message: "If an account exists, a reset email has been sent." },
        { status: backendResponse.status },
      );
    }

    return NextResponse.json(
      { message: "If an account exists, a reset email has been sent." },
      { status: 200 },
    );
  } catch {
    return NextResponse.json(
      { message: "If an account exists, a reset email has been sent." },
      { status: 502 },
    );
  }
}

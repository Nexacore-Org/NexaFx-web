import { NextResponse } from "next/server";
import { z } from "zod";
import { getSessionCookie } from "@/app/api/auth/lib/session";
import { getAuthApiUrl } from "@/lib/server-env";

const PROFILE_TIMEOUT_MS = 10_000;
const NAME_PATTERN = /^[\p{L}][\p{L}\s'.-]*$/u;
const PHONE_PATTERN = /^[0-9+\s().-]*$/;

const nameSchema = z
  .string()
  .trim()
  .min(1)
  .max(50)
  .regex(NAME_PATTERN, "Name contains invalid characters.")
  .nullable()
  .optional();

const phoneSchema = z
  .string()
  .trim()
  .max(30)
  .regex(PHONE_PATTERN, "Phone contains invalid characters.")
  .nullable()
  .optional();

const profileUpdateSchema = z
  .object({
    firstName: nameSchema,
    lastName: nameSchema,
    phone: phoneSchema,
  })
  .refine(
    (value) =>
      value.firstName !== undefined ||
      value.lastName !== undefined ||
      value.phone !== undefined,
    { message: "At least one profile field is required." },
  );

export async function PATCH(request: Request) {
  const session = await getSessionCookie();
  if (!session) {
    return NextResponse.json(
      { code: "UNAUTHORIZED", message: "Unauthorized" },
      { status: 401 },
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { code: "INVALID_BODY", message: "Invalid request body" },
      { status: 400 },
    );
  }

  const parsed = profileUpdateSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      {
        code: "VALIDATION_ERROR",
        message: parsed.error.issues[0]?.message ?? "Invalid profile update.",
      },
      { status: 422 },
    );
  }

  const authApiUrl = getAuthApiUrl();
  if (!authApiUrl) {
    return NextResponse.json(
      {
        code: "AUTH_NOT_CONFIGURED",
        message: "Authentication service is not configured.",
      },
      { status: 503 },
    );
  }

  let upstream: Response;
  try {
    upstream = await fetch(`${authApiUrl}/auth/profile`, {
      method: "PATCH",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${session}`,
      },
      body: JSON.stringify(parsed.data),
      cache: "no-store",
      signal: AbortSignal.timeout(PROFILE_TIMEOUT_MS),
    });
  } catch {
    return NextResponse.json(
      {
        code: "PROFILE_SERVICE_UNAVAILABLE",
        message: "Profile service is temporarily unavailable.",
      },
      { status: 503 },
    );
  }

  if (upstream.status === 401) {
    return NextResponse.json(
      { code: "UNAUTHORIZED", message: "Unauthorized" },
      { status: 401 },
    );
  }

  if (!upstream.ok) {
    let upstreamMessage: string | undefined;
    try {
      const errorBody = (await upstream.json()) as {
        message?: unknown;
        error?: unknown;
      };
      if (typeof errorBody?.message === "string") {
        upstreamMessage = errorBody.message;
      } else if (typeof errorBody?.error === "string") {
        upstreamMessage = errorBody.error;
      }
    } catch {
      // Ignore non-JSON upstream error bodies.
    }
    return NextResponse.json(
      {
        code: "PROFILE_UPDATE_FAILED",
        message: upstreamMessage ?? "Unable to update profile.",
      },
      { status: upstream.status >= 500 ? 502 : upstream.status },
    );
  }

  if (upstream.status === 204) {
    return NextResponse.json({ user: parsed.data });
  }

  let data: unknown;
  try {
    data = await upstream.json();
  } catch {
    return NextResponse.json(
      {
        code: "PROFILE_SERVICE_UNAVAILABLE",
        message: "Profile service returned an invalid response.",
      },
      { status: 502 },
    );
  }

  if (!data || typeof data !== "object") {
    return NextResponse.json(
      {
        code: "PROFILE_SERVICE_UNAVAILABLE",
        message: "Profile service returned an invalid response.",
      },
      { status: 502 },
    );
  }

  const user =
    "user" in data && data.user && typeof data.user === "object"
      ? data.user
      : data;

  return NextResponse.json({ user });
}

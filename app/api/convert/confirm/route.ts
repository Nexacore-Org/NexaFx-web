import { NextResponse } from "next/server";
import { isMockMode } from "@/app/api/auth/lib/mock-mode";

/** Conversion-confirm stub, only reachable in E2E/test mode. */
export async function POST(request: Request) {
  if (!isMockMode()) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }

  const body = await request.json().catch(() => ({}));
  if (!body.amount) {
    return NextResponse.json({ error: "Missing amount" }, { status: 400 });
  }
  return NextResponse.json({ ok: true, id: `cvt-${Date.now()}` });
}

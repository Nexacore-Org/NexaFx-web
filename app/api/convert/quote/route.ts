import { NextResponse } from "next/server";
import { isMockMode } from "@/app/api/auth/lib/mock-mode";

/** Fixed-rate quote stub, only reachable in E2E/test mode. */
export async function POST(request: Request) {
  if (!isMockMode()) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }

  const body = await request.json().catch(() => ({}));
  const amount = Number(body.amount ?? 0);
  return NextResponse.json({
    usdAmount: (amount / 1500).toFixed(2),
    rate: 1500,
  });
}
